import fs from "node:fs";
import path from "node:path";
import type { MetadataRoute } from "next";
import { packagePageParams } from "@/content/package-pages";
import { comingSoon } from "@/content/roadmap";
import { SITE_URL } from "@/content/site";

/** Old URLs that are kept working but point to another page as canonical. */
const ALIASES = new Set(["/docs/tenant-cli"]);

/** Every folder under src/app with its own page.tsx. Dynamic [param] folders are listed below. */
function staticRoutes(dir: string, route = ""): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      return entry.name.startsWith("[") ? [] : staticRoutes(path.join(dir, entry.name), `${route}/${entry.name}`);
    }
    return entry.name === "page.tsx" ? [route] : [];
  });
}

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    ...staticRoutes(path.join(process.cwd(), "src/app")),
    ...packagePageParams().map(({ pkg, page }) => `/docs/${pkg}/${page}`),
    ...comingSoon.map(({ name }) => `/docs/roadmap/${name}`),
  ];
  return routes
    .filter((route) => !ALIASES.has(route))
    .sort()
    .map((route) => ({ url: `${SITE_URL}${route}` }));
}
