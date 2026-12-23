# @node-tenant/ai beta: launch and feedback kit (maintainer)

Everything needed to launch `0.1.0-beta.0` and collect feedback. The files in the repo are ready; the steps marked **(you, on GitHub)** need the maintainer's account, so an AI session does not do them.

| Ready in the repo | What it does |
|---|---|
| `.github/DISCUSSION_TEMPLATE/beta-feedback.yml` | The 10-question feedback form, used when someone starts a discussion in the **Beta feedback** category |
| `.github/ISSUE_TEMPLATE/ai-beta-bug.yml`, `ai-beta-feature.yml` | Bug and feature forms (version, database, ORM, AI provider) |
| `.github/ISSUE_TEMPLATE/config.yml` | The "New issue" page also offers: private security report, Beta feedback discussions, docs |
| `SECURITY.md` | How to report a security problem privately |
| Docs: `AiNotice` (top of every `/docs/tenant-ai` page) | Feedback, bug and security links |
| `packages/tenant-ai/README.md` | "Beta feedback" section (shown on the npm page) |
| `packages/tenant-ai/package.json` | `homepage`, `repository`, `bugs`: npm shows these links |

GitHub reads the templates from the **default branch**, so they work once this PR is merged.

## Launch order

1. CI on the beta PR is green (it runs the full suite on MongoDB, PostgreSQL, MySQL and SQL Server).
2. **(you, on GitHub)** Steps A–D below. A–C can be done before the merge.
3. **(you)** Publish: `packageinstallation.md` → "@node-tenant/ai beta".
4. Add the release to `docs/src/content/changelog.ts`, merge the PR (docs deploy).
5. **(you, on GitHub)** Step E: the pinned welcome post.
6. Share: the posts at the end of this file, and the tenant-ai preview video.

## A. Create the "Beta feedback" discussion category (you, on GitHub)

Repo → **Discussions** → pencil icon next to **Categories** → **New category**:

- Name: `Beta feedback` (the slug must be **`beta-feedback`**: the form file and every link use it)
- Description: `Tried the @node-tenant/ai beta? Tell us how it went.`
- Format: **Open-ended discussion**

Check: `https://github.com/anupamvishwakarma-mern/node-tenant/discussions/categories/beta-feedback` opens the category.

## B. Turn on private vulnerability reporting (you, on GitHub)

Repo → **Settings** → **Code security** (or "Security") → **Private vulnerability reporting** → **Enable**.

Without this, the "Report a vulnerability" links in `SECURITY.md`, the docs and the issue page do not work.

## C. Create the `ai-beta` label (you)

The forms add this label so beta reports are easy to find. In PowerShell:

```powershell
gh label create ai-beta --color 7c3aed --description "@node-tenant/ai beta" -R anupamvishwakarma-mern/node-tenant
```

## D. (Optional) A Google Form for people without GitHub (you)

Same questions as the discussion form. Settings: do not collect email addresses unless people want a reply (add an optional "Email, if you want an answer" question). Link it in the welcome post and in your video descriptions.

1. What did you try @node-tenant/ai for? *(paragraph)*
2. Database and ORM *(checkboxes: Mongoose + MongoDB, Prisma + PostgreSQL, Prisma + MySQL, Prisma + SQL Server, Prisma + SQLite, Other)*
3. AI provider *(checkboxes: OpenAI, Anthropic, Gemini, Local model, MCP client, Only the pretend AI from the Quick Start)*
4. How long did the AI Quick Start take? *(multiple choice: under 5 min, 5–15 min, 15–60 min, more than an hour, did not finish)*
5. Where did you get stuck, or what in the docs was unclear? *(paragraph)*
6. Were the AI's answers right? Any wrong or strange answer? *(paragraph)*
7. Would you use it in production? *(multiple choice: yes as it is, yes after a stable release, not yet, no)*
8. What stops you from using it in production today? *(paragraph)*
9. Which feature do you need most? *(paragraph)*
10. How likely are you to recommend it to another developer? *(linear scale 0–10)*

Add a line at the top: "Found a security problem? Please don't write it here: report it privately at https://github.com/anupamvishwakarma-mern/node-tenant/security/advisories/new".

## E. The pinned welcome post (you, on GitHub, after the publish)

Discussions → **Beta feedback** → **New discussion** → paste the text below → after posting: **Pin discussion**.

Title: `👋 @node-tenant/ai beta is out: try it and tell us what you think`

```markdown
**@node-tenant/ai** lets your users ask an AI about their own data, without the AI ever touching your database or another tenant's data. The beta is on npm:

    npm install @node-tenant/ai@beta

**Start here:** [AI Quick Start](https://node-tenant-docs.vercel.app/docs/tenant-ai/quick-start). It builds on the 5-Minute Quick Start and includes a pretend AI, so you can try it without an AI account.

### We'd love to hear from you

- **Feedback (3 min):** start a new discussion in this category. The form asks 10 short questions.
- **Bug:** [open a bug report](https://github.com/anupamvishwakarma-mern/node-tenant/issues/new?template=ai-beta-bug.yml)
- **Security problem** (one tenant can see another tenant's data, a check can be bypassed): [report it privately](https://github.com/anupamvishwakarma-mern/node-tenant/security/advisories/new). Please never post it in public.

### Things we especially want to know

- Did the AI Quick Start work in under 5 minutes?
- Which database, ORM and AI provider did you use?
- What would stop you from using it in production?

The API can still change before 1.0, so pin the exact version (`0.1.0-beta.0`) if you build on it. Thank you for trying it! 🙏
```

## F. Posts to share (you)

**LinkedIn / X (English):**

> Building a SaaS and want an AI chat over each customer's data, without giving the AI your database?
>
> I just released the beta of @node-tenant/ai. Your AI only asks a gateway. The gateway checks every request, and adds the tenant from the request itself, never from the AI. Read-only by default.
>
> Works with Mongoose and Prisma, and with OpenAI, Anthropic, Gemini or a local model.
>
> npm install @node-tenant/ai@beta
> Docs: https://node-tenant-docs.vercel.app/docs/tenant-ai
>
> I'd love your feedback 🙏 https://github.com/anupamvishwakarma-mern/node-tenant/discussions/categories/beta-feedback

**Hinglish (WhatsApp / Instagram / YouTube community post):**

> SaaS bana rahe ho aur har customer ke data par AI chat chahiye? AI ko database dena risky hai.
> @node-tenant/ai ka beta aa gaya hai: AI sirf gateway se poochta hai, gateway har request check karta hai, aur ek customer ka data doosre ko kabhi nahi dikhta.
> Try karo: npm install @node-tenant/ai@beta
> Feedback do (3 min): https://github.com/anupamvishwakarma-mern/node-tenant/discussions/categories/beta-feedback

**Reddit (r/node, r/SaaS):** post the welcome text from step E. Say clearly that it is your own project and a beta.

## G. Every week during the beta

- Read new discussions, `ai-beta` issues and form answers. Answer within a few days.
- Security reports first: fix, publish the next beta, then credit the reporter.
- Fixes ship as `0.1.0-beta.1`, `0.1.0-beta.2`, ... (`packageinstallation.md`), each with a CHANGELOG entry and a line in `docs/src/content/changelog.ts`.
- Track: npm weekly downloads (`npm view @node-tenant/ai`), `/docs/tenant-ai` page views (Google Tag Manager), number of feedback replies.
