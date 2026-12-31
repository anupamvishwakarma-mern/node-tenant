import type { Metadata } from "next";
import { GoogleTagManager } from "@next/third-parties/google";
import { SITE_URL } from "@/content/site";
import "./globals.css";

/** Google Tag Manager container for the docs site. Loaded only in production builds, so local dev visits are not counted. */
const GTM_ID = "GTM-PVGMKR3D";
const loadGtm = process.env.NODE_ENV === "production";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // "./" means "the current page", so every page is its own canonical URL.
  alternates: { canonical: "./" },
  openGraph: { type: "website", siteName: "node-tenant", locale: "en_US", url: "./" },
  twitter: { card: "summary_large_image" },
  title: "node-tenant — Multi-tenancy for Node.js",
  description: "Add multi-tenancy to an Express + MongoDB app in 5 minutes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`font-sans h-full antialiased`}
    >
      {loadGtm && <GoogleTagManager gtmId={GTM_ID} />}
      {/* Browser extensions (e.g. Grammarly) add attributes to <body> before React hydrates.
          This only ignores attribute differences on <body> itself; the page inside is still checked. */}
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
