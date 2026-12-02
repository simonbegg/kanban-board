# ThreeLanes

A Kanban board with a fixed three-lane workflow (To Do → Doing → Done), sold as a SaaS with Free and Pro plans. Live at [www.threelanes.app](https://www.threelanes.app).

**Stack:** Next.js 16 (App Router) + React 19, TypeScript, Tailwind v4 + shadcn/ui, Neon (Postgres, Neon Auth, Data API), Paddle billing, Resend email, Vercel hosting.

## Run it locally

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

You need a `.env.local` with the Neon, Paddle and app variables listed in [CLAUDE.md](CLAUDE.md#environment-variables). For a throwaway database, point `.env.development.local` at a Neon `dev` branch (instructions in the same section).

Before pushing:

```bash
npx tsc --noEmit
pnpm lint
pnpm test
```

TypeScript and ESLint errors fail the Vercel build.

## Docs

| Doc | What it covers |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Architecture, schema, auth, billing, env vars, gotchas, TODO. The main reference |
| [docs/BILLING_RUNBOOK.md](docs/BILLING_RUNBOOK.md) | How payments work, go-live checklist, refunds, "paid but still Free" |
| [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) | Setting up Resend email summaries and the Slack app |
| [test/README.md](test/README.md) | Running and writing tests |
