import Link from "next/link";
import type { Metadata } from "next";
import { RichList } from "@/components/About";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain } from "@/components/Explain";
import { releases } from "@/content/changelog";

export const metadata: Metadata = {
  title: "Changelog — node-tenant",
  description: "What is new, what is fixed, and what to check before you update.",
};

// Releases are newest first, so the first version found for a package is its latest one.
const latest = new Map<string, { version: string; id: string; date: string }>();
for (const { id, date, versions } of releases)
  for (const [pkg, version] of versions) if (!latest.has(pkg)) latest.set(pkg, { version, id, date });

export default function ChangelogPage() {
  return (
    <>
      <h1>Changelog</h1>
      <p>
        A changelog lists what changed in each version. Read <strong>Before you update</strong> first. It tells you if
        your code must change.
      </p>

      <h2 id="latest">Latest versions</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Package</th><th>Version</th><th>Released</th></tr>
          </thead>
          <tbody>
            {[...latest].map(([pkg, { version, id, date }]) => (
              <tr key={pkg}>
                <td><Link href={`/docs/${pkg}`}>{pkg}</Link></td>
                <td><code>{version}</code></td>
                <td><a href={`#${id}`}>{date}</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 id="how-to-update">How to update</h2>
      <p>Update all your node-tenant packages together. They must share one tenant-core.</p>
      <CodeBlock
        title="terminal"
        code={"npm install @node-tenant/tenant-core@latest @node-tenant/tenant-mongoose@latest\nnpm ls @node-tenant/tenant-core"}
      />
      <Explain>
        The first command updates the packages. List the ones that you use. The second command must show one version of
        tenant-core.
      </Explain>
      <p>
        All versions start with <code>0.</code>. At this stage, a change of the middle number (0.2 → 0.3) can change how
        things work. A change of the last number (0.2.0 → 0.2.1) should be safe.
      </p>

      {releases.map(({ id, date, title, versions, added, fixed, update }) => (
        <section key={id}>
          <h2 id={id}>{title}</h2>
          <p><strong>{date}</strong></p>
          <p className="flex flex-wrap gap-1.5">
            {versions.map(([pkg, version]) => <code key={pkg}>{pkg} {version}</code>)}
          </p>
          {added && (<><h3>New</h3><RichList items={added} /></>)}
          {fixed && (<><h3>Fixed</h3><RichList items={fixed} /></>)}
          <h3>Before you update</h3>
          <RichList items={update} />
        </section>
      ))}
    </>
  );
}
