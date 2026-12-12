/** "What happened here?" — one-line explanation shown after every code block. */
export function Explain({ children }: { children: React.ReactNode }) {
  return (
    <p className="!mt-1 rounded-md border-l-4 border-[#417e38] bg-[#eff7ee] px-3 py-2 text-sm !text-gray-800">
      <strong>What happened here?</strong> {children}
    </p>
  );
}

const defaultTerms: Array<[string, string]> = [
  ["Tenant", "One customer of your app, e.g. \"Acme Corp\"."],
  ["Strategy", "How tenant data is kept apart: shared database, schema, or own database."],
  ["Resolver", "How the library finds the tenant from a request, e.g. from the subdomain."],
  ["Storage adapter", "Where the list of tenants is saved. Here: MongoDB."],
  ["ORM adapter", "The part that filters your Mongoose queries by tenant."],
];

/** The "Terms" box: every term defined in one line. */
export function TermsBox({ terms = defaultTerms }: { terms?: Array<[string, string]> }) {
  return (
    <div className="not-prose my-6 rounded-lg border border-gray-200 bg-gray-50 p-4">
      <div className="mb-2 text-sm font-bold uppercase tracking-wide text-gray-500">Terms</div>
      <dl className="space-y-1.5 text-sm">
        {terms.map(([term, meaning]) => (
          <div key={term} className="flex flex-col sm:flex-row sm:gap-2">
            <dt className="shrink-0 font-bold text-gray-900 sm:w-36">{term}</dt>
            <dd className="text-gray-700">{meaning}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
