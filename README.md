# Visual Probability Theory & Statistics

An intuition-first, highly visual interactive web platform covering **Probability**, **Statistics**, **Machine Learning**, and **Data Science**.

Inspired by Tristan Needham's *Visual Complex Analysis*, Daniel Kunin's *Seeing Theory*, Grant Sanderson's *3Blue1Brown*, E. T. Jaynes' *Probability Theory: The Logic of Science*, and David J. C. MacKay's *Information Theory, Inference, and Learning Algorithms*. Built as a 100% static `Vite + TypeScript` single-page app with high-DPI Canvas 2D simulations, KaTeX notation, tabbed `R | Python` code twins, and a dual **Chapters | 3D Graph** interface.

## Key Features

- **Dual Navigation, Single Source of Truth:** Switch smoothly between the linear **Sequential Roadmap** (default) and an Obsidian-style **3D Knowledge Graph** (`3d-force-graph` + Three.js) driven by the same `content/` manifests.
- **8 Domain Constellations & 45/45 Live Interactive Essays:** All **45** mapped topics are live — **135** high-DPI Canvas 2D interactive stages, **197** typed knowledge-graph edges, **270** verified `R | Python` code twins across **135** accessible drawers, and **4,586** KaTeX expressions spanning Probability, Distributions, Limit Laws & Processes, Information & Likelihood, Statistical Inference, Regression & GLMs, ML & Optimization, and Data Science & Causality.
- **5 Complete Learning Tracks:** Core Probability & Inference (**9/9**), From Probability to Machine Learning (**14/14**), Causal Reasoning & Honest Data Science (**8/8**), Bayesian Thinking & Stochastic Worlds (**15/15**), and Applied Regression & Regularization (**8/8**) — overlaid on the 3D graph as smooth, animated dotted curved arcs with forward arrowheads, dynamic per-path step ordinals (`#4` on *Core Path* vs. `#2` on *ML Track*), and a floating **Path Stepper Rail**.
- **Interactive KaTeX Hover-Highlight Cross-Links (318 Curated Concepts):** Hovering, tab-focusing, or tapping dotted-underlined symbols links display equations ↔ live `.eq-bridge` readouts ↔ legend swatches and sliders ↔ bespoke Canvas 2D region spotlights, paired with concise editorial tooltips (`Esc` or click-outside dismiss, viewport-clamped down to `360px`).
- **Light & Dark Editorial Themes:** Warm-paper Light and deep-slate Dark palettes synced live across DOM, KaTeX, Canvas 2D toys, and WebGL 3D.
- **Accessible & Motion-Respectful:** Native `<dialog>` `Cmd+K` / `Ctrl+K` search palette, 2D outline fallback, `hidden="until-found"` code-drawer tabs, keyboard navigation, and full `prefers-reduced-motion` support.

## 5 Learning Tracks (45/45 Live)

| Track | Essays | Highlights |
| :--- | :---: | :--- |
| **Core Probability & Inference** | **9 / 9** | Unit square & Bayes scissors, balance beam, distribution stories, convolutions, LLN & CLT microscope, stable limit laws, likelihood/surprise, CI rainstorms & permutation shuffles, logistic regression & ROC |
| **From Probability to Machine Learning** | **14 / 14** | Entropy & KL divergence, Huffman vs. arithmetic coding & Dasher/Kraft, Hamming `(7,4)` & BSC channel capacity, sphere packing, Jaynes concentration & rate–distortion, softmax & cross-entropy springs, bias–variance tradeoff, gradient descent & SGD, CNN spatial stencils, Gaussian Processes & Occam kernels, Hopfield networks & Boltzmann machines |
| **Causal Reasoning & Honest Data Science** | **8 / 8** | Joint/marginal contour landscapes, Simpson's paradox & Baker–Kramer vector slopes, causal DAG traffic valves & `do(X)` graph surgery, Berkson/Wald selection bias & MCAR/MAR/MNAR, A/B power & optional stopping, Bonferroni vs. BH/BY FDR |
| **Bayesian Thinking & Stochastic Worlds** | **15 / 15** | Probability as extended logic (Cox, decibels & exchangeability), continuous conjugate Bayes updating, nuisance marginalization & Student-`t`, bent-coin Occam factors & Laplace's method, Bayesian decision theory (`L2`/`L1`/`0–1`/asymmetric loss cradles & James–Stein risk), Brownian motion & Arcsine law, rejection/importance/slice sampling & ESS collapse, Markov spectral gaps & HMC, EM & ELBO, factor graphs & loopy belief propagation, Gaussian Processes, Hopfield & Boltzmann Gibbs sampling |
| **Applied Regression & Regularization** | **8 / 8** | Signed-rectangle covariance & `r = 0` MI circle trap, multivariate normal precision ellipses & high-D Gaussian shells, orthogonal regression projection, robust outlier inference (Student-`t`, mixture split & Huber IRLS), Ridge vs. Lasso geometry & ARD, nonparametric bootstrap & failure modes |

## Core References & Inspirations

- **David J. C. MacKay**, *Information Theory, Inference, and Learning Algorithms* (Cambridge University Press, 2003) — legally free open download at <https://www.inference.org.uk/mackay/itila/>. Shapes our interactive visuals for typical sets, Hamming `(7,4)` parity-circle error correction, Binary Symmetric Channel capacity, Mutual Information vs. Pearson `r`, factor graphs & sum–product / loopy belief propagation, Bayesian Occam's razor & evidence, variational free energy (ELBO), high-dimensional Gaussian shells, and Hamiltonian Monte Carlo (HMC).
- **E. T. Jaynes**, *Probability Theory: The Logic of Science* (Cambridge University Press, 2003). Shapes our interactive visuals for probability as extended logic, Cox's theorem, additive decibel evidence, Maximum Entropy ↔ Exponential Family duality, Bertrand's Paradox resolved by transformation invariance, Jeffreys' invariant prior (`Beta(1/2, 1/2)` & `1/σ`), Bayesian decision theory (Ch. 13–14), confidence vs. credible interval paradoxes, and optional-stopping `p`-values vs. invariant Bayes factors.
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
│   └── topics/                  # 45 live essays — stable slug IDs (NO numeric prefixes)
│       ├── area-and-scissors/   # meta.json + lesson.md + toys.ts
│       ├── ...                  # (45 complete interactive essays, 3 stages each)
│       └── transformations-and-jacobians/ # meta.json + lesson.md + toys.ts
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
2. To make a topic `live`, set `"status": "live"` in `meta.json` and add `lesson.md` + `toys.ts` (exporting `mountToys(root): () => void` and wiring `wireCodeDrawers`, `wireQuizCards`, and `wireMathHighlights` for `\hl{id}{color}{...}` cross-links).
3. Optionally add the slug to one or more tracks in `content/paths.json`.
4. Run `npm run build`, `npm run verify:code`, and `npm run test:smoke` (see [docs/AUTHORING.md](./docs/AUTHORING.md) for the full editorial checklist).

## Static Deployment

This project builds to pure static files in `dist/` with `base: './'` and hash routing (`#/`).

- **GitHub Pages (pre-configured):** Push to `main` or `master`, then in your repo go to **Settings → Pages → Build and deployment → Source: GitHub Actions**. The workflow in `.github/workflows/deploy-pages.yml` builds and publishes `./dist`.
- **Cloudflare Pages / Vercel (optional upgrade for PR previews & custom domains):** Connect the repository, set build command to `npm run build`, and output directory to `dist`.
