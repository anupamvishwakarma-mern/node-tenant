import fs from "node:fs";
import path from "node:path";
import { packagePages } from "./package-nav";

const dir = path.join(process.cwd(), "src/content/packages");

/** Every { pkg, page } that has a Markdown file in content/packages. */
export const packagePageParams = () =>
  fs.readdirSync(dir).sort().flatMap((pkg) => packagePages.map(({ slug }) => ({ pkg, page: slug })));

/**
 * The Markdown of one page, ready for the site. Open questions for the maintainer ("TODO: [...]")
 * stay in the .md files, but visitors don't see them.
 */
export function readPackagePage(pkg: string, page: string): string {
  return fs
    .readFileSync(path.join(dir, pkg, `${page}.md`), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\n## Missing info \/ TODO list\n[\s\S]*?(?=\n## |$)/, "\n")
    .replace(/^(?:- )?TODO: \[.*\]\n/gm, "")
    .replace(/TODO: \[[^\]]*\]/g, "—");
}
