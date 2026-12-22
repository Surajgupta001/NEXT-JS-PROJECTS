"use client";

import { Icon } from "@iconify/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sidebarNavigation } from "./navigation";
import Image from "next/image";
import type { UserResource } from "@clerk/nextjs/types";

type WorkspaceSidebarProps = {
  profileMetaDataLoading?: boolean;
  isLoaded?: boolean;
  user?: UserResource | null;
  profileMetaData?: { professional_title?: string } | null;
  strength?: number;
  strengthSuggestions?: string[];
};

export function WorkspaceSidebar({
  profileMetaDataLoading,
  isLoaded,
  user,
  profileMetaData,
  strength = 0,
  strengthSuggestions = [],
}: WorkspaceSidebarProps) {

  const pathname = usePathname();

  const profileLoading = !isLoaded || Boolean(profileMetaDataLoading);

  return (
    <aside className="grid gap-5 xl:sticky xl:top-24">
      {profileLoading ? (
        <section
          aria-label="Loading profile summary"
          aria-busy="true"
          className="p-5 bg-white border border-black/8 rounded-2xl"
        >
          <div className="animate-pulse">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full shrink-0 bg-[#dce3d9]" />
              <div className="flex-1">
                <div className="h-4 w-3/4 rounded-full bg-[#e1e5de]" />
                <div className="mt-2 h-3 w-1/3 rounded-full bg-[#e9ece6]" />
              </div>
            </div>
            <div className="flex justify-between mt-5">
              <div className="w-24 h-3 rounded-full bg-[#e1e5de]" />
              <div className="w-8 h-3 rounded-full bg-[#dce3d9]" />
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-[#e1e5de]" />
            <div className="mt-4 h-3 rounded-full bg-[#dce3d9]" />
          </div>
        </section>
      ) : user ? (
        <section className="p-5 bg-white border rounded-2xl border-black/8">
          <div className="flex items-center gap-3">
            {user.imageUrl ? (
              <Image
                src={user.imageUrl}
                alt={user.fullName ?? "Freelancer profile"}
                width={48}
                height={48}
                className="h-12 w-12 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#496e67] text-sm font-semibold text-white">
                {(user.fullName ?? user.firstName ?? "F").charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="font-semibold truncate">{user.fullName}</h2>
              <p className="truncate text-xs text-[#7b8078]">
                {profileMetaData?.professional_title}
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between mt-5 text-xs">
            <span className="font-medium">Profile strength</span>
            <strong className="text-[#52784f]">{strength}%</strong>
            {isLoaded && !profileMetaDataLoading && strength < 100 && (
              <span className="relative group">
                <button
                  type="button"
                  aria-label="how to complete your profile"
                  className="flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-[#789075] text-[10px] font-bold text-[#52784f]"
                >
                  ?
                </button>
                <span className="pointer-events-none absolute right-0 bottom-6 z-20 hidden w-56 rounded-xl bg-[#252724] p-3 text-left text-xs leading-5 font-normal text-white shadow-xl group-hover:block group-focus-within:block">
                  <strong className="block mb-1 font-semibold">
                    Reach 100%
                  </strong>
                  {strengthSuggestions.map((suggestion) => (
                    <span key={suggestion} className="block text-white/75">
                      • {suggestion}
                    </span>
                  ))}
                </span>
              </span>
            )}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#e6e9e3]">
            <div
              className="h-full rounded-full bg-[#648b61]"
              style={{ width: `${strength}%` }}
            />
          </div>
          <Link
            href="/my-profile"
            className="mt-4 inline-block text-xs font-semibold text-[#4e774b] hover:underline"
          >
            Preview your profile
          </Link>
        </section>
      ) : null}

      <nav className="p-2 text-sm bg-white border rounded-2xl border-black/8">
        {sidebarNavigation.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-3 font-medium transition ${active
                ? "bg-[#edf4ea] text-[#4e774b]"
                : "text-[#686d65] hover:bg-black/3"
                }`}
            >
              <Icon
                icon={
                  active
                    ? item.icon.replace("-linear", "-bold")
                    : item.icon
                }
                width="19"
              />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside >
  );
}
