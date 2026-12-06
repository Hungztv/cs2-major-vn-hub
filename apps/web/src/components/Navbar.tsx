"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  Eye,
  EyeOff,
  Moon,
  Radio,
  Shield,
  Sun,
  Trophy,
  Users,
} from "lucide-react";
import { CoffeeSupportButton } from "@/components/CoffeeSupportButton";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import { useTheme } from "@/hooks/useTheme";

const NAV_ITEMS = [
  { href: "/", label: "Lịch đấu", icon: CalendarDays },
  { href: "/standings", label: "Swiss & Playoffs", icon: Trophy },
  { href: "/teams", label: "Đội tuyển", icon: Shield },
  { href: "/players", label: "Tuyển thủ", icon: Users },
] as const;

interface NavbarProps {
  primaryLiveMatchId: string;
}

export function Navbar({ primaryLiveMatchId }: NavbarProps) {
  const pathname = usePathname();
  const { isSpoilerFree, toggleSpoilerFree } = useSpoilerFree();
  const { isDark, toggleTheme } = useTheme();

  const isMatchesRoute = pathname === "/" || pathname.startsWith("/matches/");
  const isWatchRoute = pathname.startsWith("/matches/");
  const isStandingsRoute = pathname.startsWith("/standings");
  const isTeamsRoute = pathname.startsWith("/teams");
  const isPlayersRoute = pathname.startsWith("/players");

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border-subtle bg-bg-primary/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3">
          {/* Brand + Desktop Menu */}
          <div className="flex min-w-0 items-center gap-4 sm:gap-6">
            <Link
              href="/"
              className="group flex min-h-[44px] shrink-0 items-center gap-2.5 focus-visible:rounded-md"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-md border border-cs2-t/40 bg-bg-surface text-cs2-t transition-colors group-hover:border-cs2-t">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  <circle
                    cx="12"
                    cy="12"
                    r="6"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  />
                  <path
                    d="M12 2v4M12 18v4M2 12h4M18 12h4"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                </svg>
              </span>
              <div className="flex flex-col leading-none">
                <span className="text-sm font-bold tracking-tight text-text-primary sm:text-base">
                  CS2 Major VN
                </span>
                <span className="text-[11px] font-medium text-text-muted">
                  Singapore 2026
                </span>
              </div>
            </Link>

            <nav
              aria-label="Điều hướng chính"
              className="hidden items-center gap-1 sm:flex"
            >
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.href === "/"
                    ? isMatchesRoute
                    : item.href === "/standings"
                      ? isStandingsRoute
                      : item.href === "/teams"
                        ? isTeamsRoute
                        : isPlayersRoute;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-bg-elevated text-text-primary"
                        : "text-text-secondary hover:bg-bg-surface hover:text-text-primary"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right Controls: Coffee Support + Theme Toggle + Global Spoiler-Free Toggle */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <CoffeeSupportButton variant="navbar" />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                isDark
                  ? "Chuyển sang giao diện Sáng"
                  : "Chuyển sang giao diện Tối"
              }
              title={
                isDark
                  ? "Đang dùng giao diện Tối — bấm để chuyển sang Sáng"
                  : "Đang dùng giao diện Sáng — bấm để chuyển sang Tối"
              }
              className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-md border border-border-subtle bg-bg-surface px-2.5 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary sm:min-h-[40px] sm:px-3"
            >
              {isDark ? (
                <Sun
                  className="h-4 w-4 shrink-0 text-cs2-t"
                  aria-hidden="true"
                />
              ) : (
                <Moon
                  className="h-4 w-4 shrink-0 text-cs2-ct"
                  aria-hidden="true"
                />
              )}
              <span className="hidden md:inline">
                {isDark ? "Sáng" : "Tối"}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={isSpoilerFree}
              onClick={toggleSpoilerFree}
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors sm:gap-2 sm:px-3.5 sm:text-sm ${
                isSpoilerFree
                  ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                  : "border-border-subtle bg-bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary"
              }`}
              title={
                isSpoilerFree
                  ? "Đang bật Chống Spoiler — bấm để hiện tất cả tỷ số"
                  : "Bấm để ẩn toàn bộ tỷ số và kết quả"
              }
            >
              {isSpoilerFree ? (
                <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Chống Spoiler</span>
              <span className="sm:hidden">Spoiler</span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none ${
                  isSpoilerFree
                    ? "bg-cs2-t text-cs2-t-fg"
                    : "bg-bg-elevated text-text-muted"
                }`}
              >
                {isSpoilerFree ? "BẬT" : "TẮT"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (one-handed 360px+ ergonomics, 5 balanced tabs) */}
      <nav
        aria-label="Điều hướng di động"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border-subtle bg-bg-primary/95 backdrop-blur-md sm:hidden"
      >
        <div className="grid grid-cols-5">
          <Link
            href="/"
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap ${
              pathname === "/" ? "text-cs2-t" : "text-text-secondary"
            }`}
          >
            <CalendarDays className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span className="truncate">Lịch đấu</span>
          </Link>

          <Link
            href={
              primaryLiveMatchId ? `/matches/${primaryLiveMatchId}` : "/"
            }
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap ${
              isWatchRoute ? "text-status-live" : "text-text-secondary"
            }`}
          >
            <span className="relative flex items-center justify-center">
              <Radio className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="animate-live-beacon absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-status-live" />
            </span>
            <span className="truncate">Xem Live</span>
          </Link>

          <Link
            href="/standings"
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap ${
              isStandingsRoute ? "text-cs2-t" : "text-text-secondary"
            }`}
          >
            <Trophy className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span className="truncate">Swiss/PO</span>
          </Link>

          <Link
            href="/teams"
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap ${
              isTeamsRoute ? "text-cs2-t" : "text-text-secondary"
            }`}
          >
            <Shield className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span className="truncate">Đội</span>
          </Link>

          <Link
            href="/players"
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap ${
              isPlayersRoute ? "text-cs2-t" : "text-text-secondary"
            }`}
          >
            <Users className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span className="truncate">Tuyển thủ</span>
          </Link>
        </div>
      </nav>
    </>
  );
}
