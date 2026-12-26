# Visual Probability Theory & Statistics

An intuition-first, highly visual interactive web platform covering **Probability**, **Statistics**, **Machine Learning**, and **Data Science**.

Inspired by Tristan Needham's *Visual Complex Analysis*, Daniel Kunin's *Seeing Theory*, Grant Sanderson's *3Blue1Brown*, E. T. Jaynes' *Probability Theory: The Logic of Science*, and David J. C. MacKay's *Information Theory, Inference, and Learning Algorithms*. Built as a 100% static `Vite + TypeScript` single-page app with high-DPI Canvas 2D simulations, KaTeX notation, tabbed `R | Python` code twins, and a dual **Chapters | 3D Graph** interface.

## Key Features

- **Dual Navigation, Single Source of Truth:** Switch smoothly between the linear **Sequential Roadmap** (default) and an Obsidian-style **3D Knowledge Graph** (`3d-force-graph` + Three.js) driven by the same `content/` manifests.
- **8 Domain Constellations & 33 Mapped Topics:** `3` live interactive essays (`area-and-scissors`, `convolution-and-clt`, `lln-and-clt`) plus `30` planned bridge stubs across Probability, Distributions, Limit Laws & Processes, Information & Likelihood, Statistical Inference, Regression & GLMs, ML & Optimization, and Data Science & Causality.
- **5 Directed Learning Paths:** Highlight any track on the 3D graph as smooth, animated dotted curved lines with forward arrows, dynamic per-path step ordinals (`#4` on *Core Path* vs. `#2` on *ML Track*), and a floating **Path Stepper Rail**.
- **Light & Dark Editorial Themes:** Warm-paper Light and deep-slate Dark palettes synced live across DOM, KaTeX, Canvas 2D toys, and WebGL 3D.
- **Accessible & Motion-Respectful:** Native `<dialog>` `Cmd+K` / `Ctrl+K` search palette, 2D outline fallback, `hidden="until-found"` code-drawer tabs, keyboard navigation, and full `prefers-reduced-motion` support.

## Core References & Inspirations

- **David J. C. MacKay**, *Information Theory, Inference, and Learning Algorithms* (Cambridge University Press, 2003) — legally free open download at <https://www.inference.org.uk/mackay/itila/>. Shapes our treatment of typical sets, arithmetic coding/Dasher, Bayesian Occam's razor, the evidence framework, variational free energy (ELBO), high-dimensional Gaussian shells, and Hamiltonian Monte Carlo (HMC).
- **E. T. Jaynes**, *Probability Theory: The Logic of Science* (Cambridge University Press, 2003). Shapes our treatment of probability as extended logic, Cox's theorem, the Mind Projection Fallacy, additive decibel evidence, exchangeability, Maximum Entropy, transformation-group invariance, and confidence vs. credible interval paradoxes.
- **Tristan Needham**, *Visual Complex Analysis*, **Daniel Kunin**, *Seeing Theory*, and **Grant Sanderson**, *3Blue1Brown* — visual-first exposition and interactive geometric intuition.

## Local Development

```bash
npm install
npm run dev              # start local Vite dev server
npm run validate:graph   # verify schema, edge IDs, no prereq cycles, no orphans
npm run validate:content # verify KaTeX, #/topic/ links, DOM/quiz/drawer IDs, notation
npm run validate         # run both validate:graph and validate:content
npm run verify:code      # execute all R and Python code twins from live lessons
npm run build            # validate + tsc --noEmit + static build to dist/
npm run preview          # preview the production dist/ build locally
npm run test:smoke       # headless Chromium smoke test against dist/ (--screenshots optional)
```

## Project Structure

```text
visual-probability-stats/
├── docs/
│   ├── PEDAGOGY.md              # Four Needham Rules & canonical 9-chapter track
│   ├── NOTATION.md              # Canonical KaTeX notation & reference citations
│   ├── AUTHORING.md             # Per-chapter PR workflow & editorial checklist
│   ├── CURRICULUM_GAPS.md       # Living checklist of gaps & cross-domain bridges
│   └── DECISIONS.md             # Architecture & design decision record (ADRs)
├── content/
│   ├── categories.json          # 8 domains: colors, descriptions, 3D cluster anchors
│   ├── paths.json               # 5 color-coded sequential learning tracks
│   └── topics/                  # Stable slug IDs (NO numeric prefixes)
│       ├── area-and-scissors/   # meta.json + lesson.md + toys.ts
│       ├── convolution-and-clt/ # meta.json + lesson.md + toys.ts
│       ├── lln-and-clt/         # meta.json + lesson.md + toys.ts
│       └── <planned-slug>/      # meta.json stub only
├── src/
│   ├── styles/main.css          # Editorial design tokens, views, HUD, dialogs
│   ├── lib/                     # canvas, math, theme, markdown, types, graph-loader
│   ├── components/              # SequentialRoadmap, Graph3D, LessonReader, VizStage, CommandPalette
│   └── main.ts                  # Hash router & cached SPA shell
├── scripts/
│   ├── validate-graph.ts        # Graph schema & DAG integrity validator
│   ├── validate-content.ts      # KaTeX, internal links, DOM/quiz/drawer & notation validator
│   ├── verify-code-twins.ts     # Executes R & Python code twins in isolated temp dirs
│   └── smoke-test.ts            # Functional headless Chromium smoke test against dist/
└── .github/workflows/
    ├── ci.yml                   # PR build + headless Chromium smoke checks
    └── deploy-pages.yml         # Automated GitHub Pages build & deploy workflow
```

## Adding a Topic or Essay

1. Create `content/topics/<slug>/meta.json` (no numeric prefixes) referencing a valid `category` and connecting via at least one typed edge (`prereq`, `unlocks`, `generalizes`, `special_case`, `bridge`, `dual`, `breaks_when`).
2. To make a topic `live`, set `"status": "live"` in `meta.json` and add `lesson.md` + `toys.ts` (exporting `mountToys(root): () => void`).
3. Optionally add the slug to one or more tracks in `content/paths.json`.
4. Run `npm run validate:graph` (or `npm run build`).

## Static Deployment

This project builds to pure static files in `dist/` with `base: './'` and hash routing (`#/`).

- **GitHub Pages (pre-configured):** Push to `main` or `master`, then in your repo go to **Settings → Pages → Build and deployment → Source: GitHub Actions**. The workflow in `.github/workflows/deploy-pages.yml` builds and publishes `./dist`.
- **Cloudflare Pages / Vercel (optional upgrade for PR previews & custom domains):** Connect the repository, set build command to `npm run build`, and output directory to `dist`.
