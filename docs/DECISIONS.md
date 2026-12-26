# Architecture & Design Decision Record

This living log captures the principles and technical decisions shaping **Visual Probability Theory & Statistics**. It sits alongside [PEDAGOGY.md](./PEDAGOGY.md) (how we teach) and [CURRICULUM_GAPS.md](./CURRICULUM_GAPS.md) (what we are building next).

---

## ADR-001 — Pedagogy & Editorial Craft
- **Decision:** Preserve the **Four Needham Rules** (Picture Before Symbol; One Physical Metaphor per Big Idea; Minimal Calculus, Zero Lies; Concise Runnable Code Twins), warm-paper Light (`#faf9f5`) / deep-slate Dark (`#12151c`) design tokens, and the colorblind-safe editorial palette.
- **Framing:** Decouple all essays from any single external course or week numbering so the platform stands universally across Probability, Statistics, Machine Learning, and Data Science.
- **Accessibility & Motion:** Native semantic controls, `aria-pressed` / `aria-selected`, keyboard navigation, readable `11–13px+` Canvas 2D typography, native `<dialog>` overlays, and full `prefers-reduced-motion` compliance (pausing animations and dot marching automatically).

## ADR-002 — 100% Static-First Architecture (`Vite + TypeScript` + Hash Routing)
- **Decision:** Build as a pure static single-page app using `Vite + TypeScript` with `base: './'` and hash routing (`#/`, `#/topic/<slug>`, `#/graph?cat=...&path=...&node=...`).
- **Why:**
  - Builds to ~**3.4 MB** of static assets (including KaTeX fonts, Three.js, and code-split lessons) with zero backend, zero database, and zero server-side rendering.
  - Relative base + hash routing work identically on **GitHub Pages subpaths** (`/repo-name/`), **Cloudflare Pages**, **Vercel**, or a future custom root domain without rewrite rules or 404 hacks.

## ADR-003 — Pure Canvas 2D Toys & Tabbed `R | Python` Code Drawers
- **Decision:** Keep interactive simulations as lean, pure Canvas 2D TypeScript modules (`content/topics/<slug>/toys.ts`) that return a deterministic cleanup callback (`cancelAnimationFrame`, clear timers, disconnect `ResizeObserver`, unsubscribe `themechange`).
- **Why:** Avoids heavy framework state churn during 60 fps simulations and prevents memory/timer leaks during SPA navigation.
- **Code Twins:** Upgrade collapsible R drawers to accessible ARIA `tablist` / `tabpanel` drawers (`R | Python`) using `hidden="until-found"` so find-in-page still reveals hidden code panels and Python (`numpy`/`scipy`) twins can drop in incrementally.

## ADR-004 — Single Source of Truth (`content/`) & Build-Time Validation
- **Decision:** Store curriculum structure exclusively in `content/`:
  - `categories.json`: 8 top-level domains, Light/Dark colors, and 3D cluster anchors.
  - `paths.json`: Curated sequential learning tracks with colors and ordered topic slugs.
  - `topics/<slug>/meta.json`: Stable slug IDs (**no numeric prefixes**), physical metaphor, summary, signature visual, optional KaTeX `keyFormula`, tags, `live` | `planned` status, `hub` flag, and typed edges (`prereq`, `unlocks`, `generalizes`, `special_case`, `bridge`, `dual`, `breaks_when`).
- **Enforcement:** `scripts/validate-graph.ts` runs automatically inside `npm run build` and fails on schema violations, mismatched folder/ID slugs, unknown edge targets, self-loops, prerequisite DAG cycles, orphan nodes, duplicate slugs within a learning path, or missing `lesson.md`/`toys.ts` on `live` topics.
- **Drift Resolution:** The seed `MASTER_BLUEPRINT.md` numbering drift (Ch. 5–9 mismatch between summary table and detail specs) is resolved permanently via slug IDs and the canonical 9-step `core-probability-inference` track.

## ADR-005 — Dual Navigation & Cached 3D Knowledge Graph
- **Decision:** Present the **Sequential Roadmap** as the default landing view (`Chapters | 3D Graph` toggle in the top nav) so learners never lose linear progression, while keeping the **3D Knowledge Network** mounted and cached via `content-visibility: hidden` (+ `@supports` fallback to `display: none` and `inert`).
- **3D Engine & Deduplication:** Uses `3d-force-graph` with a single deduplicated `three@0.188.0` instance (`resolve.dedupe: ['three']` in `vite.config.ts`). Early testing caught `three@0.175` vs. nested `three@0.188` causing `intersectsFrustum` crashes and bundle bloat; aligning versions fixed both and trimmed the vendor chunk.
- **Anti-Hairball & Semantics:** A gentle custom `d3Force('cluster', ...)` pulls nodes toward their 8 domain anchors. Solid glowing spheres indicate `live` essays; hollow wireframe icosahedrons indicate `planned` stubs. Semantic zoom (LOD) fades distant minor labels and clamps cluster banner scale near the camera.
- **Fallbacks & Search:** A native `<dialog closedby="any">` `Cmd+K` / `Ctrl+K` Command Palette searches across titles, metaphors, tags, and summaries, with `overscroll-behavior: contain` and a JS light-dismiss fallback for browsers without `closedby`. A **2D Outline** drawer provides full keyboard/list navigation and activates automatically if WebGL is unavailable.

