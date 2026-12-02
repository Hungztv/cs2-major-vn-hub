import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CS2 Major VN Hub — Lịch đấu & Watch Hub",
    short_name: "CS2 VN Hub",
    description:
      "Lịch thi đấu CS2 giờ Việt Nam (GMT+7), xem livestream BLV Việt Nam, Highlight YouTube và chế độ Chống Spoiler.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0e14",
    theme_color: "#0b0e14",
    lang: "vi",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
