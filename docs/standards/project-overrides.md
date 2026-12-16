# Recipe Chat overrides

- **Tests** — Put tests beside the production file. Never use `__tests__/` directories. Jest defaults to jsdom, so start each backend or Node test file with `/** @jest-environment node */`.
- **UI** — Phones are the primary form factor. Build for small touch screens first and verify the phone viewport before larger layouts.
- **Prisma** — Use Bun. Create migrations with `bunx prisma migrate dev --name <name>`. All schema changes must go through migration history. Never run `prisma db push`, including through the `push` package script. Shopfloor blocks direct use during automated runs.
