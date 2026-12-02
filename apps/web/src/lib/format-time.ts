/**
 * Timezone formatting utilities for CS2 Major VN Hub.
 * Database / API payloads use UTC (TIMESTAMPTZ).
 * All UI output is formatted to Vietnam Time: Asia/Ho_Chi_Minh (GMT+7).
 */

export const VN_TIMEZONE = "Asia/Ho_Chi_Minh";

const timeFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: VN_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: VN_TIMEZONE,
  day: "2-digit",
  month: "2-digit",
});

const fullDateFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: VN_TIMEZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: VN_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const weekdayDateFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: VN_TIMEZONE,
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
});

function toDate(isoUtc: string): Date {
  return new Date(isoUtc);
}

/** Returns HH:mm in Asia/Ho_Chi_Minh (e.g. "21:30"). */
export function formatVnTime(isoUtc: string): string {
  return timeFormatter.format(toDate(isoUtc));
}

/** Returns dd/MM in Asia/Ho_Chi_Minh (e.g. "02/12"). */
export function formatVnDate(isoUtc: string): string {
  return dateFormatter.format(toDate(isoUtc));
}

/** Returns YYYY-MM-DD key in Asia/Ho_Chi_Minh for reliable day grouping. */
export function getVnDayKey(dateOrIso: Date | string): string {
  const date = typeof dateOrIso === "string" ? toDate(dateOrIso) : dateOrIso;
  return dayKeyFormatter.format(date);
}

/** Returns Vietnamese weekday + dd/MM in Asia/Ho_Chi_Minh (e.g. "Thứ Năm, 03/12"). */
export function formatVnWeekdayDate(isoUtc: string): string {
  const raw = weekdayDateFormatter.format(toDate(isoUtc));
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/**
 * Formats match schedule per docs/UI_THEME.md:
 * - Same VN day: "21:30"
 * - Different VN day: "03/12 · 01:00"
 */
export function formatVnMatchSchedule(
  isoUtc: string,
  referenceDate?: Date,
): string {
  const target = toDate(isoUtc);
  const timeStr = timeFormatter.format(target);
  if (referenceDate && getVnDayKey(target) === getVnDayKey(referenceDate)) {
    return timeStr;
  }
  return `${dateFormatter.format(target)} · ${timeStr}`;
}

/** Returns full date & time with GMT+7 marker (e.g. "02/12/2026 · 21:30 GMT+7"). */
export function formatVnFullDateTime(isoUtc: string): string {
  const target = toDate(isoUtc);
  return `${fullDateFormatter.format(target)} · ${timeFormatter.format(target)} GMT+7`;
}

/**
 * Computes human-readable Vietnamese countdown until a UTC timestamp.
 * Returns null if the target time is in the past.
 */
export function formatCountdown(isoUtc: string, nowMs: number): string | null {
  const diffMs = toDate(isoUtc).getTime() - nowMs;
  if (diffMs <= 0) {
    return null;
  }

  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 1) {
    return "Sắp bắt đầu";
  }

  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `Còn ${days}ng ${hours}g` : `Còn ${days} ngày`;
  }
  if (hours > 0) {
    return minutes > 0 ? `Còn ${hours}g ${minutes}p` : `Còn ${hours} giờ`;
  }
  return `Còn ${minutes} phút`;
}

/** Formats viewer count compactly for Vietnamese esports viewers (e.g. "28,4N"). */
export function formatViewerCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(".", ",")}N`;
  }
  return String(count);
}

/** Formats internal CS2 map names (e.g. "de_mirage" -> "Mirage"). */
export function formatMapName(rawMapName: string): string {
  const clean = rawMapName.replace(/^de_/i, "");
  if (clean.toLowerCase() === "dust2") return "Dust2";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}
