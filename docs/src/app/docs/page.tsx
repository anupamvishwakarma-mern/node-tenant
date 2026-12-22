import Link from "next/link";
import type { Metadata } from "next";
import { About, Theory } from "@/components/About";
import { CodeBlock } from "@/components/CodeBlock";
import { Explain, TermsBox } from "@/components/Explain";
import { FlowDiagram } from "@/components/FlowDiagram";
import { tenantJs } from "@/content/snippets";

export const metadata: Metadata = {
  title: "What is this? — node-tenant",
  description: "Multi-tenancy for Express + MongoDB, explained for beginners.",
};

export default function WhatIsThisPage() {
  return (
    <>
      <h1>What is this?</h1>
      <p>
        <strong>Multi-tenancy</strong>: Serving multiple customers (tenants) from a single app, with each customer&apos;s data kept separate. This library finds the tenant of every request. Then it filters every database query to that tenant.
      </p>
      <FlowDiagram />

      <h2 id="for-me">Is this for me?</h2>
      <ul>
        <li>You are building one app that many companies or teams will use.</li>
        <li>Each company must see <strong>only its own</strong> data.</li>
        <li>You use Express and MongoDB (Mongoose).</li>
      </ul>

      <TermsBox />

      <About page="what-is-this" />

      <h2 id="example">What it looks like</h2>
      <p>This file is the whole multi-tenant setup:</p>
      <CodeBlock title="tenant.js" code={tenantJs} />
      <Explain>
        You told the library three things. Keep data in one database (<code>tenantId</code>). Find the tenant from the
        subdomain. Save tenants in MongoDB.
      </Explain>
      <Theory page="what-is-this" />

      <p>
        Next: build a working app in the <Link href="/docs/quick-start">5-Minute Quick Start</Link>.
      </p>
    </>
  );
}
