import { ImageResponse } from "next/og";

// WhatsApp / Telegram / X paylaşım önizlemesi (build anında bir kez üretilir)
export const alt = "Indie Core Live Invest — Community Choice";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 90px",
          background: "radial-gradient(circle at 15% 10%, #4c1d95 0%, #060609 55%), #060609",
          color: "#fafafa",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 34, letterSpacing: 8, color: "#fb923c", fontWeight: 700 }}>
          INDIE CORE DEMO DAY
        </div>
        <div style={{ display: "flex", fontSize: 104, fontWeight: 800, lineHeight: 1.05, marginTop: 24 }}>Live Invest</div>
        <div style={{ display: "flex", fontSize: 40, color: "#d4d4d8", marginTop: 28, maxWidth: 950 }}>
          Girişimlere canlı yatırım yapın, Community Choice şampiyonunu birlikte belirleyelim.
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 56,
            fontSize: 34,
            fontWeight: 700,
            color: "#060609",
            background: "#fb923c",
            padding: "14px 30px",
            borderRadius: 999,
            alignSelf: "flex-start",
          }}
        >
          invest.gamedev.ist
        </div>
      </div>
    ),
    size,
  );
}
