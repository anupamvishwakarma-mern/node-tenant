import Link from "next/link";
import type { ReactNode } from "react";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";

/**
 * Renders the Markdown of content/packages. It knows only what those files use: headings, paragraphs,
 * lists (also "- [ ]"), tables, quotes, code fences, `code`, **bold** and links.
 */
/** Same rule as GitHub, so "#links" in the files keep working. */
const slugify = (text: string) =>
  text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[`*]/g, "").toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");

/** "guides.md#x" and "../tenant-core/guides.md#x" become site links. Everything else stays as it is. */
function siteHref(href: string, pkg: string): string {
  const file = href.match(/^(?:\.\.\/([^/]+)\/)?([a-z-]+)\.md(#.*)?$/);
  return file ? `/docs/${file[1] ?? pkg}/${file[2]}${file[3] ?? ""}` : href;
}

function inline(text: string, pkg: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*(?:[^*]|\*(?!\*))+\*\*|\[(?:[^\]`]|`[^`]*`)+\]\([^)\s]+\))/g).map((part, i) => {
    if (part.length > 1 && part.startsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.length > 4 && part.startsWith("**")) return <strong key={i}>{inline(part.slice(2, -2), pkg)}</strong>;
    const link = part.match(/^\[(.+)\]\(([^)\s]+)\)$/);
    if (link) {
      const href = siteHref(link[2], pkg);
      const label = inline(link[1], pkg);
      return href.startsWith("/") ? <Link key={i} href={href}>{label}</Link> : <a key={i} href={href}>{label}</a>;
    }
    return part;
  });
}

const cells = (row: string) =>
  (row.trim().replace(/^\|/, "").replace(/\|$/, "").match(/(?:\\\||`[^`]*`|[^|])*(?:\||$)/g) ?? [])
    .slice(0, -1)
    .map((c) => c.replace(/\|$/, "").trim().replaceAll("\\|", "|"));

const LIST = /^(?:[-*]|\d+\.) /;
const BLOCK = /^(#{1,6} |```|\||> |<!--|(?:[-*]|\d+\.) )/;

export function Markdown({ source, pkg }: { source: string; pkg: string }) {
  const lines = source.split("\n");
  const out: ReactNode[] = [];
  const usedIds = new Map<string, number>();
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const key = i;

    if (!line.trim() || line.startsWith("<!--")) {
      i++;
    } else if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) if (lines[i] !== "// no-check") code.push(lines[i]);
      i++;
      out.push(<CodeBlock key={key} title={lang === "bash" ? "terminal" : lang} code={code.join("\n")} />);
    } else if (/^#{1,6} /.test(line)) {
      const level = line.indexOf(" ");
      const text = line.slice(level + 1);
      const base = slugify(text);
      const seen = usedIds.get(base) ?? 0;
      usedIds.set(base, seen + 1);
      const Tag = `h${level}` as "h1";
      out.push(<Tag key={key} id={seen ? `${base}-${seen}` : base}>{inline(text, pkg)}</Tag>);
      i++;
    } else if (line.startsWith("|")) {
      const rows: string[][] = [];
      for (; i < lines.length && lines[i].startsWith("|"); i++) rows.push(cells(lines[i]));
      const [head, , ...body] = rows;
      out.push(
        <div key={key} className="table-wrap">
          <table>
            <thead><tr>{head.map((c, n) => <th key={n}>{inline(c, pkg)}</th>)}</tr></thead>
            <tbody>
              {body.map((row, r) => <tr key={r}>{row.map((c, n) => <td key={n}>{inline(c, pkg)}</td>)}</tr>)}
            </tbody>
          </table>
        </div>,
      );
    } else if (line.startsWith("> ")) {
      const quote: string[] = [];
      for (; i < lines.length && lines[i].startsWith(">"); i++) quote.push(lines[i].replace(/^> ?/, ""));
      out.push(<div key={key} className="alert alert-warning">{inline(quote.join(" "), pkg)}</div>);
    } else if (LIST.test(line)) {
      const Tag = /^\d/.test(line) ? "ol" : "ul";
      const items: string[] = [];
      for (; i < lines.length && lines[i].trim() && (LIST.test(lines[i]) || lines[i].startsWith("  ")); i++) {
        if (LIST.test(lines[i])) items.push(lines[i].replace(LIST, ""));
        else items[items.length - 1] += ` ${lines[i].trim()}`;
      }
      out.push(<Tag key={key}>{items.map((t, n) => <li key={n}>{inline(t.replace(/^\[ \] /, "☐ "), pkg)}</li>)}</Tag>);
    } else {
      const text: string[] = [line];
      for (i++; i < lines.length && lines[i].trim() && !BLOCK.test(lines[i]); i++) text.push(lines[i]);
      const paragraph = text.join(" ");
      const explain = paragraph.match(/^\*\*What happened here\?\*\* (.*)$/);
      out.push(
        explain
          ? <Explain key={key}>{inline(explain[1], pkg)}</Explain>
          : <p key={key}>{inline(paragraph, pkg)}</p>,
      );
    }
  }
  return <>{out}</>;
}
