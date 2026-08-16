import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "@node-tenant - Enterprise Multi-Tenant Platform for Node.js",
  description: "Enterprise Multi-Tenant Platform for Node.js — framework-agnostic, ORM-agnostic, and production-ready.",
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
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
