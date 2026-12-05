import { and, count, desc, eq } from "drizzle-orm";
import { PgColumn } from "drizzle-orm/pg-core";
import { randomUUID } from "node:crypto";
import { ACCOUNT_AUTH_CACHE_TTL_SECONDS, getAccountAuthCacheKey } from "../../config/constants.js";
import { env } from "../../config/env.js";
import { imagekit } from '../../config/imagekit.js';
import { redis } from "../../config/redis.js";
import { database } from "../../database/client.js";
import { accounts, client_metadata, freelancer_metadata, freelancer_portfolios, job_posts, proposals } from "../../database/schema.js";
import { ApiError } from "../../utils/api-error.js";
import { addConnects } from "../connects/connects.service.js";
import { FreeLancerProfileData, PortfolioData, SaveFreelancerProfileInput } from "./@types.js";
import { createClerkClient } from "@clerk/backend";

const getClientCountry = async (clientId: string) => {
    if (!env.clerkSecretKey) {
        throw new ApiError(500, 'Authentication is not configured.');
    }

    const client = await createClerkClient({
        secretKey: env.clerkSecretKey,
    }).users.getUser(clientId);
    const country = client.unsafeMetadata.country;

    return typeof country === 'string' ? country : null;
};

export const getFreelancerProfile = async (userId: string): Promise<FreeLancerProfileData | null> => {
    const [result] = await database
        .select()
        .from(freelancer_metadata)
        .innerJoin(
            accounts,
            and(
                eq(freelancer_metadata.auth_id, accounts.auth_id),
                eq(accounts.role, 'FREELANCER'),
            ),
        )
        .where(eq(freelancer_metadata.auth_id, userId)).limit(1);

    if (!result) {
        return null;
    }

    const profile = result.freelancer_metadata;

    const portfolios = await database
        .select()
        .from(freelancer_portfolios)
        .where(eq(freelancer_portfolios.freelancer_id, result.freelancer_metadata.id));

    return {
        professional_title: profile.professional_title,
        professional_description: profile.professional_description,
        hourly_rate: Number(profile.hourly_rate),
        country: profile.country,
        city: profile.city,
        availability_status: profile.availability_status,
        weekly_availability: profile.weekly_availability,
        experience_level: profile.experience_level,
        skills: profile.skills,
        languages: profile.languages,
        portfolios,
        identityVerified: result.accounts.identityVerified === true,
        joined_At: profile.created_At,
    }
};

const uploadPortfolioImages = async (userId: string, portfolios: PortfolioData[]) => {
    if (!env.imagekitPrivateKey) {
        throw new ApiError(500, 'ImageKit private key is not configured. Please check the server configuration.');
    }

    const uploadedFileIds: string[] = [];
    const uploadedPortfolios: PortfolioData[] = [];

    try {
        for (const portfolio of portfolios) {
            if (!portfolio.cover_image.url.startsWith('data:image/')) {
                uploadedPortfolios.push(portfolio);
                continue;
            }

            const upload = await imagekit.files.upload({
                file: portfolio.cover_image.url,
                fileName: `portfolio_${randomUUID()}`,
                folder: `/freelancers/${userId}/portfolios/`
            });

            if (!upload.fileId || !upload.url) {
                throw new ApiError(500, 'Failed to upload portfolio cover image. Please try again later.');
            }

            uploadedFileIds.push(upload.fileId);
            uploadedPortfolios.push({
                ...portfolio,
                cover_image: {
                    imageId: upload.fileId,
                    url: upload.url
                }
            });
        }

        return {
            uploadedPortfolios,
            uploadedFileIds
        };
    } catch (error) {
        uploadedFileIds.map((fileId) => imagekit.files.delete(fileId));
        throw error;
    }
};

