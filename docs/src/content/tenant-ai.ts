/** tenant-ai — future flagship. Phases 1–6 code exists in packages/tenant-ai (one package; subpaths /openai, /anthropic, /gemini, /mcp) but is NOT released yet. Keep in sync with README.md. */
export const tenantAi = {
  name: "tenant-ai",
  tagline: "A secure data gateway for your own AI.",
  /** Card copy. The AI never connects to the database (see process.md §8). */
  pitch:
    "Bring your own AI. tenant-ai lets it answer questions about one tenant's data. The AI never gets your database. It can only ask the gateway, and the gateway checks every request. Coming soon.",
  /** The vision in 4 short sentences. */
  vision: [
    "Your AI sends a small, structured question to the gateway.",
    "The gateway checks it and runs it, read-only, for the current tenant only.",
    "The tenant comes from the request, never from the AI.",
    "You list your models once. You write no query code.",
  ],
  points: [
    {
      title: "Any AI",
      text: "OpenAI, Anthropic, Gemini or a local model. tenant-ai bundles no AI library.",
    },
    {
      title: "Read-only and checked",
      text: "The AI can't write SQL or Mongo queries. The gateway checks every field, filter and limit first.",
    },
    {
      title: "Secrets stay hidden",
      text: "Fields like password, token or apiKey are hidden by default. You can hide or mask more.",
    },
    {
      title: "Everything is logged",
      text: "Every AI query, allowed or refused, goes to your audit log.",
    },
  ],
};
