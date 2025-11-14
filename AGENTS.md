# Repository Guidelines

## Project Structure & Module Organization
- Next.js 14 (App Router) with TypeScript. Key dirs: `app/` (routes, layouts, API routes under `app/api/*`), `components/` (UI + pages), `lib/` (helpers, sockets, parsers), `hooks/`, `public/` (static assets), `styles.css`/`app/styles.scss`, and config files (`next.config.mjs`, `tailwind.config.ts`, `tsconfig.json`). CI lives in `.github/workflows/`. Hosting samples in `hosting-examples/`.
- Source files are mostly `.tsx` (React) and `.ts` (models/services). File names use kebab-case; React components are PascalCase.

## Build, Test, and Development Commands
- `npm run dev` – start dev server at http://localhost:9188. Tip: `./start-dev.sh` ensures Node 20.18 via nvm; background mode: `./start-dev-background.sh`, stop with `./stop-dev.sh`, check with `./status-dev.sh`.
- `npm run build` – Next.js production build. Run before PRs to catch type/compile issues.
- `npm start` – serve the production build.
- `npm run lint` – ESLint (Next.js config).
- Docker: `docker build -t viewcomfy .` then `docker run -p 9188:9188 viewcomfy`.

## Coding Style & Naming Conventions
- TypeScript: `strict: true`; prefer explicit types for public APIs. Import via `@/*` path alias.
- Linting: extends `next/core-web-vitals` and `next/typescript` (`.eslintrc.json`). Fix lint before committing.
- React: functional components, hooks first. Add `"use client"` only where needed. Tailwind for styling; co-locate small styles in components.
- Files: kebab-case (e.g., `view-comfy-form.tsx`); components/classes/interfaces in PascalCase (e.g., `IViewComfyApp`).

## Testing Guidelines
- No formal test suite yet. At minimum: run `npm run lint` and `npm run build` locally.
- If adding tests, prefer: component tests with React Testing Library and e2e with Playwright. Name as `*.test.tsx` and co-locate or place under `tests/`.

## Commit & Pull Request Guidelines
- Use Conventional Commits: `feat:`, `fix:`, `chore:`, `refactor:`, etc. Keep messages imperative and scoped.
- For PRs: include a clear description, linked issues (e.g., `Fixes #123`), and screenshots/GIFs for UI changes. Note any env var or migration steps.
- Pre-submit checklist: `npm run lint`, `npm run build`, and verify core flows (Editor, Playground).

## Security & Configuration Tips
- Use `.env` for config; never commit secrets. Client-visible vars must be prefixed `NEXT_PUBLIC_` (e.g., `NEXT_PUBLIC_VIEW_MODE`, `NEXT_PUBLIC_USER_MANAGEMENT`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`); server-only examples: `CLERK_SECRET_KEY`, `VIEWCOMFY_CLIENT_ID`, `VIEWCOMFY_CLIENT_SECRET`.
- WebSocket endpoint comes from `NEXT_PUBLIC_CLOUD_WS_URL`; ensure it’s set for features relying on sockets.
