import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0b0e14",
          borderRadius: 36,
          border: "6px solid rgba(240, 173, 78, 0.55)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
          }}
        >
          <div
            style={{
              fontSize: 64,
              fontWeight: 900,
              color: "#f0ad4e",
              letterSpacing: "-0.04em",
              lineHeight: 1,
            }}
          >
            CS2
          </div>
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: "#4f9cf9",
              letterSpacing: "0.08em",
            }}
          >
            VN HUB
          </div>
        </div>
      </div>
    ),
    size,
  );
}
