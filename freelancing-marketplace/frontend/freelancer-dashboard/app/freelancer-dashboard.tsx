"use client";

import { Icon } from "@iconify/react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { format } from "timeago.js";
import { DashboardHeader } from "./_components/dashboard/dashboard-header";
import { WorkspaceSidebar } from "./_components/dashboard/workspace-sidebar";
import { JobCard } from "./_components/jobs/job-card";
import { emptyJobFilters, JobFilterPopover, type JobFilters } from "./_components/jobs/job-filter-popover";
import { ProposalModal } from "./_components/jobs/proposal-modal";
import type { Job } from "./_components/jobs/types";
import { useUser, useAuth } from "@clerk/nextjs";
import { useProposalMetadata } from "./_components/proposals/use-proposal-metadata";

type DashboardJobResponse = {
  id: string;
  title: string;
  companyName: string;
  paymentVerified: boolean;
  published_At: string | Date | null;
  created_At: string | Date | null;
  total_budget: string | number;
  expertise_level: string;
  expected_duration: string;
  description: string;
  skills: string[];
  screening_questions: string[] | null;
  proposalCount: number;
  matchScore?: number;
};

export const proposalRange = (range: string) => {
  if (range === 'less than 5') return { maxProposals: '4' };
  if (range === '5 to 10') return { minProposals: '5', maxProposals: '10' };
  if (range === '11 to 15') return { minProposals: '11', maxProposals: '15' };
  return {};
};

