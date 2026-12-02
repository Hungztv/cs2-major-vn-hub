import { ImageResponse } from "next/og";

export const alt =
  "CS2 Major VN Hub — Lịch thi đấu giờ Việt Nam (GMT+7), Watch Hub & Chống Spoiler";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background:
            "radial-gradient(circle at 12% 14%, rgba(240, 173, 78, 0.18), transparent 45%), radial-gradient(circle at 88% 85%, rgba(79, 156, 249, 0.22), transparent 48%), #0b0e14",
          color: "#f8fafc",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Top Accent Strip */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 8,
            background: "linear-gradient(90deg, #f0ad4e 0%, #4f9cf9 65%, transparent 100%)",
          }}
        />

        {/* Top Row: Brand Pill + Clean Badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
            }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 14,
                border: "2px solid rgba(240, 173, 78, 0.65)",
                background: "#151a24",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#f0ad4e",
                fontSize: 22,
                fontWeight: 900,
              }}
            >
              CS2
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
              }}
            >
              <span
                style={{
                  fontSize: 24,
                  fontWeight: 800,
                  color: "#f8fafc",
                  letterSpacing: "-0.02em",
                }}
              >
                CS2 MAJOR VN HUB
              </span>
              <span
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  color: "#94a3b8",
                }}
              >
                PGL Major Singapore 2026 · Asia/Ho_Chi_Minh (GMT+7)
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 20px",
              borderRadius: 999,
              border: "1px solid rgba(34, 197, 94, 0.45)",
              background: "rgba(34, 197, 94, 0.14)",
              color: "#4ade80",
              fontSize: 18,
              fontWeight: 700,
            }}
          >
            100% Sạch · Không cá cược
          </div>
        </div>

        {/* Center Main Headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 18,
            maxWidth: 980,
          }}
        >
          <div
            style={{
              fontSize: 64,
              fontWeight: 900,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#ffffff",
            }}
          >
            Lịch đấu CS2 giờ Việt Nam &amp; Phòng xem BLV chính chủ
          </div>
          <div
            style={{
              fontSize: 26,
              fontWeight: 500,
              lineHeight: 1.4,
              color: "#cbd5e1",
            }}
          >
            Quét lịch chuẩn HLTV · Xem lại Highlight không lo bị spoil · Bảng Swiss &amp; Playoffs trực quan
          </div>
        </div>

        {/* Bottom Feature Pills */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            borderTop: "1px solid rgba(148, 163, 184, 0.22)",
            paddingTop: 26,
          }}
        >
          <div style={{ display: "flex", gap: 14 }}>
            <div
              style={{
                padding: "10px 18px",
                borderRadius: 10,
                background: "rgba(240, 173, 78, 0.16)",
                border: "1px solid rgba(240, 173, 78, 0.45)",
                color: "#f0ad4e",
                fontSize: 18,
                fontWeight: 700,
              }}
            >
              Chống Spoiler toàn cục
            </div>
            <div
              style={{
                padding: "10px 18px",
                borderRadius: 10,
                background: "rgba(79, 156, 249, 0.16)",
                border: "1px solid rgba(79, 156, 249, 0.45)",
                color: "#60a5fa",
                fontSize: 18,
                fontWeight: 700,
              }}
            >
              Luồng BLV VN &amp; Highlight
            </div>
            <div
              style={{
                padding: "10px 18px",
                borderRadius: 10,
                background: "rgba(31, 39, 55, 0.9)",
                border: "1px solid rgba(148, 163, 184, 0.3)",
                color: "#e2e8f0",
                fontSize: 18,
                fontWeight: 700,
              }}
            >
              Bình chọn &amp; Chat Live
            </div>
          </div>

          <span
            style={{
              fontSize: 18,
              fontWeight: 700,
              color: "#94a3b8",
            }}
          >
            cs2-major-vn-hub.vercel.app
          </span>
        </div>
      </div>
    ),
    size,
  );
}
