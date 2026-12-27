# Curriculum Gaps & Cross-Domain Bridges

A living checklist tracking what is **live**, what is **planned** from the core 9-chapter track, and where **essential probability, statistics, ML, and causal-inference bridges** still need interactive essays.

> **Single Source of Truth:** Canonical `live` / `planned` status lives in `content/topics/*/meta.json` (verified by `npm run validate`). Use this document for editorial notes and the backlog of missing essays and cross-cutting upgrades.

---

## Core Probability & Inference Track (9 Chapters)

- [x] **Probability as Area & Conditioning as Scissors** (`area-and-scissors`) — Unit square, independence wall, Bayes scissors, Monte Carlo dartboard.
- [x] **Random Variables as Mass & Expectation as a Balance Beam** (`expectation-balance-beam`) — Draggable weights, fulcrum `E[X]`, moment of inertia `Var(X)`, Pythagorean SD addition.
- [x] **The Zoo Isn't Random: Stories Behind the Classic Distributions** (`distribution-stories`) — Unified Binomial → Poisson → Exponential → Gamma timeline; Normal vs. Logistic twin bells.
- [x] **What Really Is a Convolution? (Dice to CLT)** (`convolution-and-clt`) — Anti-diagonal dice grid, Flip & Slide vs. Stamp & Stack lab, live Monte Carlo CLT + Cauchy failure.
- [x] **The Law of Large Numbers & the CLT Microscope** (`lln-and-clt`) — 12 running averages (+ Cauchy), exact wide-angle LLN vs. `√n×` CLT microscope, `4×` square-root tax.
- [x] **The Periodic Table of Limit Laws** (`periodic-table-limit-laws`) — Add (α-stable), Max (Gumbel / Fréchet / Weibull, difference of Gumbels = Logistic), Multiply (Log-Normal), ergodic mixing preview.
- [x] **Turning Probability Backwards: Likelihood, Surprise & Information** (`likelihood-and-surprise`) — Perpendicular 2D surface slices, bankruptcy surprise `−log p` vs. `(1−p)²`, quadratic peak zoom.
- [x] **Uncertainty in Estimates: Interval Rainstorms & Permutation Shuffles** (`interval-rainstorms-and-shuffles`) — 100 falling CI nets, live label-shuffling permutation null, visual heavy-tailed `t`.
- [x] **Probability Meets Decisions: Regression, Odds & Classification** (`regression-odds-and-roc`) — Latent stress bell → logistic S-curve & Divide-by-4 rule, log-odds ledger, live threshold/ROC/AUC sweeper.

---

## Missing Core Probability Gaps (High Priority)

