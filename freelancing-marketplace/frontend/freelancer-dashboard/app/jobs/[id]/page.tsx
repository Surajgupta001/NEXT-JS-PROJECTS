import { Metadata } from "next";
import JobsDetails from "./job-details";

export const metadata: Metadata = {
  title: 'Job Details |freelance-marketplace.io',
  description: 'Review the project scope, skills, and milestones for this job.',
}

export default async function JobDetailsPage() {

  return (
    <JobsDetails />
  );
}
