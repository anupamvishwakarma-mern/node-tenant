import { ArrowDown, ArrowRight } from "lucide-react";

const defaultSteps = [
  { title: "Request", detail: "acme.myapp.com/users" },
  { title: "Find tenant", detail: "slug \"acme\" → Acme" },
  { title: "Filter data", detail: "User.find() + { tenantId }" },
  { title: "Response", detail: "only Acme's users" },
];

/** request → find tenant → filter data → response */
export function FlowDiagram({ steps = defaultSteps }: { steps?: Array<{ title: string; detail: string }> }) {
  return (
    <div className="my-6 flex flex-col items-stretch gap-2 md:flex-row md:items-center">
      {steps.map((s, i) => (
        <div key={s.title} className="flex flex-col items-center gap-2 md:flex-1 md:flex-row">
          <div className="w-full rounded-lg border border-[#087ea4]/30 bg-[#e6f6fc] px-4 py-3 text-center">
            <div className="text-sm font-bold text-gray-900">{s.title}</div>
            <div className="mt-0.5 font-mono text-xs text-gray-600">{s.detail}</div>
          </div>
          {i < steps.length - 1 && (
            <>
              <ArrowDown className="h-5 w-5 shrink-0 text-[#087ea4] md:hidden" aria-hidden />
              <ArrowRight className="hidden h-5 w-5 shrink-0 text-[#087ea4] md:block" aria-hidden />
            </>
          )}
        </div>
      ))}
    </div>
  );
}
