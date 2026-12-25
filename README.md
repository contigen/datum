# Datum

Datum is a browser-based 2D CAD workstation for checking architectural floor plans against building and accessibility codes. It runs a deterministic geometry engine in the browser for measurements and uses language models to compile written ordinances, suggest lower-cost fixes, vectorise uploaded floor-plan images, and apply multi-step patches from chat.

![Datum CAD Workstation](screenshots/studio.png)

## What it checks

All plan geometry is stored in inches (`1 unit = 1 inch`) and evaluated synchronously on the client as you drag walls or edit doors.

- **ADA turning space (`ADA 2010 §304.3.1`):** finds the largest inscribed circle inside each bathroom polygon using quadtree cell subdivision (`0.25"` precision) and flags clearances under `60"`.
- **Door clear width (`ADA 2010 §404.2.3`):** deducts `2"` from nominal hinged door widths (`1"` for pocket and sliding doors, `4"` for double doors) and flags openings under `32"`.
- **Door swing clearance (`ADA 2010 §404.2.4`):** samples 9 points along each hinged door's 90° arc and checks both arc chords and leaf rays against all other walls for collisions.
- **Corridor width (`IRC 2024 R311.6`, `IBC 2024 §1020.2`):** casts perpendicular slices along corridor rooms to locate the narrowest pinch point against residential (`36"`) or commercial (`44"`) minimums.
- **Egress (`IRC 2024 R310.1`, `IBC 2024 §1017.2`):** checks bedrooms for operable egress windows and runs 8-directional A\* across a `6"` occupancy grid (with door openings carved out) to measure travel distance from habitable rooms to the nearest exit door.
- **Habitable room area (`IRC 2024 R304.1`):** calculates net floor area with the Shoelace formula and flags rooms under `70 sq ft`.

## Features

- **Landing page (`/`) and studio (`/studio`):** `/` provides an interactive preview of the Residential ADU plan and links directly into `/studio?preset=<id>` for each sample sheet (`residential-adu`, `corner-cafe`, `office-remodel`).
- **Direct CAD editing:** drag unlocked interior partitions on `1"` or `6"` snaps while connected room polygons and perpendicular walls stay joined. Click any door to resize it, switch between hinged, pocket, and sliding types, or flip its swing direction.
- **Drafting sheets and layers:** switch between pure monochrome Paper mode (`#FFFFFF` background, solid `#000000` walls, subtle grey wet zones) and Dark mode. Toggle visibility for fixtures, dimensions, ADA circles, egress paths, door swings, and the drafting grid.
- **Measure tool and history:** press `M` to drag wall-to-wall measurements in feet and inches. Wall drags, door edits, and AI patches commit as single undoable transactions via `zustand` and `zundo` (`Cmd+Z` / `Cmd+Shift+Z`).
- **Ordinance compiler (`/api/compile-code`):** paste municipal zoning or building code text to compile it into typed `CodeRule` objects and audit the active plan immediately.
- **Remediation suggestions (`/api/remediate`):** generates ranked architectural fixes with cost ranges and deterministic `PlanPatch` payloads that apply in one click.
- **Architect Copilot (`/api/copilot`):** streams responses with tool calls (`get_audit_summary`, `propose_plan_patches`, `compile_and_add_rule`) and keeps conversation state across inspector tabs.
- **Floor-plan importer (`/api/parse-image`):** upload a PNG, JPG, or WebP floor plan, draw one reference line across a known dimension, enter the real length in inches, and vectorise it into editable walls, doors, and rooms.
- **Audit report export:** preview a print-ready compliance report with an annotated blueprint SVG, findings table, and room schedule, then print or save as PDF, download the SVG, or export the full audit as JSON.

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open `http://localhost:3000` for the landing page or `http://localhost:3000/studio` for the CAD workstation.

### Environment variables

Create `.env.local` in the project root to connect a live model provider. Datum checks providers in the following order and falls back to deterministic local responses if no key is configured:

```env
# Primary: Meta Muse (OpenAI-compatible endpoint)
META_API_KEY=your_meta_api_key
META_BASE_URL=https://api.meta.ai/v1
DATUM_META_MODEL=muse-spark-1.3

# Optional fallbacks
GOOGLE_GENERATIVE_AI_API_KEY=
OPENAI_API_KEY=
```

## Scripts

```bash
npm run dev        # Start Next.js 16 dev server (Turbopack)
npm run build      # Create production build
npm run start      # Serve the production build locally
npm run typecheck  # Run TypeScript compiler checks (tsc --noEmit)
npm run lint       # Run ESLint via Flat Config (eslint .)
```

## Keyboard shortcuts

| Shortcut                       | Action                                  |
| ------------------------------ | --------------------------------------- |
| `V`                            | Select and drag interior walls          |
| `M`                            | Measure distance                        |
| `F`                            | Fit floor plan to viewport              |
| `Cmd+Z` / `Ctrl+Z`             | Undo                                    |
| `Cmd+Shift+Z` / `Ctrl+Shift+Z` | Redo                                    |
| `Esc`                          | Cancel measurement and return to Select |

## Project layout

```text
src/
├── app/
│   ├── page.tsx                  # Landing page
│   ├── studio/page.tsx           # CAD workstation route
│   └── api/
│       ├── compile-code/         # Municipal ordinance compiler
│       ├── remediate/            # Ranked remediation generator
│       ├── parse-image/          # Scale-calibrated image importer
│       └── copilot/              # Streaming tool-calling copilot
├── components/                   # CAD canvas, overlays, inspector, modals, shadcn/ui
├── lib/
│   ├── types.ts                  # Shared Zod schemas and TypeScript types
│   ├── geometry/                 # Polylabel, doors, corridors, A* egress, patch applier
│   ├── presets/                  # Residential ADU, Corner Cafe, Office Suite
│   ├── rules/                    # IBC 2024, IRC 2024, and ADA 2010 baseline rules
│   └── ai/                       # Model resolver and strict JSON schemas
├── store/useDatumStore.ts        # Zustand store with zundo undo/redo middleware
└── proxy.ts                      # Next.js 16 request proxy
```

## Stack

- **Framework:** Next.js 16 (App Router, Turbopack, `reactCompiler: true`), React 19.2, TypeScript (strict mode)
- **AI:** Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/openai-compatible`, `@ai-sdk/google`, `@ai-sdk/openai`)
- **State and validation:** Zustand, zundo (temporal undo/redo), Zod
- **UI and styling:** Tailwind CSS v4, shadcn/ui (Radix UI primitives), `lucide-react`
- **Linting:** ESLint 9 Flat Config (`eslint-config-next`)

## Licence

Released under the [MIT License](LICENSE).