const JobCardSkeleton = () => {
  return (
    <div className="grid gap-4" aria-label="Loading job posts" aria-busy="true">
      {[0, 2].map((item) => (
        <div key={item} className="bg-white border animate-pulse rounded-2xl border-black/8 p-7">
          <div className="w-32 h-3 rounded-full bg-[#e5e8e2]" />
          <div className="mt-4 h-6 e-3/4 rounded-full bg-[#dfe4dc]" />
          <div className="mt-5 h-3 w-2/5 rounded-full bg-[#e9ece6]" />
          <div className="mt-6 h-3 w-full rounded-full bg-[#e5e8e2]" />
          <div className="mt-2 h-3 w-4/5 rounded-full bg-[#e9ece6]" />
          <div className="flex gap-2 mt-6">
            {[20, 24, 16].map((width) => (
              <div key={width} className="rounded-lg h-7 bg-[#e5e8e2]" style={{ width: `${width}%` }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function FreelancerDashboard() {

  const router = useRouter();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("Best matches");
  const [saved, setSaved] = useState<Array<number | string>>([]);
  const [proposalJob, setProposalJob] = useState<Job | null>(null);
  const [filters, setFilters] = useState<JobFilters>(emptyJobFilters);

  const { user, isLoaded } = useUser();
  const { getToken } = useAuth();

  const { data: profileMetaData, isLoading: profileMetaDataLoading } = useQuery({
    queryKey: ['profile-metadata'],
    enabled: Boolean(user),
    queryFn: async () => {
      const token = await getToken();

      const response = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URI}/freelancer/profile?role=freelancer`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        cache: 'no-store',
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch profile metadata');
      }

      return result.data;
    }
  });

  const personalFields = [
    user?.firstName,
    user?.lastName,
    profileMetaData?.country,
    profileMetaData?.city,
  ];

  const professionalFields = [
    profileMetaData?.professional_title,
    profileMetaData?.professional_description,
    profileMetaData?.hourly_rate,
    profileMetaData?.availability_status,
    profileMetaData?.weekly_availability,
    profileMetaData?.experience_level,
  ];

  const skills = profileMetaData?.skills || [];
  const portfolios = profileMetaData?.portfolios || [];
  const completedLanguages = profileMetaData?.languages?.filter(
    (item: { language: string }) => item.language
  ).length ?? 0;
  const strength = Number((
    (user?.hasImage ? 10 : 0) +
    personalFields.filter(Boolean).length * 3.75 +
    professionalFields.filter(Boolean).length * 5 +
    Math.min(skills.length / 10, 1) * 15 +
    Math.min(completedLanguages / 3, 1) * 10 +
    Math.min(portfolios.length / 3, 1) * 20
  ).toFixed(2));

  const strengthSuggestions = [
    !user?.hasImage && "Add a profile photo",
    personalFields.some((field) => !field) && "Complete your personal details",
    professionalFields.some((field) => !field) && "Complete your professional details",
    skills.length < 10 && `Add ${10 - skills.length} more skills`,
    completedLanguages < 3 && `Add ${3 - completedLanguages} more languages`,
    portfolios.length < 3 && `Add ${3 - portfolios.length} more portfolio projects`,
  ].filter(Boolean) as string[];

  const activeFilterCount =
    filters.experienceLevels.length +
    filters.durations.length +
    Number(Boolean(filters.minBudget || filters.maxBudget)) +
    Number(filters.proposalRange !== "Any number") +
    Number(filters.verifiedOnly);

  const { data: connectsMetadata, isLoading: connectsLoading } = useQuery({
    queryKey: ['connects'],
    enabled: Boolean(user),
    queryFn: async () => {
      const token = await getToken();

      const response = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URI}/connects?role=freelancer`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        cache: 'no-store',
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch profile metadata');
      }

      return result.data;
    }
  });

  const query = useMemo(() => {
    const params = new URLSearchParams({
      role: 'freelancer',
      filter: activeTab === 'Most recent' ? 'recent' : 'best-match',
    });
    if (filters.experienceLevels.length) {
      params.set('levels', filters.experienceLevels.join(','));
    }
    if (filters.durations.length) {
      params.set('duration', filters.durations.join(','));
    }
    if (filters.minBudget) {
      params.set('minBudget', filters.minBudget);
    }
    if (filters.maxBudget) {
      params.set('maxBudget', filters.maxBudget);
    }
    if (filters.verifiedOnly) {
      params.set('paymentVerified', 'true');
    }
    Object.entries(proposalRange(filters.proposalRange)).forEach(
      ([key, value]) => params.set(key, value)
    )
    return params.toString();
  }, [activeTab, filters]);

  const { data: jobs = [], isLoading: jobsLoading } = useQuery({
    queryKey: ['freelancer-jobs', query],
    enabled: Boolean(user),
    queryFn: async () => {
      const token = await getToken();

      const response = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URI}/freelancer/jobs?${query}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        cache: 'no-store',
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch profile metadata');
      }

      if (!Array.isArray(result.data)) {
        throw new Error('Invalid jobs response from the server');
      }

      return result.data as DashboardJobResponse[];
    }
  });

  const mappedJobs = useMemo<Job[]>(() => {
    return jobs.map((job) => ({
      id: job.id,
      title: job.title,
      company: job.companyName,
      verified: job.paymentVerified,
      posted: format(job.published_At ?? job.created_At ?? new Date()),
      type: 'Fixed price',
      budget: `$${Number(job.total_budget).toLocaleString()}`,
      level: job.expertise_level,
      duration: job.expected_duration,
      description: job.description,
      skills: job.skills,
      screeningQuestions: job.screening_questions ?? [],
      proposals: String(job.proposalCount),
      featured: (job.matchScore ?? 0) > 4,
    }))
  }, [jobs]);

  const {data: proposalMetadata, isLoading: proposalMetadataLoading} = useProposalMetadata();

  const appliedJobIds = useMemo(() => new Set<string | number>(
    proposalMetadata?.proposals?.map((proposal) => proposal.jobId) ?? []
  ), [proposalMetadata]);

  const visibleJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return mappedJobs.filter((job) => {
      const searchable = [
        job.title,
        job.company,
        job.description,
        ...job.skills,
      ]
        .join(" ")
        .toLowerCase();
      if (query && !searchable.includes(query)) return false;
      if (activeTab === "Saved jobs") return saved.includes(job.id);
      return true;
    });
  }, [activeTab, mappedJobs, saved, search]);

  const toggleSaved = (id: number | string) =>
    setSaved((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );

  return (
    <div className="min-h-svh bg-[#f4f6f2] font-(family-name:--font-dm-sans) text-[#242724]">
      <DashboardHeader />

      <main className="px-5 py-8 mx-auto max-w-360 sm:px-8 lg:py-10">
        <div className="flex flex-col justify-between gap-5 mb-8 lg:flex-row lg:items-end">
          <div>
            <p className="text-sm font-medium text-[#62805f]">
              Saturday, July 25
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
              Good morning, {user?.firstName}.
            </h1>
            <p className="mt-2 text-sm text-[#72776f]">
              Here are fresh opportunities matched to your profile.
            </p>
          </div>
          <label className="flex h-12 w-full items-center gap-3 rounded-xl border border-black/9 bg-white px-4 focus-within:border-[#72956f] lg:max-w-md">
            <Icon
              icon="solar:magnifer-linear"
              width="20"
              className="text-[#7c8179]"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search jobs by title or skill"
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#a0a49e]"
            />
            <kbd className="hidden rounded-md border border-black/8 bg-[#f4f5f2] px-2 py-1 text-[10px] text-[#8b8f88] sm:block">
              ⌘ K
            </kbd>
          </label>
        </div>

        <div className="grid items-start gap-6 xl:grid-cols-[240px_minmax(0,1fr)_280px]">
          <WorkspaceSidebar
            isLoaded={isLoaded}
            profileMetaDataLoading={profileMetaDataLoading}
            user={user}
            profileMetaData={profileMetaData}
            strength={strength}
            strengthSuggestions={strengthSuggestions}
          />

          <section className="min-w-0">
            <div className="px-3 pt-3 bg-white border rounded-2xl border-black/8">
              <div className="flex gap-1 px-2 overflow-x-auto border-b border-black/7">
                {["Best matches", "Most recent", "Saved jobs"].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`relative shrink-0 cursor-pointer px-4 py-3 text-sm font-semibold ${activeTab === tab ? "text-[#4d764a]" : "text-[#777c74]"
                      }`}
                  >
                    {tab}
                    {activeTab === tab && (
                      <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#5e875b]" />
                    )}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between px-3 py-4">
                <div>
                  <h2 className="font-semibold">{activeTab}</h2>
                  <p className="mt-0.5 text-xs text-[#858a82]">
                    {visibleJobs.length} opportunities based on your skills
                  </p>
                </div>
                <JobFilterPopover
                  filters={filters}
                  activeCount={activeFilterCount}
                  onApply={setFilters}
                  onClear={() => setFilters(emptyJobFilters)}
                />
              </div>
            </div>

            <div className="grid gap-4 mt-4">
              {jobsLoading ? (
                <JobCardSkeleton />
              ) : (
                <>
                  {visibleJobs.map((job) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      saved={saved.includes(job.id)}
                      onSave={() => toggleSaved(job.id)}
                      onPropose={() => setProposalJob(job)}
                      hasApplied={appliedJobIds.has(job.id)}
                      proposalMetadataLoading={proposalMetadataLoading}
                    />
                  ))}
                  {!visibleJobs.length && (
                    <div className="px-6 py-16 text-center bg-white border border-dashed rounded-2xl border-black/12">
                      <Icon
                        icon="solar:case-minimalistic-linear"
                        width="34"
                        className="mx-auto text-[#7c8179]"
                      />
                      <h2 className="mt-4 text-lg font-semibold">
                        No jobs here yet
                      </h2>
                      <p className="mt-2 text-sm text-[#777c74]">
                        {activeTab === "Saved jobs"
                          ? "Save a job and it will appear here."
                          : activeFilterCount
                            ? "Try adjusting or clearing your job filters."
                            : "Try a broader search term."}
                      </p>
                    </div>
                  )}
                </>
              )}

            </div>
          </section>

          <aside className="grid gap-5 xl:sticky xl:top-24">
            <section className="p-5 bg-white border rounded-2xl border-black/8">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Proposal activity</h2>
                <Link
                  href="/my-proposals"
                  className="text-xs font-semibold text-[#52784f]"
                >
                  View all
                </Link>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-5 text-center">
                {[
                  [String(proposalMetadata?.counts?.active ?? "..."), "Active"],
                  [String(proposalMetadata?.counts?.viewed ?? "..."), "Viewed"],
                  [String(proposalMetadata?.counts?.interviewed ?? "..."), "Interviews"],
                ].map(([value, label], index) => (
                  <div
                    key={label}
                    className={`rounded-xl px-2 py-3 ${index === 2 ? "bg-[#eaf3e7]" : "bg-[#f2f4f0]"
                      }`}
                  >
                    <strong
                      className={
                        index === 2 ? "text-lg text-[#4f784c]" : "text-lg"
                      }
                    >
                      {value}
                    </strong>
                    <p className="mt-1 text-[10px] text-[#81867e]">{label}</p>
                  </div>
                ))}
              </div>
              <div className="pt-4 mt-5 border-t border-black/7">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#777c74]">Available Connects</span>
                  <strong>
                    {connectsLoading ? "..." : connectsMetadata?.connects ?? 0}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => router.push("/settings?section=connects")}
                  className="mt-3 w-full cursor-pointer rounded-xl border border-black/10 py-2.5 text-xs font-semibold hover:bg-black/3"
                >
                  Buy Connects
                </button>
              </div>
            </section>

            <section className="rounded-2xl bg-[#252a26] p-5 text-white">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#b9c1b8]">
                  Earnings this month
                </p>
                <Icon
                  icon="solar:chart-2-linear"
                  width="20"
                  className="text-[#9fbb9c]"
                />
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-[-0.04em]">
                $4,850
              </p>
              <p className="mt-1 text-xs text-[#aeb6ad]">
                +$1,240 from last month
              </p>
              <div
                className="flex items-end gap-2 mt-5 h-14"
                aria-hidden="true"
              >
                {[35, 52, 44, 70, 59, 86, 100].map((height, index) => (
                  <span
                    key={index}
                    className="flex-1 rounded-t bg-[#71866f]"
                    style={{ height: `${height}%` }}
                  />
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-[#d5dfd2] bg-[#edf4ea] p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#52784f]">
                <Icon icon="solar:lightbulb-bolt-linear" width="21" />
              </span>
              <h2 className="mt-4 font-semibold">Stand out to clients</h2>
              <p className="mt-2 text-xs leading-5 text-[#667064]">
                {profileMetaDataLoading || !isLoaded ? '...' : strengthSuggestions}
              </p>
              <Link
                href="/my-profile"
                className="mt-4 inline-block text-xs font-semibold text-[#4c7549] hover:underline"
              >
                Update portfolio
              </Link>
            </section>
          </aside>
        </div>
      </main>

      {proposalJob && (
        <ProposalModal job={proposalJob} onClose={() => setProposalJob(null)} />
      )}
    </div>
  );
}
