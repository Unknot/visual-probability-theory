# Canonical Notation & References

This guide defines the single notation and citation contract shared across `content/topics/*/meta.json`, `lesson.md` essays, `toys.ts` dynamic equation bridges, and quizzes. Objective syntax violations are enforced by `scripts/validate-content.ts`; contextual choices are reviewed during PRs using [AUTHORING.md](./AUTHORING.md).

---

## Mathematical Notation Contract

| Concept | Canonical Form | Avoid | Notes |
|---|---|---|---|
| Event probability | `\mathbb{P}(A)`, `\mathbb{P}(B \mid A)`, `\widehat{\mathbb{P}}(D \mid +)` | `P(A)` in KaTeX math | Pairs cleanly with `\mathbb{E}` and avoids colliding with Markov transition matrix `P` (`\pi = \pi P`). |
| Expectation & number sets | `\mathbb{E}[X]`, `\mathbb{R}`, `\mathbb{Z}`, `\mathbb{N}` | Bare `E[X]` in KaTeX | Standard across modern probability, statistics, and ML. |
| PMF / PDF / Bayesian density | `p(x)`, `p(\theta \mid x)`; `f_X(x)` / `F_X(x)` | Mixing `P(x)` for densities | Lowercase `p` matches MacKay & Murphy; use `f_X` / `F_X` when explicitly distinguishing density from CDF. |
| Multi-letter operators & terms | `\mathrm{Var}(X)`, `\mathrm{Cov}(X,Y)`, `\mathrm{SD}(X)`, `\mathrm{SE}`, `\mathrm{Bias}`, `\mathrm{do}(X)`, `\mathrm{TP}`, `\mathrm{FP}` | `\mathrm{sd}`, italic `Var(X)` / `Cov(X,Y)` | Upright Roman follows AMS/ISO mathematical typesetting. |
| Divergence | `D_{\mathrm{KL}}(P \parallel Q)` | `D_KL(P || Q)` | Consistent subscript and parallel bar. |
| Conditioning & independence | `\mid`, `X \perp\!\!\!\perp Y` | Raw `\|` inside probability bars | `\mid` supplies correct relational spacing in KaTeX. |
| Logarithms | `\log` (natural log default), `\log_2` (bits), `\log_{10}` (dB) | Unqualified `\log` when base 2 or 10 | Matches R/NumPy `log()`, Shannon/MacKay bits, and Jaynes decibels (`10\log_{10}`). |
| Evidence in dB / bits | `E_{\mathrm{dB}}(H \mid I) = 10\log_{10}\frac{\mathbb{P}(H \mid I)}{1 - \mathbb{P}(H \mid I)}`, `E_{\mathrm{bits}} = \log_2 \mathcal{O}` | Bare `e(H)` or `e_n` | Avoids colliding with Euler's constant `e ≈ 2.718`. |
| Distributions | `\mathcal{N}(\mu, \sigma^2)`, `\mathrm{Bin}`, `\mathrm{Pois}`, `\mathrm{Exp}`, `\mathrm{Beta}`, `\mathrm{Gamma}`, `\mathcal{S}(\alpha, \beta)` | Italic `Bin`, `Pois`, `N(0,1)` | `\mathcal{S}(\alpha, \beta)` denotes $\alpha$-stable attractors. |
| Random variables & vectors | `X, Y` (RVs), `x, y` (realizations), `\mathbf{x}, \mathbf{y}` (vectors), `P` (transition matrix) | Lowercase RVs or colliding `P` | Keeping `\mathbb{P}` for probability eliminates matrix/operator ambiguity. |
| Convolution vs. CNNs | `(f * g)(s) = \int_{-\infty}^{\infty} f(x)\,g(s - x)\,dx` | Calling unflipped cross-correlation "flipped convolution" | Deep-learning CNN layers typically compute unflipped cross-correlation `I[i+u, j+v]\,K[u,v]`; always note this explicitly on CNN bridges ("Zero Lies"). |

---

## Delimiters & Practical Exceptions

- **Inline & display math:** Use `$...$` for inline math and `$$...$$` for display math in `lesson.md` and `meta.json` (`summary`, `metaphor`, `signatureVisual`). `keyFormula` is rendered directly in display mode (do not wrap it in `$$`).
- **Currency amounts:** Escape literal dollars in prose as `\$` or `&#36;` (e.g., `&#36;1,000`). Plain numeric amounts like `$1,000` are also skipped by the extractor in `src/lib/markdown.ts`, but escaping keeps source unambiguous.
- **Plain text & Canvas 2D exception:** `ctx.fillText(...)` calls, `aria-label` attributes, and monospace DOM readouts (`textContent`) may use plain ASCII `P(A)` / `E[X]` / `SD` for cross-platform font safety. **All KaTeX-rendered math** (`meta.json` formulas, `lesson.md` math, `renderInlineMath(...)`, and `QUIZ_EXPLANATIONS`) must use `\mathbb{P}` and `\mathbb{E}`.
- **Code snippets (`R | Python`):** Use idiomatic code identifiers (`P_A`, `mean`, `sd`, `np.std`); KaTeX lints never run inside `<pre><code>` blocks.

---

## Canonical References

When citing our core inspirations, keep author names, titles, and open URLs consistent:

| Reference | Canonical Citation | Open Resource | Primary Role in Curriculum |
|---|---|---|---|
| **Needham** | Tristan Needham, *Visual Complex Analysis* | — | Picture-before-symbol geometric exposition |
| **Kunin** | Daniel Kunin, *Seeing Theory* | — | Interactive simulation toys & visual probability intuition |
| **Sanderson / 3B1B** | Grant Sanderson, *3Blue1Brown* | — | Transformation geometry & animated intuition |
| **Jaynes** | E. T. Jaynes, *Probability Theory: The Logic of Science* (Cambridge University Press, 2003) | — | Extended logic, Cox's theorem, Mind Projection Fallacy, additive decibel evidence, exchangeability, MaxEnt, invariance |
| **MacKay** | David J. C. MacKay, *Information Theory, Inference, and Learning Algorithms* (Cambridge University Press, 2003) | <https://www.inference.org.uk/mackay/itila/> | Typical sets, bits & compression, Bayesian Occam's razor, marginal likelihood, ELBO, high-D Gaussian shells, HMC |
