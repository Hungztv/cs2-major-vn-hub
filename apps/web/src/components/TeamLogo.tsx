import { TEAM_BRAND_COLORS } from "@/lib/mock-data";
import type { Team } from "@/types/database";

interface TeamLogoProps {
  team: Pick<Team, "name" | "acronym"> | null;
  size?: "sm" | "md" | "lg";
}

const SIZE_CLASSES: Record<NonNullable<TeamLogoProps["size"]>, string> = {
  sm: "h-8 w-8 text-[10px]",
  md: "h-10 w-10 text-xs",
  lg: "h-12 w-12 text-sm",
};

export function TeamLogo({ team, size = "md" }: TeamLogoProps) {
  const acronym = team?.acronym ?? "TBD";
  const palette = TEAM_BRAND_COLORS[acronym] ?? {
    bg: "#202531",
    fg: "#f3f4f6",
    ring: "#2a303d",
  };

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${SIZE_CLASSES[size]}`}
      aria-label={team?.name ?? "Chưa xác định"}
      title={team?.name ?? "Chưa xác định"}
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
