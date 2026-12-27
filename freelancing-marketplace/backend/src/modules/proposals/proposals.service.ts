import { and, desc, eq, gte, sql } from "drizzle-orm";
import { CONNECTS_CACHE_TTL_SECONDS, getConnectsCacheKey, PROPOSAL_CONNECTS } from "../../config/constants.js";
import { redis } from "../../config/redis.js";
import { database } from "../../database/client.js";
import { connects, connects_history, job_posts, proposals } from "../../database/schema.js";
import { ApiError } from "../../utils/api-error.js";

export const submitProposal = async (
    freelancerId: string,
    input: {
        jobId: string;
        coverLetter: string;
        bidAmount: number;
        duration: string;
        screeningAnswers: string[];
    }
) => {
    const result = await database.transaction(async (tsx) => {
        const [job] = await tsx
            .select({
                id: job_posts.id,
                title: job_posts.title,
                screeningQuestions: job_posts.screening_questions,
            })
            .from(job_posts)
            .where(and(eq(job_posts.id, input.jobId), eq(job_posts.status, "PUBLISHED")))
            .limit(1);

        if (!job) {
            throw new ApiError(404, "Job post not found.");
        }

        const questions = job.screeningQuestions ?? [];

        if (input.screeningAnswers.length !== questions.length || input.screeningAnswers.some((answer) => !answer)) {
            throw new ApiError(400, "Answer evry screening question.");
        }

        const [balance] = await tsx
            .update(connects)
            .set({
                connects: sql`${connects.connects} - ${PROPOSAL_CONNECTS}`,
                updated_At: new Date()
            })
            .where(
                and(
                    eq(connects.freelancer_id, freelancerId),
                    gte(connects.connects, PROPOSAL_CONNECTS)
                ),
            )
            .returning();

        if (!balance) throw new ApiError(400, "Insufficient connects.");

        const [proposal] = await tsx.insert(proposals).values({
            job_id: input.jobId,
            sender_id: freelancerId,
            sender_type: "FREELANCER",
            cover_letter: input.coverLetter,
            bid_amount: input.bidAmount.toString(),
            duration: input.duration,
            screening_answers: questions.map((question, index) => ({
                question,
                asnwer: input.screeningAnswers[index]!,
            })),
        }).onConflictDoNothing().returning();

        if (!proposal) throw new ApiError(400, "Proposal already submitted for this job.");

        await tsx.insert(connects_history).values({
            connects_id: balance.id,
            type: 'Proposal Submitted',
            description: `Submitted proposal for job post ${job.title} (${job.id})`,
            amount: -PROPOSAL_CONNECTS,
        });
        return {
            proposal,
            connects: balance.connects
        }
    });

    await redis.setEx(
        getConnectsCacheKey(freelancerId),
        CONNECTS_CACHE_TTL_SECONDS,
        String(result.connects)
    );

    return result;
};

const ACTIVE_PROPOSAL_STATUSES = new Set([
    "submitted",
    "viewed",
    "interviewed",
    "hired",
]);

export const getFreelancerProposalMetaData = async (freelancerId: string) => {
    const freelancerProposals = await database.select({
        jobId: proposals.job_id,
        status: proposals.status,
        submittedAt: proposals.created_At,
    }).from(proposals)
        .where(and(
            eq(proposals.sender_id, freelancerId),
            eq(proposals.sender_type, "FREELANCER")
        ))
        .orderBy(desc(proposals.created_At));

    const normalisedProposals = freelancerProposals.map((proposal) => ({
        ...proposal,
        status: proposal.status.toLowerCase(),
    }));

    return {
        proposals: normalisedProposals,
        counts: {
            total: normalisedProposals.length,
            active: normalisedProposals.filter((proposal) => ACTIVE_PROPOSAL_STATUSES.has(proposal.status)).length,
            viewed: normalisedProposals.filter((proposal) => proposal.status === "viewed").length,
            interviewed: normalisedProposals.filter((proposal) => proposal.status === "interviewed").length,
        }
    }
};