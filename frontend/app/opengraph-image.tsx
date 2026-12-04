import { ImageResponse } from "next/og";

export const alt = "CloudDesk: every ticket investigated, every refund approved by a human";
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
          padding: 80,
          background: "#0f172a",
          color: "#ffffff",
        }}
      >
        <div style={{ fontSize: 40, fontWeight: 700, color: "#93a9f5" }}>CloudDesk</div>
        <div style={{ marginTop: 24, fontSize: 68, fontWeight: 700, lineHeight: 1.1 }}>
          Every ticket, investigated. Every refund, approved by a human.
        </div>
        <div style={{ marginTop: 32, fontSize: 28, color: "#cbd5e1" }}>A demo and reference build</div>
      </div>
    ),
    size,
  );
}
