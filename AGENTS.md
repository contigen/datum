# AGENTS.md — Datum: Spatial Building-Code & ADA Compliance Workstation

## Architecture
- **Framework:** Next.js 16 (App Router, Turbopack, `reactCompiler: true`, `output: "standalone"`), React 19.2, TypeScript strict mode, ESLint Flat Config (`eslint.config.mjs`).
- **UI:** Tailwind CSS v4 + shadcn/ui components + `lucide-react` + Host Grotesk (`--font-sans`) & Geist Mono (`--font-mono`).
- **Geometry Engine (`src/lib/geometry/`):** Pure deterministic TypeScript computing Polylabel 60" ADA turning circles, door clear widths & 90° swing-arc collisions, corridor pinch points, and 6" grid A* egress paths synchronously in < 10ms.
- **AI Layer (`src/app/api/` & `src/lib/ai/`):** Vercel AI SDK (`generateText` + `Output.object()`, `streamText` + `tool()` + `toUIMessageStreamResponse()`) with deterministic Demo Mode fallbacks when API keys are unset.
- **State (`src/store/useDatumStore.ts`):** Zustand + `zundo` temporal middleware for full undo/redo of wall drags, door edits, and AI patches.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
