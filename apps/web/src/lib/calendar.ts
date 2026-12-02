import type { MatchWithRelations } from "@/types/database";

function formatGoogleCalendarUtc(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Builds a zero-dependency Google Calendar event creation URL for a scheduled CS2 match.
 */
export function buildGoogleCalendarUrl(match: MatchWithRelations): string {
  const start = new Date(match.scheduled_at);
  const durationMinutes =
    match.best_of === 5 ? 270 : match.best_of === 3 ? 180 : 90;
  const end = new Date(start.getTime() + durationMinutes * 60_000);

  const teamA = match.team_a?.name ?? match.team_a?.acronym ?? "TBD";
  const teamB = match.team_b?.name ?? match.team_b?.acronym ?? "TBD";
  const tournamentName = match.tournament.short_name || match.tournament.name;

  const title = `[CS2] ${teamA} vs ${teamB} (${tournamentName} · BO${match.best_of})`;

  const rawDomain = process.env.NEXT_PUBLIC_APP_DOMAIN?.trim();
  const baseUrl = rawDomain
    ? rawDomain.startsWith("http")
      ? rawDomain.replace(/\/+$/, "")
      : `https://${rawDomain.replace(/\/+$/, "")}`
    : "https://cs2-major-vn-hub.vercel.app";

  const watchUrl = `${baseUrl}/matches/${match.id}`;

  const detailsLines = [
    `Giải đấu: ${match.tournament.name}`,
    match.round_label ? `Vòng đấu: ${match.round_label}` : null,
    `Thể thức: BO${match.best_of}`,
    `Xem trực tiếp BLV Việt Nam & Chống Spoiler tại: ${watchUrl}`,
  ].filter(Boolean);

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${formatGoogleCalendarUtc(start)}/${formatGoogleCalendarUtc(end)}`,
    details: detailsLines.join("\n"),
    location: watchUrl,
    ctz: "Asia/Ho_Chi_Minh",
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
