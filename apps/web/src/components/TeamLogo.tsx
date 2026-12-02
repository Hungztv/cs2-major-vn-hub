"use client";

import Image from "next/image";
import { useState } from "react";
import { TEAM_BRAND_COLORS } from "@/lib/mock-data";
import type { Team } from "@/types/database";

interface TeamLogoProps {
  team:
    | (Pick<Team, "name" | "acronym"> & { logo_url?: string | null })
    | null;
  logoUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
}

const SIZE_CLASSES: Record<NonNullable<TeamLogoProps["size"]>, string> = {
  sm: "h-8 w-8 text-[10px]",
  md: "h-10 w-10 text-xs",
  lg: "h-12 w-12 text-sm",
  xl: "h-20 w-20 text-lg sm:h-24 sm:w-24 sm:text-xl",
};

const IMAGE_SIZES: Record<NonNullable<TeamLogoProps["size"]>, string> = {
  sm: "32px",
  md: "40px",
  lg: "48px",
  xl: "96px",
};

const PADDING_CLASSES: Record<NonNullable<TeamLogoProps["size"]>, string> = {
  sm: "p-1",
  md: "p-1.5",
  lg: "p-1.5",
  xl: "p-2.5",
};

function isConfiguredImageHost(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "cdn.pandascore.co" ||
      host === "bo3.gg" ||
      host.endsWith(".bo3.gg")
    );
  } catch {
    return false;
  }
}

function isValidImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function TeamLogo({ team, logoUrl, size = "md" }: TeamLogoProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const rawUrl = (logoUrl ?? team?.logo_url)?.trim() || null;
  const validLogoUrl = rawUrl && isValidImageUrl(rawUrl) ? rawUrl : null;
  const showImage = Boolean(validLogoUrl && failedUrl !== validLogoUrl);

  const label = team?.name ?? "Chưa xác định";

  if (showImage && validLogoUrl) {
    return (
      <div
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200/90 bg-slate-100 ring-1 ring-black/5 ring-inset select-none dark:border-white/15 dark:bg-white/10 dark:shadow-[0_0_10px_rgba(255,255,255,0.06)] dark:ring-white/15 ${SIZE_CLASSES[size]}`}
        title={label}
      >
        <Image
          src={validLogoUrl}
          alt={label}
          fill
          sizes={IMAGE_SIZES[size]}
          unoptimized={!isConfiguredImageHost(validLogoUrl)}
          className={`object-contain dark:drop-shadow-[0_0_1.5px_rgba(255,255,255,0.22)] ${PADDING_CLASSES[size]}`}
          onError={() => setFailedUrl(validLogoUrl)}
        />
      </div>
    );
  }

  const acronym = team?.acronym ?? "TBD";
  const palette = TEAM_BRAND_COLORS[acronym] ?? {
    bg: "#202531",
    fg: "#f3f4f6",
    ring: "#2a303d",
  };

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${SIZE_CLASSES[size]}`}
      aria-label={label}
      title={label}
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className="h-full w-full"
        aria-hidden="true"
      >
        <polygon
          points="20,2 36,10 36,27 20,38 4,27 4,10"
          fill={palette.bg}
          stroke={palette.ring}
          strokeWidth="1.75"
        />
        <polygon
          points="20,6 32,12.5 32,25 20,33.5 8,25 8,12.5"
          fill="none"
          stroke={palette.ring}
          strokeOpacity="0.28"
          strokeWidth="1"
        />
      </svg>
      <span
        className="absolute inset-0 flex items-center justify-center font-mono font-bold tracking-tight"
        style={{ color: palette.fg }}
      >
        {acronym.slice(0, 4)}
      </span>
    </div>
  );
}
