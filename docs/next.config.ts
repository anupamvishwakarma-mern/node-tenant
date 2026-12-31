import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/**
 * Content-Security-Policy for the docs site.
 *
 * The pages are prerendered, so there is no per-request nonce: Next.js and Google Tag Manager
 * need 'unsafe-inline' for their inline scripts.
 *
 * Tags added in the GTM container (GTM-PVGMKR3D) load from their own hosts. A new tag from a new
 * host is blocked by the browser until that host is listed here.
 */
const csp: Record<string, string[]> = {
  "default-src": ["'self'"],
  "script-src": [
    "'self'",
    "'unsafe-inline'",
    // Next.js dev mode needs eval; production does not.
    ...(isDev ? ["'unsafe-eval'"] : []),
    "https://*.googletagmanager.com",
    // Puboost, a custom HTML tag in the GTM container.
    "https://events.puboost.com",
  ],
  // fonts.googleapis.com, fonts.gstatic.com and data: fonts are for the GTM preview panel.
  "style-src": ["'self'", "'unsafe-inline'", "https://*.googletagmanager.com", "https://fonts.googleapis.com"],
  "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
  "img-src": [
    "'self'",
    "data:",
    "https://*.googletagmanager.com",
    "https://*.google-analytics.com",
    "https://*.google.com",
    "https://fonts.gstatic.com",
  ],
  "connect-src": [
    "'self'",
    "https://*.googletagmanager.com",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://*.google.com",
    "https://events.puboost.com",
  ],
  // The video walkthroughs, and the frame Google Tag Manager can open for its service worker.
  "frame-src": ["https://www.youtube-nocookie.com", "https://www.googletagmanager.com"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
};

const contentSecurityPolicy = Object.entries(csp)
  .map(([directive, sources]) => `${directive} ${sources.join(" ")}`)
  .join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // The link preview picture must load on other sites too.
        source: "/opengraph-image",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      {
        source: "/:path*",
        // GTM preview (Tag Assistant) talks to the window that opened the page, which this header
        // cuts off. Preview links carry ?gtm_debug=…, so leave the header out for them.
        missing: [{ type: "query", key: "gtm_debug" }],
        headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" }],
      },
    ];
  },
};

export default nextConfig;
