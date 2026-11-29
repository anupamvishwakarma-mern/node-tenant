/** tenant-ai — future flagship. Documentation only; NOT implemented/released yet. Keep in sync with README.md. */
export const tenantAi = {
  name: "tenant-ai",
  tagline: "A tenant-aware AI chatbot layer.",
  /** Card copy from the maintainer's brief. */
  pitch:
    "Ek chatbot jo seedha tenant ke database se baat karta hai — aur automatically SIRF usi tenant ka data dekhta hai. Har SaaS ko aane wale mahino me aisa chatbot chahiye hoga, aur ye library usse plug-and-play banayegi. Coming soon.",
  /** The vision in 3-4 simple sentences. */
  vision: [
    "tenant-ai runs inside the tenant context.",
    "So every AI tool call sees only the current tenant's data.",
    "Every knowledge search is limited to that tenant too.",
    "You write no extra security code.",
  ],
  points: [
    {
      title: "Answers from the tenant's own data",
      text: "\"How many open orders do we have?\" The chatbot asks only that tenant's database.",
    },
    {
      title: "Runs tools safely",
      text: "Every tool call runs as the current tenant. It sees and changes only that tenant's records.",
    },
    {
      title: "Knowledge per tenant",
      text: "Search (RAG) looks only at documents of the current tenant.",
    },
    {
      title: "No extra setup",
      text: "It reuses the tenant that tenant.middleware() already found.",
    },
  ],
};
