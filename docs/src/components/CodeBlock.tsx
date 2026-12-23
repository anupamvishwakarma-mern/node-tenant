"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { highlight } from "@/components/highlight";

export function CodeBlock({ code, title }: { code: string; title?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard not available */
    }
  };

  return (
    <div className="codeblock my-4 overflow-hidden rounded-lg border border-[#cfe6ef] shadow-sm">
      <div className="flex items-center justify-between border-b border-[#cfe6ef] bg-[#e6f6fc] px-4 py-2 text-xs text-[#066787]">
        <span className="flex items-center gap-2.5">
          <span className="flex gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#087ea4]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#417e38]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" />
          </span>
          <span className="font-mono font-semibold">{title ?? ""}</span>
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-white"
          aria-label="Copy code"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="text-[13px] leading-relaxed">
        <code>
          {highlight(code, title).map(({ text, kind }, i) =>
            kind ? <span key={i} className={`hl-${kind}`}>{text}</span> : text,
          )}
        </code>
      </pre>
    </div>
  );
}
