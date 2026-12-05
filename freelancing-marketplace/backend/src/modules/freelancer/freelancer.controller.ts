import { RequestHandler } from "express";
import { requiredText } from "../../config/constants.js";
import { ApiResponse } from "../../types/common.types.js";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { FreeLancerProfileData, SaveFreelancerProfileInput } from "./@types.js";
import { getFreelancerJobPost, getFreelancerProfile, getMatchedJobPosts, saveFreelancerProfile } from "./freelancer.service.js";
import { parse } from "node:path";

export const requireFreelancer = (request: Parameters<RequestHandler>[0]) => {
    if (!request.auth) {
        throw new ApiError(401, 'Authentication is required');
    }

    if (request.auth.role !== 'freelancer') {
        throw new ApiError(403, 'Access denied. Only freelancers is allowed to access this endpoint.');
    }

    return request.auth;
};

export const getLoggedInFreelancerProfile: RequestHandler = asyncHandler(async (request, response) => {
    const auth = requireFreelancer(request);
    const profile = await getFreelancerProfile(auth.userId);
    const body: ApiResponse<FreeLancerProfileData | null> = {
        success: true,
        message: profile ? 'Freelancer profile retrieved successfully' : 'Freelancer profile has not been completed yet.',
        data: profile
    };
    response.status(200).json(body);
});

export const upsertFreelancerProfile: RequestHandler = asyncHandler(async (request, response) => {
    const auth = requireFreelancer(request);
    const metadata = request.body?.freelancer_metadata as | Record<string, any> | undefined;
    const portfolios = request.body?.freelancer_portfolios as any;

    if (!metadata) {
        throw new ApiError(400, 'Missing freelancer metadata in the request body.');
    };

    if (!Array.isArray(portfolios) || portfolios.length < 1) {
        throw new ApiError(400, 'At least one portfolio is required to complete the freelancer profile.');
    };

    const hourlyRate = Number(metadata.hourly_rate);
    if (!Number.isFinite(hourlyRate) || hourlyRate < 5 || hourlyRate > 1000) {
        throw new ApiError(400, 'Invalid hourly rate. It must be a number between 5 and 1000.');
    }

    const skills = metadata.skills;
    if (!Array.isArray(skills) || skills.length < 3 || skills.length > 15 || skills.some((skill) => typeof skill !== 'string' || !skill.trim() || skill.length > 20)) {
        throw new ApiError(400, 'Invalid skills. They must be an array of strings with a length between 3 and 15, and each string must be between 1 and 20 characters long.');
    }

    const languages = metadata.languages;
    if (!Array.isArray(languages) || languages.length < 1 || languages.length > 5) {
        throw new ApiError(400, 'Invalid languages. They must be in between 1 and 5 languages.');
    }

    const input: SaveFreelancerProfileInput = {
        userId: auth.userId,
        professional_title: requiredText(metadata.professional_title, 'professional title'),
        professional_description: requiredText(metadata.professional_description, 'professional description'),
        hourly_rate: hourlyRate.toString(),
        country: requiredText(metadata.country, 'country'),
        city: requiredText(metadata.city, 'city'),
        availability_status: requiredText(metadata.availability_status, 'availability status'),
        weekly_availability: requiredText(metadata.weekly_availability, 'weekly availability'),
        experience_level: requiredText(metadata.experience_level, 'experience level'),
        skills: skills.map((skill: string) => skill.trim()),
        languages: languages.map((item) => {
            const language = item as Record<string, any>;
            return {
                language: requiredText(language.language, 'language'),
                proficiency: requiredText(language.proficiency, 'Language proficiency')
            };
        }),
        portfolios: portfolios.map((item) => {
            const portfolio = item as Record<string, any>;
            const coverImage = portfolio.cover_image as Record<string, string> | undefined;

            if (!coverImage) {
                throw new ApiError(400, 'Missing cover image for portfolio.');
            }

            const imageId = typeof coverImage.imageId === 'string' ? coverImage.imageId : '';

            const imageUrl = requiredText(coverImage.url, 'Portfolio cover image url');

            if (!imageId && !imageUrl.startsWith('data:image/')) {
                throw new ApiError(400, 'Invalid cover image. Either imageId must be provided or a valid base64 image url must be provided.');
            }

            return {
                title: requiredText(portfolio.title, 'portfolio title'),
                category: requiredText(portfolio.category, 'portfolio category'),
                description: requiredText(portfolio.description, 'portfolio description'),
                live_url: typeof portfolio.live_url === 'string' && portfolio.live_url.trim() ? portfolio.live_url.trim() : null,
                cover_image: {
                    imageId: imageId,
                    url: imageUrl
                }
            }
        }),
    };

    const profile = await saveFreelancerProfile(input);
    await request.logger.info({
        message: "Freelancer profile saved successfully",
        eventName: "freelancer.profile.saved",
        attributes: {
            userId: auth.userId,
            sessionId: auth.sessionId || null,
            role: auth.role,
            portfoliosCount: input.portfolios.length,
            skillsCount: input.skills.length,
            languagesCount: input.languages.length,
            isOnboarded: true,
            subsystem: "freelancer-onboarding",
            operation: "save-freelancer-profile",
        },
    });

    const body: ApiResponse<FreeLancerProfileData> = {
        success: true,
        message: 'Freelancer profile saved successfully',
        data: profile
    };

    response.status(200).json(body);
});

export const getFreelancerJobFeed: RequestHandler = asyncHandler(async (request, response) => {
    const auth = requireFreelancer(request);
    const list = (value: unknown) => typeof value === 'string' ? value.split(',').filter(Boolean) : undefined;
    const number = (value: unknown) => {
        const parsed = Number(value);
        return value !== undefined && Number.isFinite(parsed) ? parsed : undefined;
    };

    const filters = {
        sort: request.query.filter === 'recent' ? 'recent' : 'best-match',
        levels: list(request.query.levels),
        duration: list(request.query.duration),
        minBudget: number(request.query.minBudget),
        maxBudget: number(request.query.maxBudget),
        minProposals: number(request.query.minProposals),
        maxProposals: number(request.query.maxProposals),
        paymentVerified: request.query.paymentVerified === 'true',
    } as const;

    const jobs = await getMatchedJobPosts(auth.userId, filters);

    response.status(200).json({
        success: true,
        message: filters.sort === 'recent' ? 'Recent job posts retrieved' : 'Best matched job posts retrieved',
        data: jobs
    });
});

export const getFreelancerJobDetails: RequestHandler = asyncHandler(async (request, response) => {
    requireFreelancer(request);
    const job = await getFreelancerJobPost(requiredText(request.params.id, 'jobId'));
    
    response.status(200).json({
        success: true,
        message: 'Job details retrieved',
        data: job
    });
});