- [x] **Joint, Marginal & Conditional 2D Landscapes** (`joint-marginal-landscapes`) — Turn the discrete unit square into a continuous 2D density surface; shine flashlights along axes to project marginals and slice ribbons to condition.
- [x] **Covariance & Correlation as Shadow Geometry** (`covariance-and-correlation`) — Tilt a 2D point cloud and watch signed corner rectangles sum to covariance; contrast `r = 0` on a circle against MacKay's nonlinear Mutual Information `I(X; Y) > 0`.
- [x] **Transformations & Jacobians** (`transformations-and-jacobians`) — Stretch and warp rubber probability paper (`Y = g(X)`) so density height divides by `|g'(x)|`, plus Jaynes' Bertrand Paradox (`1/3` vs. `1/2` vs. `1/4`) resolved by invariance.
- [x] **Continuous Bayes Updating** (`continuous-bayes-updating`) — Watch a prior density physically multiply pointwise by a likelihood curve and re-normalize as observations stream in (Beta–Binomial & Normal–Normal conjugate updates, including Laplace's Rule of Succession).
- [x] **Probability as Extended Logic** (`probability-as-extended-logic`) — Cox's order-of-facts consistency switchboard, Jaynes' additive decibel evidence thermometer (`E_dB`) vs. MacKay's bits across differing background information (`I₁` vs. `I₂`) with Wald gates, and covered-urn exchangeability vs. the Mind Projection Fallacy.
- [x] **Markov Chains & Mixing** (`markov-chains-and-mixing`) — Pour glowing probability sand across state nodes until the stationary equilibrium stops changing; contrast ergodic chains with absorbing/periodic traps, spectral gap mixing, and MacKay's RWM vs. HMC ridge sampling.
- [x] **Monte Carlo in High Dimensions: Rejection, Importance & Slice Sampling** (`sampling-high-dimensions`) — Roof-envelope rejection darts collapsing exponentially as $(\sigma_p/\sigma_q)^D$, importance-sampling bubbles with Kish's Effective Sample Size collapse, and MacKay's tuning-free stepping-out & shrinkage slice sampler.
- [x] **Random Walks to Brownian Motion** (`random-walks-brownian-motion`) — Zoom out on coin-flip walks with diffusive `√t` rescaling to birth continuous Brownian paths.
- [x] **MGFs & Characteristic Functions** (`mgfs-and-characteristic-functions`) — Show why convolution turns into effortless multiplication in frequency space (bridge to CLT proof without measure theory).

---

## Distributions & Information Theory Bridges

- [x] **Multivariate Normal & Precision Ellipses** (`multivariate-normal-ellipses`) — Slice a 3D Gaussian hill in any direction; watch covariance vs. inverse-covariance (precision) control marginal vs. conditional ellipses, plus MacKay's high-D Gaussian soap bubble at radius `√D`.
- [x] **Exponential Families** (`exponential-families`) — Unify Normal, Bernoulli, Binomial, Poisson, and Gamma as exponential tilting of a base measure, paired with Jaynes' MaxEnt ↔ Exponential Family duality.
- [x] **Entropy, Cross-Entropy & KL Divergence** (`entropy-kl-divergence`) — Prefix-free tree coding meets mismatch penalty; visualize `D_KL(P ‖ Q)` as wasted average surprise.
- [x] **Symbol Codes & Continuous Compression: Huffman Trees, Dasher & Kraft’s Budget** (`compression-huffman-arithmetic`) — Live Huffman tree vs. arithmetic coding on skewed sources, MacKay's Dasher predictive interval zoom linked to cross-entropy, and Kraft's budget ruler `Σ 2^(−ℓ) ≤ 1` with integer-rounding redundancy.
- [x] **Noisy Channels, Mutual Information & Error-Correcting Codes** (`noisy-channels-mutual-info`) — MacKay's 3-circle Hamming `(7,4)` Venn parity bit-flipper, Binary Symmetric Channel capacity `C = 1 − H_2(f)`, and Mutual Information `I(X; Y)`.
- [x] **Sphere Packing, Channel Capacity & Entropy Concentration** (`channel-capacity-sphere-packing`) — Hamming noise spheres colliding past `C = 1 − H_2(f)`, exact 4-sided die Jaynes Entropy Concentration Theorem (`2N ΔH → χ²₂`), and typical-set fans paired with binary rate–distortion `R(D) = 1 − H_2(D)`.
- [x] **Fisher Information & Cramér–Rao Bound** (`fisher-information-cramer-rao`) — Curvature of the log-likelihood hilltop sets the universal speed limit on estimator variance, and defines Jeffreys' invariant prior `√I(θ)` (`Beta(1/2, 1/2)` for coins, generalizing `1/σ`).

---

## Statistical Inference & Regression Bridges

- [x] **The Bootstrap** (`bootstrap-and-resampling`) — Clone your observed sample into an empirical universe and resample thousands of times to see uncertainty without formulas.
- [x] **Multiple Testing & FDR** (`multiple-testing-fdr`) — Run 20 simultaneous jellybean tests under a pure null to watch false positives ignite; slide the Benjamini–Hochberg ramp and contrast peeking inflation against invariant Bayes factors.
- [x] **Linear Regression as Orthogonal Projection** (`linear-regression-geometry`) — Drop a perpendicular shadow from outcome vector `y` onto the span of predictors so residuals literally stand at 90°.
- [x] **Ridge vs. Lasso Regularization** (`regularization-ridge-lasso`) — Expand elliptical loss contours until they kiss an `L2` circle (smooth shrinkage) vs. an `L1` diamond (sparse corner zeros), plus MacKay's Bayesian evidence and ARD.
- [x] **Bayesian Decision Theory** (`bayesian-decision-theory`) — Slide a decision point across a skewed posterior under L2 (mean), L1 (median), 0–1 (mode), and asymmetric loss cradles (Jaynes Ch. 13–14 & MacKay Ch. 36).
- [x] **Nuisance Parameters, Marginalization & Student-t** (`marginalization-and-nuisance`) — Coupled 2D ridge plug-in slice vs. marginal projection, unknown `σ` integrating into heavy-tailed Student-`t`, and Neyman–Scott MLE bias cured by marginalization / REML.
- [x] **Bayesian Model Comparison: The Bent Coin, Occam Factors & Laplace's Method** (`bayesian-model-comparison`) — MacKay's exact bent-coin Bayes factor (`E_dB`) over `k = 0…N`, best-fit vs. Occam shrinkage decomposition, and Laplace's Gaussian integral vs. skewed and bimodal targets.
- [x] **Outlier Robustness & Heavy-Tailed Likelihoods** (`robust-inference-outliers`) — Redescending Student-`t`/Cauchy influence curve vs. Gaussian drag, bimodal conflict-of-evidence mixture likelihoods, and OLS vs. Huber IRLS regression under leverage.

---

## Machine Learning & Optimization Bridges

- [x] **Bias–Variance Tradeoff** (`bias-variance-tradeoff`) — Shoot arrows across repeated training worlds to separate systematic off-center shift (bias) from dart scatter (variance), plus MacKay's Bayesian Occam's razor.
- [x] **Gradient Descent & SGD** (`gradient-descent-and-sgd`) — Roll marbles down convex bowls and noisy mini-batch valleys; compare step sizes, momentum, and saddle escapes.
- [x] **Softmax & Cross-Entropy in Classifiers** (`cross-entropy-softmax`) — Generalize logistic log-odds into multi-class competing springs normalized through `exp` and penalized by surprise.
- [x] **Expectation–Maximization (EM)** (`expectation-maximization`) — Alternate responsibility shading (E-step) and balance-beam center updates (M-step) on overlapping unlabeled clusters, plus MacKay's variational free-energy (ELBO) bound.
- [x] **Factor Graphs & Belief Propagation** (`factor-graphs-belief-propagation`) — MacKay's sum-product message passing on trees (exact marginals, HMMs, Kalman) vs. loopy cycles.
- [x] **Gaussian Processes: Distributions Over Functions & Occam Kernels** (`gaussian-processes`) — Click-to-pin function-space curves across RBF / Matérn 3/2 / Periodic kernels, live covariance matrix heatmap, and marginal-likelihood length-scale tuning (MacKay Ch. 45).
- [x] **Hopfield Networks & Boltzmann Machines: Energy Landscapes & Phase Transitions** (`hopfield-and-boltzmann`) — Click-to-corrupt `7×7` recall rolling down Lyapunov energy, `~0.14N` storage capacity cliff into spurious ghost attractors, and temperature-controlled Gibbs sampling in a 4-unit Boltzmann machine (MacKay Ch. 42–43).
- [x] **CNNs & Spatial Convolution** (`cnns-and-convolution`) — Carry Chapter 4's Stamp & Stack intuition straight onto 2D image pixels, blurs, and edge-detection kernels.

---

## Data Science & Causality Bridges

- [x] **Simpson's Paradox** (`simpsons-paradox`) — Split one pooled unit square or scatter cloud across a lurking wall and watch every trend reverse inside every subgroup.
- [x] **Causal DAGs & Confounding** (`causal-dags-confounding`) — Distinguish forks (confounders), chains (mediators), and colliders interactively; animate blocking backdoor paths.
- [x] **A/B Testing & Statistical Power** (`ab-testing-and-power`) — Drag effect size, variance, and `n` across two overlapping sampling bells to see Type I (`α`), Type II (`β`), and power (`1−β`) breathe together; compare optional-stopping `p`-values vs. invariant Bayes factors.
- [x] **Missing Data & Selection Bias** (`missing-data-and-selection-bias`) — Apply Bayes scissors to an entire dataset by accident (survivorship & collider bias) and watch spurious correlations materialize out of thin air.

---

## Cross-Cutting Platform Backlog

- [x] Add tabbed `R | Python` code twin content to all 3 live chapters (`area-and-scissors`, `convolution-and-clt`, `lln-and-clt`).
- [x] Add interactive KaTeX hover-highlight cross-links between formula symbols and canvas regions.
- [x] Author full interactive essays for all 9 chapters on the Core Path (Ch. 1–9 are now live).
