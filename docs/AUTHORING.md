# Chapter Authoring & Review Workflow

This guide captures our per-chapter workflow, Definition of Done, and editorial checklist for growing **Visual Probability Theory & Statistics** from 3 live essays to all 33+ mapped topics without drift.

---

## Branch & PR Cadence

- **One PR per new chapter:** Each essay (`meta.json` status change `planned` → `live`, `lesson.md`, `toys.ts`, plus any minimal edge updates on adjacent topics) ships in its own focused PR.
- **Separate sweep PRs for cross-cutting changes:** Global notation updates, shared `VizStage` chrome changes, new book references, or tooling updates land in dedicated PRs rather than piggybacking on a new chapter.

---

## Multi-Path Cross-Linking Rules

Because a single topic can sit at different step numbers across the 5 tracks in `content/paths.json` (for example, `convolution-and-clt` is `#4` on *Core Path* and `#2` on *ML Track*):

- **Never hardcode chapter numbers in prose cross-links** (avoid "as we saw in Chapter 4"). Link by topic title and slug: `[What Really Is a Convolution?](#/topic/convolution-and-clt)` or `<a href="#/topic/convolution-and-clt">Convolution &amp; the CLT</a>`.
- **Distinguish prerequisites from foreshadowing:** Linking forward to a `planned` stub (e.g., `<a href="#/topic/simpsons-paradox">`) is encouraged as explicit foreshadowing — never assume the reader has already read a `planned` topic or a later step on the current path.
- **Use `?path=<path-id>` sparingly:** Inline links work with bare `#/topic/<slug>`; if you include `?path=...`, `scripts/validate-content.ts` verifies the path ID exists.

---

## 4-Artifact Definition of Done

1. **`content/topics/<slug>/meta.json`**
   - `"status": "live"` (no numeric prefix in folder name or `id`).
   - `edges` checked against neighboring topics (`prereq`, `unlocks`, `generalizes`, `special_case`, `bridge`, `dual`, `breaks_when`).
   - `keyFormula` verified in KaTeX display mode following [NOTATION.md](./NOTATION.md).
   - `summary`, `metaphor`, and `signatureVisual` use valid inline `$...$` math where mathematical expressions appear.
2. **`content/topics/<slug>/lesson.md`**
   - Follows the **Four Needham Rules** from [PEDAGOGY.md](./PEDAGOGY.md).
   - Every `.code-drawer` has accessible `role="tablist"` / `role="tab"` / `role="tabpanel"` markup (`hidden="until-found"` on inactive panels) with **both `R` and `Python` tabs populated** — zero `.code-panel-placeholder` blocks.
   - Code twins are concise (5–8 lines), deterministic (`set.seed` / `np.random.default_rng`), and dependency-minimal (base R; Python stdlib + `numpy` + optional `matplotlib.pyplot`).
   - Every `.quiz-card` has a matching `data-answer` and `data-choice`.
   - All inline `#/topic/<slug>` links point to valid slugs.
3. **`content/topics/<slug>/toys.ts`**
   - Pure Canvas 2D simulation modules exporting `mountToys(root): () => void` with deterministic cleanup (`cancelAnimationFrame`, timers, `ResizeObserver`, `themechange`).
   - Live theme sync via `themechange` and full `prefers-reduced-motion` support.
   - Responsive down to `360px` width with readable `11–13px+` Canvas labels.
   - Calls `wireCodeDrawers(root)` and `wireQuizCards(root, QUIZ_EXPLANATIONS)` when drawers/quizzes are present.
   - Dynamic equation bridges use `renderInlineMath` adhering to [NOTATION.md](./NOTATION.md).
4. **Verification & QA**
   - Run all automated checks listed below before opening the PR.
   - Capture screenshots with `npm run test:smoke -- --screenshots` and visually inspect desktop (`1280×800`) Light & Dark plus mobile (`360×740`).

---

## Editorial PR Checklist (Intentionally Manual)

Automated scripts catch syntax, links, DOM contracts, runnable code, and runtime errors. These judgment calls stay human-reviewed on every chapter PR:

- [ ] **Picture Before Symbol:** Every interactive stage lets the learner predict behavior visually *before* revealing the formula.
- [ ] **One Physical Metaphor per Big Idea:** Metaphor matches `meta.json` and stays coherent across sections.
- [ ] **Minimal Calculus, Zero Lies:** Explicitly shows where approximations break (boundary cases, caveats, or cross-correlation vs. convolution distinctions).
- [ ] **Prerequisite Leakage:** Read the topic along *every* path in `content/paths.json` that contains it — no earlier-unintroduced concept is assumed silently without a brief plain-English reminder or foreshadowing link.
- [ ] **Framing & Citations:** References to Needham, Kunin, 3B1B, Jaynes, or MacKay add genuine conceptual clarity (never forced name-dropping) and match canonical spellings/URLs in [NOTATION.md](./NOTATION.md).
- [ ] **Editorial Recension Rules:**
  - Max **1 `.aha-box` per section**, tied directly to the interactive stage above.
  - Define every symbol in plain English before or at first use (no bare `e` for evidence).
  - Use path-agnostic `<span class="sec-num">01</span>`&ndash;`04` (never hardcoded chapter prefixes like `1.1`).
  - Apply the **Deletion Test** on citation paragraphs: if an idea belongs to a different metaphor or already has a dedicated visual elsewhere, use a 1-sentence link instead of a mini-lecture.
- [ ] **Code-Twin Parity:** The `R` and `Python` snippets compute the same concept/distribution/numbers and agree on conventions (e.g., R `convolve(p1, rev(p2))` vs. `np.convolve(p1, p2)`).
- [ ] **Visual Craft:** Checked Light & Dark screenshots (canvas contrast, overlapping labels, readability at `360px`, working sliders/presets/quizzes).

---

## Pre-PR Verification Commands

```bash
npm run build                         # validate:graph + validate:content + tsc --noEmit + vite build
npm run verify:code                   # execute every R and Python code twin in isolated temp dirs
npm run test:smoke                    # headless Chromium smoke test across #/, #/graph, and live essays
npm run test:smoke -- --screenshots   # optional: write desktop Light/Dark PNGs to .smoke-screenshots/
```

Note: `npm run validate` runs both `validate:graph` and `validate:content` without compiling Vite. PR checks in `.github/workflows/ci.yml` run `npm run build` and `npm run test:smoke`.
