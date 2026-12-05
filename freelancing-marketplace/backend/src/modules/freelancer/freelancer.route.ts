import { Router } from "express";
import { isAuthenticated } from "../../middleware/auth.middleware.js";
import { getFreelancerJobDetails, getFreelancerJobFeed, getLoggedInFreelancerProfile, upsertFreelancerProfile } from "./freelancer.controller.js";

export const freelancerRouter = Router();

freelancerRouter.get('/profile', isAuthenticated, getLoggedInFreelancerProfile);
freelancerRouter.put('/profile', isAuthenticated, upsertFreelancerProfile);
freelancerRouter.get('/jobs', isAuthenticated, getFreelancerJobFeed);
freelancerRouter.get('/jobs/:id', isAuthenticated, getFreelancerJobDetails);