## ADR-006 — Directed Learning Paths with Smooth Dotted 3D Trails & Per-Path Ordinals
- **Decision:** Render each learning path from `content/paths.json` as dedicated zero-force-strength directed edges (`isPathEdge: true`, `linkCurvature: 0.16`) so turning on a path never distorts cluster positions.
- **Visual Design:**
  - Active path arcs use a custom `THREE.ShaderMaterial` mapping world-space arc length (`uLength`) to evenly spaced, anti-aliased marching dots over a subtle continuous guide line, paired with midpoint forward arrowheads (`linkDirectionalArrowRelPos: 0.56`, size `10`). Under `prefers-reduced-motion`, the dots stay crisp and stationary.
  - Because a single topic can appear in different positions across tracks (e.g., `convolution-and-clt` is **#4/9** on *Core Path* and **#2/9** on *ML Track*), step ordinals are computed dynamically per active path and displayed simultaneously on **3D node label pills**, the **floating Path Stepper Rail**, the **Preview Card**, the **2D Outline**, and the **Lesson Reader** hero.
  - Active path state stays synced with the URL hash (`#/graph?path=...&node=...`).

## ADR-007 — Static Hosting Choice (GitHub Pages vs. Cloudflare Pages vs. Vercel)
- **GitHub Pages works cleanly right now:** At ~3.4 MB total (`~580 kB` gzipped for initial app + graph + KaTeX vendor chunks, lazy-loaded per lesson), pure static files, `base: './'`, and hash routing, GitHub Pages handles this site easily with the included `.github/workflows/deploy-pages.yml` workflow. Limits to know: **100 GB/month soft bandwidth**, **1 GB repo/site cap**, **10 builds/hour**, and no per-PR preview deploys natively.
- **Cloudflare Pages** is the best upgrade target if traffic grows or PR previews become helpful: free tier offers **unlimited bandwidth**, faster global edge delivery, automatic branch/PR preview URLs, and painless custom domain DNS/HTTPS.
- **Vercel** is also a clean zero-config alternative (great DX and PR previews) with a 100 GB/month Hobby bandwidth cap.
- **Recommendation:** Start on **GitHub Pages** for zero-extra-account simplicity (already wired in CI), and move or mirror to **Cloudflare Pages** whenever you add a custom domain or want PR previews and unlimited bandwidth.

## ADR-008 — Per-Chapter Workflow, Canonical Notation & Balanced Continuity Harness
- **Decision:** Standardize ongoing authoring around:
  1. **Per-chapter PRs** for new interactive essays, plus separate sweep PRs for cross-cutting changes ([AUTHORING.md](./AUTHORING.md)).
  2. **Canonical notation contract** in [NOTATION.md](./NOTATION.md) using blackboard-bold `\mathbb{P}` / `\mathbb{E}` / `\mathbb{R}`, upright Roman operators (`\mathrm{Var}`, `\mathrm{Cov}`, `\mathrm{SD}`, `\mathrm{SE}`), `\mid`, natural `\log` with explicit `\log_2`/`\log_{10}` for bits/dB, and explicit convolution vs. CNN cross-correlation honesty.
  3. **Balanced 3-layer continuity harness** (automate objective invariants; keep pedagogy/framing as a short PR checklist):
     - **Build-time (`scripts/validate-content.ts`, wired into `npm run build`):** strict KaTeX parsing (`throwOnError: true`, `strict: 'warn'`) sharing extraction logic from `src/lib/markdown.ts`, `#/topic/...` link & `?path=` checks, `lesson.md` ↔ `toys.ts` DOM/quiz/drawer ID contracts, zero `.code-panel-placeholder` blocks on live chapters, unambiguous notation lints, and a non-blocking multi-path prerequisite report.
     - **Executable code twins (`scripts/verify-code-twins.ts` / `npm run verify:code`):** runs every R and Python snippet from live `lesson.md` drawers in isolated temp dirs (`pdf(NULL)` for R, `MPLBACKEND=Agg` for Python).
     - **Functional browser smoke test (`scripts/smoke-test.ts` / `npm run test:smoke`):** headless Chromium (`playwright-core`) against `./dist` verifying `#/`, `#/graph`, and all live essays in desktop Light/Dark (`1280×800`) and mobile (`360×740`) for zero `pageerror`, zero `console.error`, zero `.katex-error`, non-zero canvases, and no horizontal overflow — intentionally omitting flaky pixel-diff baselines.
- **Why:** Catches silent KaTeX errors, broken links/IDs, stale placeholders, broken code snippets, and runtime/layout regressions immediately while avoiding brittle regex checks on prose or flaky canvas screenshot diffs.