export const saveFreelancerProfile = async (input: SaveFreelancerProfileInput): Promise<FreeLancerProfileData> => {
    const existingImages = await database
        .select({
            cover_image: freelancer_portfolios.cover_image
        })
        .from(freelancer_portfolios)
        .innerJoin(
            freelancer_metadata,
            eq(freelancer_portfolios.freelancer_id, freelancer_metadata.id)
        )
        .where(eq(freelancer_metadata.auth_id, input.userId));

    const { uploadedPortfolios, uploadedFileIds } = await uploadPortfolioImages(input.userId, input.portfolios)

    let profile: FreeLancerProfileData;

    try {
        profile = await database.transaction(async (txs) => {
            const [account] = await txs.update(accounts).set({
                isOnBoardingComplete: true,
            }).where(and(
                eq(accounts.auth_id, input.userId),
                eq(accounts.role, 'FREELANCER'),
            )).returning();

            if (!account) {
                throw new ApiError(404, 'Freelance Account not found');
            }

            const metadataValues = {
                professional_title: input.professional_title,
                professional_description: input.professional_description,
                hourly_rate: input.hourly_rate,
                country: input.country,
                city: input.city,
                availability_status: input.availability_status,
                weekly_availability: input.weekly_availability,
                experience_level: input.experience_level,
                skills: input.skills,
                languages: input.languages,
            };

            const [metadata] = await txs.insert(freelancer_metadata).values({
                auth_id: input.userId,
                ...metadataValues,
            }).onConflictDoUpdate({
                target: freelancer_metadata.auth_id,
                set: metadataValues,
            }).returning();

            if (!metadata) {
                throw new ApiError(500, 'Failed to save freelancer profile. Please try again later.');
            }

            await txs
                .delete(freelancer_portfolios)
                .where(eq(freelancer_portfolios.freelancer_id, metadata.id));

            const portfoliosToInsert = await txs.insert(freelancer_portfolios).values(
                uploadedPortfolios.map((portfolio) => ({
                    freelancer_id: metadata.id,
                    ...portfolio,
                })),
            ).returning();

            return {
                professional_title: metadata.professional_title,
                professional_description: metadata.professional_description,
                hourly_rate: Number(metadata.hourly_rate),
                country: metadata.country,
                city: metadata.city,
                availability_status: metadata.availability_status,
                weekly_availability: metadata.weekly_availability,
                experience_level: metadata.experience_level,
                skills: metadata.skills,
                languages: metadata.languages,
                portfolios: portfoliosToInsert,
                identityVerified: account.identityVerified === true,
                joined_At: metadata.created_At,
            };
        });

    } catch (error) {
        await Promise.allSettled(
            uploadedFileIds.map((fileId) => imagekit.files.delete(fileId))
        );
        throw error;
    }

    const retainedImageIds = new Set(
        uploadedPortfolios.map(({ cover_image }) => cover_image.imageId)
    )

    await Promise.allSettled(
        existingImages
            .map(({ cover_image }) => cover_image.imageId)
            .filter((filterId) => filterId && !retainedImageIds.has(filterId))
            .map((filedId) => imagekit.files.delete(filedId))
    );

    try {
        await addConnects(input.userId);
    } catch (error) {
        console.log('Failed to add initial connects for freelancer:', error);
    }

    await redis.setEx(
        getAccountAuthCacheKey(input.userId, 'freelancer'),
        ACCOUNT_AUTH_CACHE_TTL_SECONDS,
        JSON.stringify({
            userId: input.userId,
            role: 'freelancer',
            accountExists: true,
            isOnboarded: true,
        }),
    );

    return profile;
};

