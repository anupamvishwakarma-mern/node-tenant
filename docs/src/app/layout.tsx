import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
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
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
