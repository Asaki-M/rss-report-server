# Repository Guidelines

## Project Structure & Module Organization

- `src/index.ts`: Express app entrypoint (also the Vercel serverless handler via `vercel.json`).
- `src/routes/`: HTTP routing (`src/routes/index.ts`).
- `src/middlewares/`: Express middleware (errors/404).
- `src/config/`: runtime configuration loaded from environment (`dotenv`).
- `src/controller/`, `src/services/`, `src/utils/`: layer placeholders and shared helpers.
- Build output goes to `dist/` (generated; do not edit/commit).

## Build, Test, and Development Commands

This repo uses `pnpm` and TypeScript.

- `pnpm install`: install dependencies.
- `pnpm dev`: compile TypeScript and run `dist/index.js` locally.
- `pnpm build`: compile TypeScript into `dist/`.
- `pnpm start`: run the built server from `dist/`.
- `pnpm lint` / `pnpm lint:fix`: run ESLint (and auto-fix where possible).

## Coding Style & Naming Conventions

- TypeScript is `strict` (see `tsconfig.json`); keep types explicit at module boundaries.
- Indentation: 2 spaces (enforced via `@antfu/eslint-config`).
- ESM + `NodeNext`: when importing local TS modules, use `.js` extensions in source (e.g. `import routes from './routes/index.js'`) so the emitted JS runs in Node.
- Prefer small, focused modules and keep routing thin (business logic in `services/`).

## Testing Guidelines

No test runner is configured yet. If you introduce tests, add a `tests/` folder (mirroring `src/`) and wire a `pnpm test` script; keep coverage artifacts out of git (already ignored via `.gitignore`).

## Commit & Pull Request Guidelines

- Current history contains a single commit message: `Initial commit` (simple, imperative).
- Recommended going forward: short imperative subject (optionally Conventional Commits like `feat: ...`, `fix: ...`).
- PRs should include: what/why, how to run locally, and any API behavior changes (request/response examples). Run `pnpm lint` and `pnpm build` before requesting review.

## Configuration & Deployment Notes

- Supported env vars: `PORT` (default `3008`). `VERCEL=1` disables local `listen()` so the app works as a serverless handler.
- Keep secrets out of git; use `.env` locally and update `.env.example` when adding new required variables.