export const getMatchedJobPosts = async (userId: string, filters: {
    sort?: 'best-match' | 'recent';
    levels?: string[];
    duration?: string[];
    minBudget?: number;
    maxBudget?: number;
    minProposals?: number;
    maxProposals?: number;
    paymentVerified?: boolean;
} = {}) => {
    const [profile] = await database
        .select({ skills: freelancer_metadata.skills })
        .from(freelancer_metadata)
        .where(eq(freelancer_metadata.auth_id, userId));

    if (!profile) throw new ApiError(404, 'Freelancer profile not found');

    const skills = profile.skills.map((skill) => skill.toLowerCase());

    const jobs = await database
        .select({
            job: job_posts,
            companyName: client_metadata.company_name,
            paymentVerfied: accounts.paymentMethodVerified,
        })
        .from(job_posts)
        .innerJoin(accounts, eq(job_posts.client_id, accounts.auth_id))
        .innerJoin(client_metadata, eq(job_posts.client_id, client_metadata.auth_id))
        .where(eq(job_posts.status, 'PUBLISHED'))
        .orderBy(desc(job_posts.published_At));

    const proposalCounts = await database
        .select({
            jobId: proposals.job_id,
            count: count(proposals.id)
        })
        .from(proposals)
        .groupBy(proposals.job_id);

    const clientCountries = new Map(await Promise.all(
        [...new Set(jobs.map(({ job }) => job.client_id))].map(async (clientId) => [clientId, await getClientCountry(clientId)] as const)
    ));

    const counts = new Map(proposalCounts?.map((item) => [item.jobId, Number(item.count)]));

    const filteredJobs = jobs.map(({ job, companyName, paymentVerfied }) => ({
        ...job,
        companyName,
        clientCountry: clientCountries.get(job.client_id) ?? null,
        paymentVerified: paymentVerfied === true,
        proposalCount: counts?.get(job.id) ?? 0,
    })).filter((job) => {
        const budget = Number(job.total_budget);
        return (
            (!filters.levels?.length || filters.levels.includes(job.expertise_level)) &&
            (!filters.duration?.length || filters.duration.includes(job.expected_duration)) &&
            (filters.minBudget === undefined || budget >= filters.minBudget) &&
            (filters.maxBudget === undefined || budget <= filters.maxBudget) &&
            (filters.minProposals === undefined || job.proposalCount >= filters.minProposals) &&
            (filters.maxProposals === undefined || job.proposalCount <= filters.maxProposals) &&
            (!filters.paymentVerified || job.paymentVerified)
        );
    });

    if (filters.sort === 'recent') return filteredJobs;

    return filteredJobs.map((job) => {
        const jobSkills = job.skills.map((skill) => skill.toLowerCase());
        const content = `${job.title} ${job.description}`.toLowerCase();
        const skillMatches = skills.filter((skill) => jobSkills.some((jobSkill) => jobSkill === skill || jobSkill.includes(skill) || skill.includes(jobSkill))).length;
        const contentMatches = skills.filter((skill) => content.includes(skill)).length;

        return {
            ...job,
            matchScore: skillMatches * 2 + contentMatches
        }
    }).filter((job) => job.matchScore > 0).sort((a, b) => b.matchScore - a.matchScore || new Date(b.published_At ?? b.created_At ?? 0).getTime() - new Date(a.published_At ?? a.created_At ?? 0).getTime());
};

export const getFreelancerJobPost = async (jobId: string) => {
    const [result] = await database
        .select({
            job: job_posts,
            companyName: client_metadata.company_name,
            companyDescription: client_metadata.company_description,
            paymentVerfied: accounts.paymentMethodVerified,
            clientJoinedAt: accounts.created_At,
        })
        .from(job_posts)
        .innerJoin(accounts, eq(job_posts.client_id, accounts.auth_id))
        .innerJoin(client_metadata, eq(job_posts.client_id, client_metadata.auth_id))
        .where(and(eq(job_posts.id, jobId), eq(job_posts.status, 'PUBLISHED')))
        .limit(1);

    if (!result) throw new ApiError(404, 'Job post not found');

    const [proposalTotal] = await database
        .select({
            count: count(proposals.id)
        })
        .from(proposals)
        .where(eq(proposals.job_id, jobId));

    const clientCountry = await getClientCountry(result.job.client_id);

    return {
        ...result.job,
        companyName: result.companyName,
        companyDescription: result.companyDescription,
        clientCountry,
        paymentVerified: result.paymentVerfied === true,
        clientJoinedAt: result.clientJoinedAt,
        proposalCount: Number(proposalTotal?.count ?? 0)
    }
};