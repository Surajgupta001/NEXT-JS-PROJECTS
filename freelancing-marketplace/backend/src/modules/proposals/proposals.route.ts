import { Router } from "express";
import { isAuthenticated } from "../../middleware/auth.middleware.js";
import { createProposal, getProposalMetaData } from "./proposals.controllers.js";

export const proposalRouter = Router();

proposalRouter.get('/metadata', isAuthenticated, getProposalMetaData);
proposalRouter.post('/', isAuthenticated, createProposal);