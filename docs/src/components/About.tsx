import Link from "next/link";
import { about, type PageName } from "@/content/about";

/** Text with `code`, **bold** and [links](/docs/...). Nothing else is supported. */
function Rich({ text }: { text: string }) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g).map((part, i) => {
    if (part.startsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) return <Link key={i} href={link[2]}>{link[1]}</Link>;
    return part;
  });
}

export function RichList({ items, ordered }: { items: string[]; ordered?: boolean }) {
  const List = ordered ? "ol" : "ul";
  return (
    <List>
      {items.map((item) => (
        <li key={item}><Rich text={item} /></li>
      ))}
    </List>
  );
}

const Paragraphs = ({ items }: { items: string[] }) =>
  items.map((text) => <p key={text}><Rich text={text} /></p>);

/** "Why, when, where and how": goes near the top of a page. The text is in content/about.ts. */
export function About({ page }: { page: PageName }) {
  const { why, use, skip, where, how, howTitle } = about[page];
  return (
    <>
      <h2 id="why">Why do you need it?</h2>
      <Paragraphs items={why} />
      {use && (
        <>
          <h3 id="when">When should you use it?</h3>
          <RichList items={use} />
        </>
      )}
      {skip && (
        <>
          <p><strong>When should you skip it?</strong></p>
          <RichList items={skip} />
        </>
      )}
      {where && (
        <>
          <h3 id="where">Where does it fit in your app?</h3>
          <Paragraphs items={where} />
        </>
      )}
      {how && (
        <>
          <h3 id="how-it-works">{howTitle ?? "How does it work?"}</h3>
          <RichList items={how} ordered />
        </>
      )}
    </>
  );
}

/** "The theory": the ideas behind a page, for readers who want to understand more. */
export function Theory({ page }: { page: PageName }) {
  return (
    <>
      <h2 id="theory">The theory behind it</h2>
      {about[page].theory.map(({ title, text }) => (
        <div key={title}>
          <h3>{title}</h3>
          <Paragraphs items={text} />
        </div>
      ))}
    </>
  );
}
