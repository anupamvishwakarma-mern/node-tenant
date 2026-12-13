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
      {/* Browser extensions (e.g. Grammarly) add attributes to <body> before React hydrates.
          This only ignores attribute differences on <body> itself; the page inside is still checked. */}
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
