import { RequestHandler } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireFreelancer } from "../freelancer/freelancer.controller.js";
import { requiredText } from "../../config/constants.js";
import { ApiError } from "../../utils/api-error.js";
import { getFreelancerProposalMetaData, submitProposal } from "./proposals.service.js";

export const createProposal: RequestHandler = asyncHandler(async (request, response) => {
    const auth = requireFreelancer(request);
    const coverLetter = requiredText(request.body?.coverLetter, "Cover letter");
    const bidAmount = Number(request.body?.bidAmount);
    const screeningAnswers = Array.isArray(request.body?.screeningAnswers) ? request.body.screeningAnswers.map((answer: unknown) => typeof answer === "string" ? answer.trim() : "") : [];
    if (coverLetter.length < 80) {
        throw new ApiError(400, "Cover letter must be at least 80 characters long.");
    }
    if (!Number.isFinite(bidAmount) || bidAmount <= 0 || bidAmount > 1000000) {
        throw new ApiError(400, "Enter a valid amount.");
    }

    const result = await submitProposal(auth.userId, {
        jobId: requiredText(request.body?.jobId, "Job post"),
        coverLetter,
        bidAmount,
        duration: requiredText(request.body?.duration, "Delivery Duration"),
        screeningAnswers,
    })

    response.status(201).json({
        success: true,
        message: "Proposal submitted successfully.",
        data: result,
    })
});

export const getProposalMetaData: RequestHandler = asyncHandler(async (request, response) => {
    const auth = requireFreelancer(request);
    const metadata = await getFreelancerProposalMetaData(auth.userId);
    response.status(200).json({
        success: true,
        message: "Proposal metadata fetched successfully.",
        data: metadata,
    });
});