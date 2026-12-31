import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";

/** The picture shown when a link to the site is shared. Built once, at build time. */
export const alt = "node-tenant — Multi-tenancy for Node.js";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const logo = fs.readFileSync(path.join(process.cwd(), "public/logo.png")).toString("base64");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#ffffff",
          borderBottom: "24px solid #087ea4",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/png;base64,${logo}`} alt="" width={558} height={186} />
        <div style={{ marginTop: 48, fontSize: 56, color: "#111827" }}>Multi-tenancy for Node.js</div>
        <div style={{ marginTop: 20, fontSize: 32, color: "#4b5563" }}>
          MongoDB · PostgreSQL · MySQL · SQL Server · Prisma
        </div>
      </div>
    ),
    size,
  );
}
