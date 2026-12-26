import { ImageResponse } from "next/og";

export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";
export const alt = "KINOMOVIES — Hindi Web Series, Movies, Anime & Mood Picker";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#07090D",
          backgroundImage:
            "radial-gradient(65% 55% at 20% 15%, rgba(255,196,107,0.22), transparent 65%), radial-gradient(55% 50% at 85% 80%, rgba(182,166,255,0.2), transparent 65%)",
          padding: "72px 84px",
          color: "#EEF0F2",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px", fontSize: 32, color: "#FFC46B" }}>
          <div
            style={{
              width: 18,
              height: 18,
              borderRadius: "999px",
              background: "#FFC46B",
            }}
          />
          <span>KINOMOVIES</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div style={{ fontSize: 78, lineHeight: 1.02, letterSpacing: "-0.02em" }}>
            Kya dekhein aaj raat?
          </div>
          <div style={{ fontSize: 30, color: "#AEB4BF", lineHeight: 1.4 }}>
            Auto-synced Hindi Web Series, Bollywood, South Indian, Korean Dramas &amp; Anime Watch Order Guide
          </div>
        </div>

        <div style={{ display: "flex", gap: "20px", fontSize: 22, color: "#D5D8DE" }}>
          <div style={{ padding: "10px 22px", borderRadius: "999px", border: "1px solid rgba(255,196,107,0.5)" }}>
            Complete Seasons &amp; Specials
          </div>
          <div style={{ padding: "10px 22px", borderRadius: "999px", border: "1px solid rgba(142,240,184,0.45)" }}>
            Movie Roulette Picker
          </div>
          <div style={{ padding: "10px 22px", borderRadius: "999px", border: "1px solid rgba(182,166,255,0.45)" }}>
            Free Watchlist (No Login)
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
