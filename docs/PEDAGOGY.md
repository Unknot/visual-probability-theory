# Visual Probability Theory & Statistics — Pedagogy & Editorial Guide

**Subtitle:** *Interactive Intuition for Probability, Statistics, Machine Learning & Data Science*
**Inspired by:** Tristan Needham's *Visual Complex Analysis*, Daniel Kunin's *Seeing Theory*, Grant Sanderson's *3Blue1Brown*, E. T. Jaynes' *Probability Theory: The Logic of Science*, and David J. C. MacKay's [*Information Theory, Inference, and Learning Algorithms*](https://www.inference.org.uk/mackay/itila/).
**Format:** Static `Vite + TypeScript` single-page application hosting high-DPI Canvas 2D essays, KaTeX notation, and a dual **Chapters | 3D Knowledge Graph** navigation layer built from one source of truth.

---

## Pedagogical Manifesto: Four "Needham Rules"

1. **Picture Before Symbol.** Every concept opens with an interactive geometric or physical toy. The formula arrives *after* the learner can already predict what will happen when they drag a slider.
2. **One Physical Metaphor per Big Idea.** Area for probability, scissors for conditioning, a balance beam for expectation, translucent stacked stamps for convolution, a funnel and `√n×` microscope for limit laws, bankruptcy surprise for log-loss, and rainstorms of nets for confidence intervals.
3. **Minimal Calculus, Zero Lies.** We avoid dense measure-theoretic proofs while remaining mathematically honest — explicitly showing *where* approximations and theorems break (e.g., infinite variance and meanless Cauchy draws, rare-event base-rate neglect, disjoint vs. independent confusion, complete separation, Simpson's paradox, collider bias).
4. **Concise Runnable Code Twins (`R | Python`).** Every interactive stage pairs its visual with a compact, runnable **5–8 line** snippet tucked inside a collapsible drawer. Phase 1 ships verified **base R** twins and supports tabbed `R | Python` drawers as Machine Learning and Data Science essays come online.

---

## Core Design Principles

- **Editorial Warm Paper & Deep Slate:** Light mode uses warm paper (`#faf9f5`) and crisp ink (`#1c1d21`); dark mode uses calm deep slate (`#12151c`) and light ink (`#e8ebf0`). Both share a colorblind-safe editorial palette synchronized live to every Canvas 2D and WebGL 3D view via a unified `themechange` event bus.
- **High-DPI Pure Canvas 2D Toys:** Interactive simulations stay decoupled from heavy UI framework state, render sharply up to `devicePixelRatio = 2`, adapt responsively down to `360px`, and keep canvas labels at readable sizes (`11–13px+`).
- **Dual Navigation, Single Source of Truth:**
  - **Sequential View (default):** Learners follow curated linear paths (`content/paths.json`) with clear ordering and Previous/Next progression so they never lose structure.
  - **3D Knowledge Network:** An interactive WebGL constellation (`3d-force-graph`) reads the exact same `content/topics/*/meta.json` manifests, anchoring 8 top-level domains in space so learners see prerequisites, unlocks, generalizations, cross-domain bridges, and failure modes at a glance.
  - **Directed Learning Paths & Per-Path Ordinals:** Five color-coded tracks from `content/paths.json` overlay the 3D graph as smooth, animated dotted curved arcs with forward arrowheads, dynamic `#k` step badges on every node (so shared topics re-number live across tracks), and a floating Path Stepper Rail.
- **Domain-Universal Framing:** All essays are framed universally for probability, statistics, machine learning, and data science rather than tied to a single external course or week number.
- **Accessibility & Motion Respect:** Native semantic controls, `aria-pressed` states, native `<dialog>` for `Cmd+K` search, keyboard navigation, a 2D list outline fallback for the 3D graph, and full `prefers-reduced-motion` compliance.

---

## Core Probability & Inference Path (9 Chapters — Numbering Drift Resolved)

> **Note on Seed Blueprint Drift:** The original seed `MASTER_BLUEPRINT.md` listed 9 chapters in its summary table (including *LLN & the CLT Microscope* as Ch. 5), while its detailed specification section accidentally omitted Ch. 5 and shifted Chapters 6–9 down to 5–8. This guide and `content/paths.json` resolve the drift permanently by using **stable slug IDs** (no numeric prefixes in folder names) and establishing the canonical 9-chapter sequence below.

| Order | Slug | Title | Domain | Physical Metaphor | Status |
|---:|---|---|---|---|---|
| 1 | `area-and-scissors` | Probability as Area & Conditioning as Scissors | Probability Foundations | Unit square & scissors | **Live** |
| 2 | `expectation-balance-beam` | Random Variables as Mass & Expectation as a Balance Beam | Probability Foundations | Seesaw & spinning inertia | **Live** |
| 3 | `distribution-stories` | The Zoo Isn't Random: Stories Behind the Classic Distributions | Distributions & Stories | Coin flips, waiting clocks & twin bells | **Live** |
| 4 | `convolution-and-clt` | What Really Is a Convolution? (Dice to CLT) | Limit Laws & Processes | Diagonal slice, stamp machine & overlap shadow | **Live** |
| 5 | `lln-and-clt` | The Law of Large Numbers & the CLT Microscope | Limit Laws & Processes | Funnel & `√n×` microscope | **Live** |
| 6 | `periodic-table-limit-laws` | The Periodic Table of Limit Laws | Limit Laws & Processes | Funnel to universal attractors | **Live** |
| 7 | `likelihood-and-surprise` | Turning Probability Backwards: Likelihood, Surprise & Information | Information & Likelihood | Fixed data vs. sliding curve; bankruptcy penalty | **Live** |
| 8 | `interval-rainstorms-and-shuffles` | Uncertainty in Estimates: Interval Rainstorms & Permutation Shuffles | Statistical Inference | Falling nets & shuffled decks | **Live** |
| 9 | `regression-odds-and-roc` | Probability Meets Decisions: Regression, Odds & Classification | Regression, GLMs & Decisions | Sliding bell past a cliff & sweeping gate | **Live** |

---

## Typed Graph Edges

Every topic's `meta.json` links to related slugs using five semantic edge types:

- **`prereq`**: Concept `target` is needed before or directly supports this topic (must form a DAG — validated by `scripts/validate-graph.ts`).
- **`unlocks`**: This topic opens the door to `target`.
- **`generalizes` / `special_case`**: Structural hierarchy between a broader framework and a concrete instance (e.g., Exponential Families generalizes Normal/Poisson/Binomial).
- **`bridge` / `dual`**: Cross-domain equivalence or unexpected transfer (e.g., Convolution ↔ CNN feature maps; Cross-Entropy ↔ Log-Likelihood).
- **`breaks_when`**: Boundary case, assumption failure, or paradox that sharpens intuition (e.g., LLN breaks under Cauchy; Marginal correlations flip in Simpson's Paradox).

---

## Core Open References

- **David J. C. MacKay**, *Information Theory, Inference, and Learning Algorithms* (Cambridge University Press, 2003) — free PDF & solutions at <https://www.inference.org.uk/mackay/itila/>. Source of visual intuition for typical sets, arithmetic coding/Dasher, Bayesian Occam's razor, marginal-likelihood evidence, variational free energy (ELBO), high-dimensional Gaussian soap bubbles, and HMC.
- **E. T. Jaynes**, *Probability Theory: The Logic of Science* (Cambridge University Press, 2003). Source of extended-logic framing, Cox's theorem, additive decibel evidence, exchangeability, Maximum Entropy, transformation-group invariance, and confidence vs. credible interval paradoxes.
