import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Be_Vietnam_Pro, JetBrains_Mono } from "next/font/google";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { SpoilerFreeProvider } from "@/hooks/useSpoilerFree";
import { THEME_STORAGE_KEY } from "@/hooks/useTheme";
import { getMatches } from "@/lib/data-service";
import "./globals.css";

const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var t=localStorage.getItem(k);var m=t==="light"||t==="dark"?t:"dark";var r=document.documentElement;r.setAttribute("data-theme",m);r.classList.toggle("dark",m==="dark");}catch(e){}})();`;

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0e14" },
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
  ],
};

const rawAppDomain = process.env.NEXT_PUBLIC_APP_DOMAIN?.trim();
const siteBaseUrl = rawAppDomain
  ? rawAppDomain.startsWith("http")
    ? rawAppDomain
    : `https://${rawAppDomain}`
  : "https://cs2-major-vn-hub.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteBaseUrl),
  title: "CS2 Major VN Hub — Lịch đấu, Watch Hub & Cục diện Swiss",
  description:
    "Trạm theo dõi CS2 dành cho cộng đồng Counter-Strike 2 Việt Nam: lịch thi đấu giờ VN (GMT+7), xem livestream chính chủ BLV Việt Nam, Highlight YouTube và chế độ Chống Spoiler toàn cục.",
  applicationName: "CS2 Major VN Hub",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "CS2 VN Hub",
  },
  openGraph: {
    type: "website",
    locale: "vi_VN",
    url: "/",
    siteName: "CS2 Major VN Hub",
    title: "CS2 Major VN Hub — Lịch đấu giờ VN, Watch Hub & Chống Spoiler",
    description:
      "Lịch thi đấu CS2 gom theo ngày giờ Việt Nam (GMT+7), xem livestream BLV Việt Nam, Highlight YouTube không lo bị spoil. 100% sạch, không cá cược.",
  },
  twitter: {
    card: "summary_large_image",
    title: "CS2 Major VN Hub — Lịch đấu giờ VN, Watch Hub & Chống Spoiler",
    description:
      "Lịch thi đấu CS2 giờ Việt Nam (GMT+7), luồng BLV Việt Nam, Highlight YouTube & chế độ Chống Spoiler toàn cục.",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { matches } = await getMatches();
  const primaryLiveMatchId =
    matches.find((m) => m.status === "live")?.id ?? matches[0]?.id ?? "";

  return (
    <html
      lang="vi"
      data-theme="dark"
      suppressHydrationWarning
      className={`dark ${beVietnamPro.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        suppressHydrationWarning
        className="flex min-h-dvh flex-col bg-bg-primary text-text-primary antialiased"
      >
        <SpoilerFreeProvider>
          <Navbar primaryLiveMatchId={primaryLiveMatchId} />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-6 sm:pt-7">
            {children}
          </main>
          <Footer />
        </SpoilerFreeProvider>
        <Analytics />
      </body>
    </html>
  );
}
