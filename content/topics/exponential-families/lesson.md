<section class="prose">
  <h2><span class="sec-num">01</span>The Exponential Tilting Dial: One Lever, Many Shapes</h2>
  <p>
    In <a href="#/topic/distribution-stories">The Zoo Isn&rsquo;t Random: Stories Behind Classic Distributions</a>,
    each famous distribution carried its own physical story&mdash;coin flips, waiting clocks,
    and bell curves. Now step back and watch a single piece of machinery build <em>all</em> of
    them at once. Start with a fixed reference curve called the <strong>base measure</strong>
    $h(x)$ and a measurement rule called the <strong>sufficient statistic</strong> $T(x)$.
    Multiply $h(x)$ by an exponential tilt lever $\exp(\eta T(x))$, then divide by the
    normalizing constant $\exp(A(\eta))$ so total probability stays equal to 1.
  </p>
  <p>
    Pick a family below&mdash;<strong>Bernoulli</strong>, <strong>Poisson</strong>,
    <strong>Normal (known $\sigma = 1$)</strong>, or <strong>Exponential</strong>&mdash;and
    drag the <strong>natural parameter</strong> $\eta$ (or press <strong>Sweep</strong>).
    On the left, watch the reference curve (dashed) tilt smoothly from flat to sharp while its
    mean marker tracks $\mathbb{E}[T(X)]$. On the right, watch the <strong>log-partition
    curve</strong> $A(\eta)$ stay strictly convex: its tangent <em>slope</em> is always the
    mean $A'(\eta) = \mathbb{E}[T(X)]$, and its upward <em>bend</em> is always the variance
    $A''(\eta) = \mathrm{Var}(T(X))$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">The Exponential Tilting Dial &amp; Convex Log-Partition $A(\eta)$</span>
      <div class="viz-presets" role="group" aria-label="Exponential family presets and tilt sweep controls">
        <button type="button" class="pill ef1-preset" data-family="bernoulli" aria-pressed="true">Bernoulli</button>
        <button type="button" class="pill ef1-preset" data-family="poisson" aria-pressed="false">Poisson</button>
        <button type="button" class="pill ef1-preset" data-family="normal" aria-pressed="false">Normal (&sigma;=1)</button>
        <button type="button" class="pill ef1-preset" data-family="exponential" aria-pressed="false">Exponential</button>
        <button type="button" class="pill ef1-act" data-act="zero">Neutral (&eta;=0 / &minus;1)</button>
        <button type="button" class="pill ef1-play" id="btn-ef1-play" aria-pressed="false">Sweep</button>
        <button type="button" class="pill ef1-act" data-act="reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ef-tilt" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel exponential tilting visualization showing a dashed reference base distribution tilted by exp(eta T(x)) with mean and one-SD markers on the left, paired with the strictly convex log-partition curve A(eta) and its live tangent line on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-ef1-base"></span>Reference curve $p(x \mid \eta_0) \propto h(x)$</span>
        <span class="legend-item"><span class="swatch" id="sw-ef1-tilt"></span>Tilted family $p(x \mid \eta)$</span>
        <span class="legend-item" data-hl="log-partition"><span class="swatch" id="sw-ef1-A"></span>Log-partition $A(\eta)$</span>
        <span class="legend-item" data-hl="mean-slope"><span class="swatch" id="sw-ef1-tan"></span>Tangent slope $A'(\eta) = \mathbb{E}[T(X)]$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ef1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Natural parameter $\eta$ (tilt lever)</span>
          <span class="control-val" id="val-ef1-eta">1.00</span>
        </div>
        <input id="sl-ef1-eta" type="range" min="-3.5" max="3.5" step="0.05" value="1.00" />
      </div>
    </div>
    <div class="eq-bridge" id="ef1-eq"></div>
  </div>

  $$\begin{aligned}
  p(x \mid \eta) &= h(x)\exp\!\bigl(\eta^\top T(x) - \hl{log-partition}{blue}{A(\eta)}\bigr), \\
  \hl{mean-slope}{amber}{A'(\eta) = \mathbb{E}[T(X)]}, \qquad \hl{fisher-curvature}{crimson}{A''(\eta) = \mathrm{Var}(T(X)) = \mathcal{I}(\eta)} \ge 0
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">One Blueprint, Automatic Moments &amp; Curvature</span>
    Because $A(\eta)$ normalizes the exponential tilt, it works like a built-in cumulant
    machine (foreshadowed in
    <a href="#/topic/mgfs-and-characteristic-functions">MGFs &amp; Characteristic Functions</a>).
    Take Bernoulli at $\eta = 1.0$: $A(1.0) = \log(1 + e) \approx 1.3133$, its slope is
    $A'(1.0) = 0.7311 = p$, and its curvature is $A''(1.0) = 0.1966 = p(1 - p)$. Switch to
    Poisson at $\eta = 0.8$: $A(0.8) = A'(0.8) = A''(0.8) = e^{0.8} \approx 2.2255$, instantly
    explaining why a Poisson&rsquo;s mean equals its variance! And notice the bridge to
    <a href="#/topic/fisher-information-cramer-rao">Fisher Information &amp; the Cram&eacute;r&ndash;Rao Speed Limit</a>:
    the curvature $A''(\eta) = \mathrm{Var}(T(X))$ <em>is</em> the Fisher information
    $\mathcal{I}(\eta)$, so a sharper bend in $A(\eta)$ literally means data reveals $\eta$
    faster. <strong>Zero Lies caveat:</strong> $A(\eta)$ is only finite on its
    <em>natural parameter space</em> $\Omega = \{\eta : \int h(x)\exp(\eta^\top T(x))\,dx < \infty\}$.
    For Exponential with $T(x) = x$, tilting to any $\eta \ge 0$ explodes the tail integral
    to infinity, so the lever is strictly fenced inside $\eta = -\lambda < 0$. Also, for
    Poisson and Exponential, $h(x)$ alone is not a unit-area PDF, so the dashed ghost shows a
    normalized reference member ($\eta_0 = 0$ for Poisson, $\eta_0 = -1$ for Exponential).
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Log-partition derivatives $A'(\eta)$ and $A''(\eta)$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ef-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ef-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ef-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>eta &lt;- 1.0; h &lt;- 1e-4; A_b &lt;- function(e) log(1 + exp(e))
p_b &lt;- 1 / (1 + exp(-eta))
d1 &lt;- (A_b(eta + h) - A_b(eta - h)) / (2 * h)
d2 &lt;- (A_b(eta + h) - 2 * A_b(eta) + A_b(eta - h)) / h^2
cat(sprintf("Bern: A=%.4f A'=%.4f (p=%.4f) A''=%.4f (var=%.4f)\n",
            A_b(eta), d1, p_b, d2, p_b * (1 - p_b)))
lam &lt;- exp(0.8); cat(sprintf("Pois(eta=0.8): A=A'=A''=%.4f\n", lam))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ef-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
eta, h = 1.0, 1e-4
A_b = lambda e: np.logaddexp(0.0, e)
p_b = 1.0 / (1.0 + np.exp(-eta))
d1 = (A_b(eta + h) - A_b(eta - h)) / (2 * h)
d2 = (A_b(eta + h) - 2 * A_b(eta) + A_b(eta - h)) / h**2
print(f"Bern: A={A_b(eta):.4f} A'={d1:.4f} (p={p_b:.4f}) A''={d2:.4f} (var={p_b*(1-p_b):.4f})")
print(f"Pois(eta=0.8): A=A'=A''={np.exp(0.8):.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Jaynes&rsquo; MaxEnt &harr; Exponential Family Duality</h2>
  <p>
    Why does nature keep handing us Boltzmann weights, Gaussians, and Exponentials? E. T. Jaynes
    gave the astonishing answer in <em>Probability Theory: The Logic of Science</em> (Ch.&nbsp;11):
    when you pin down the expected value of a measurement $\mathbb{E}[T(X)] = c$ and refuse to
    sneak in any extra assumptions, the distribution with the <em>highest possible entropy</em>
    (from <a href="#/topic/entropy-kl-divergence">Entropy, Cross-Entropy &amp; KL Divergence</a>)
    is <strong>always an exponential family</strong>&mdash;and the Lagrange multiplier enforcing
    your constraint turns out to be the exact tilt lever $\eta$.
  </p>
  <p>
    Choose a classic Jaynes constraint below&mdash;the <strong>Loaded Die</strong> with pinned
    mean $\mathbb{E}[X]$ on $\{1, \dots, 6\}$, <strong>Mean &amp; Variance</strong> on
    $\mathbb{R}$ (ceiling: $\mathcal{N}(0, 1)$), or <strong>Mean on $\mathbb{R}_+$</strong>
    (ceiling: $\mathrm{Exp}(1/\mu)$). Now drag the <strong>perturbation slider $\alpha$</strong>
    away from zero: every competitor $q_\alpha$ keeps the <em>exact same</em> mean (and variance
    for the Gaussian!), yet its entropy strictly drops below the exponential-family ceiling:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Jaynes&rsquo; MaxEnt Optimizer &mdash; Exact Moment Constraints vs. Entropy Ceiling</span>
      <div class="viz-presets" role="group" aria-label="MaxEnt constraint family and perturbation presets">
        <button type="button" class="pill ef2-preset" data-mode="die" aria-pressed="true">Loaded Die {1..6}</button>
        <button type="button" class="pill ef2-preset" data-mode="gaussian" aria-pressed="false">Mean &amp; Var on &#x211D;</button>
        <button type="button" class="pill ef2-preset" data-mode="exponential" aria-pressed="false">Mean on &#x211D;&#x208A;</button>
        <button type="button" class="pill ef2-alpha" data-alpha="-1" aria-pressed="false">Perturb Left (&minus;1)</button>
        <button type="button" class="pill ef2-alpha" data-alpha="0" aria-pressed="false">MaxEnt (&alpha;=0)</button>
        <button type="button" class="pill ef2-alpha" data-alpha="1" aria-pressed="false">Perturb Right (+1)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ef-maxent" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel Jaynes MaxEnt visualization comparing the dashed exponential-family maximum-entropy distribution against a solid moment-matched competitor q_alpha on the left, paired with the entropy curve peaking at alpha=0 and the vertical KL-divergence drop gap on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="maxent-ceiling"><span class="swatch" id="sw-ef2-max"></span>MaxEnt family $p^*(x)$ ($\alpha = 0$)</span>
        <span class="legend-item"><span class="swatch" id="sw-ef2-cand"></span>Competitor $q_\alpha(x)$ (same moments!)</span>
        <span class="legend-item" data-hl="kl-entropy-tax"><span class="swatch" id="sw-ef2-gap"></span>Entropy loss $D_{\mathrm{KL}}(q_\alpha \parallel p^*)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ef2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="maxent-ceiling">
        <div class="control-label">
          <span id="lbl-ef2-param">Pinned mean $\mathbb{E}[X]$</span>
          <span class="control-val" id="val-ef2-param">4.50</span>
        </div>
        <input id="sl-ef2-param" type="range" min="2.0" max="5.0" step="0.1" value="4.5" />
      </div>
      <div class="control-item" data-hl="kl-entropy-tax">
        <div class="control-label">
          <span>Perturbation $\alpha$ (keeps moments exact!)</span>
          <span class="control-val" id="val-ef2-alpha">0.60</span>
        </div>
        <input id="sl-ef2-alpha" type="range" min="-1.0" max="1.0" step="0.02" value="0.60" />
      </div>
    </div>
    <div class="eq-bridge" id="ef2-eq"></div>
  </div>

  $$\begin{aligned}
  \hl{maxent-ceiling}{blue}{p^*(x)} &= \arg\max_{q:\,\mathbb{E}_q[T(X)] = c} H(q) \;\propto\; \exp\!\bigl(\eta^\top T(x)\bigr), \\
  \hl{maxent-ceiling}{blue}{H(p^*)} - H(q) &= \hl{kl-entropy-tax}{crimson}{D_{\mathrm{KL}}(q \parallel p^*)} \ge 0 \qquad \bigl(\text{for } \mathbb{E}_q[T(X)] = \mathbb{E}_{p^*}[T(X)]\bigr)
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">The Exact Pythagorean Entropy Tax</span>
    On Jaynes&rsquo; loaded die with pinned mean $\mathbb{E}[X] = 4.5$, the fair-die entropy
    $\log 6 \approx 1.7918$ nats drops to the Boltzmann ceiling $H(p^*) = 1.6136$ nats
    ($\eta \approx 0.3711$, tilting face weights from $p^*(1) = 0.0544$ up to
    $p^*(6) = 0.3475$). Shift probability mass from $\{2, 5\}$ to $\{1, 6\}$ with the zero-mean
    vector $(1, -1, 0, 0, -1, 1)$: the mean stays frozen at $4.5000$, yet entropy drops to
    $H(q) = 1.5708$ nats&mdash;and the exact missing entropy $0.0428$ nats equals
    $D_{\mathrm{KL}}(q \parallel p^*)$ to machine precision! The same ceiling governs
    continuous laws: at $\mathbb{E}[X] = 0, \mathrm{Var}(X) = 1$, $\mathcal{N}(0, 1)$ tops
    out at $h = 1.4189$ nats (beating Laplace at $1.3466$ and bimodal Gaussian at $1.2297$),
    while on $\mathbb{R}_+$ with $\mathbb{E}[X] = 1$, $\mathrm{Exp}(1)$ hits $h = 1.0000$
    nats (beating $\mathrm{Gamma}(4, 4)$ at $0.6371$ and hyper-exponential at $0.9208$).
    <strong>Zero Lies caveat:</strong> this exact equality $H(p^*) - H(q) = D_{\mathrm{KL}}(q \parallel p^*)$
    requires a uniform or flat Lebesgue base measure $h(x)$ (otherwise you maximize
    <em>relative entropy</em> $-D_{\mathrm{KL}}(q \parallel h)$) and exact matching of
    <em>all</em> constrained moments. Also, differential entropy $h(q)$ can be negative when
    densities spike narrow&mdash;it is only the <em>difference</em> $h(p^*) - h(q)$ that stays
    strictly non-negative and coordinate-invariant.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Jaynes&rsquo; loaded die MaxEnt &amp; exact KL gap (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ef-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ef-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ef-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>x &lt;- 1:6; target &lt;- 4.5
f &lt;- function(e) { w &lt;- exp(e * x); sum(x * w / sum(w)) - target }
eta &lt;- uniroot(f, c(-5, 5))$root
p &lt;- exp(eta * x); p &lt;- p / sum(p)
d &lt;- c(1, -1, 0, 0, -1, 1)  # preserves sum(q)=1 and E[X]=4.5
q &lt;- p + (0.6 * min(p[d &lt; 0])) * d
H &lt;- function(pr) -sum(pr * log(pr)); KL &lt;- sum(q * log(q / p))
cat(sprintf("eta=%.5f H(p*)=%.5f H(q)=%.5f gap=%.5f KL=%.5f\n", eta, H(p), H(q), H(p)-H(q), KL))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ef-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
x, lo, hi = np.arange(1, 7, dtype=float), -5.0, 5.0
for _ in range(80):
    mid = 0.5 * (lo + hi); w = np.exp(mid * x); p = w / w.sum()
    lo, hi = (mid, hi) if (x @ p) &lt; 4.5 else (lo, mid)
eta = 0.5 * (lo + hi); p = np.exp(eta * x); p /= p.sum()
d = np.array([1.0, -1.0, 0.0, 0.0, -1.0, 1.0]); q = p + (0.6 * np.min(p[d &lt; 0])) * d
H = lambda pr: -np.sum(pr * np.log(pr)); KL = np.sum(q * np.log(q / p))
print(f"eta={eta:.5f} H(p*)={H(p):.5f} H(q)={H(q):.5f} gap={H(p)-H(q):.5f} KL={KL:.5f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Canonical GLM Links &amp; Outside-the-Family Counterexamples</h2>
  <p>
    Once you have a natural parameter lever $\eta$, generalized linear models (GLMs) follow in
    one breathtaking stroke&mdash;connecting directly to
    <a href="#/topic/regression-odds-and-roc">Probability Meets Decisions: Regression, Odds &amp; Classification</a>.
    Simply wire the tilt lever directly to a linear feature combination:
    $\eta = \mathbf{w}^\top \mathbf{x} = b + wx$. Because the inverse link function
    $g^{-1}(\eta) = A'(\eta)$ automatically maps the entire real line $\eta \in \mathbb{R}$
    into the valid domain of means, <strong>logit</strong> emerges for Bernoulli,
    <strong>log</strong> emerges for Poisson, and <strong>identity</strong> emerges for Normal!
  </p>
  <p>
    Switch between <strong>Canonical GLM Links</strong> (left mode) to drag slope $w$ and
    intercept $b$ across feature space, and <strong>Counterexamples (Zero Lies)</strong>
    (right mode) to inspect four famous distributions that sit <em>outside</em> the exponential
    family&mdash;and watch the <strong>log-density ratio test</strong> catch each violation on
    sight:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Canonical GLM Links &amp; Outside-the-Family Diagnostic</span>
      <div class="viz-presets" role="group" aria-label="GLM link workbench and counterexample gallery">
        <button type="button" class="pill ef3-mode" data-mode="glm" aria-pressed="true">Canonical Links (GLM)</button>
        <button type="button" class="pill ef3-mode" data-mode="counter" aria-pressed="false">Counterexamples (Zero Lies)</button>
        <span id="ef3-glm-presets" class="viz-presets">
          <button type="button" class="pill ef3-glm" data-glm="bernoulli" aria-pressed="true">Logit (Bernoulli)</button>
          <button type="button" class="pill ef3-glm" data-glm="poisson" aria-pressed="false">Log (Poisson)</button>
          <button type="button" class="pill ef3-glm" data-glm="normal" aria-pressed="false">Identity (Normal)</button>
        </span>
        <span id="ef3-counter-presets" class="viz-presets" hidden>
          <button type="button" class="pill ef3-counter" data-counter="uniform" aria-pressed="true">Uniform[0, &theta;]</button>
          <button type="button" class="pill ef3-counter" data-counter="studentt" aria-pressed="false">Student-t (&nu;)</button>
          <button type="button" class="pill ef3-counter" data-counter="cauchy" aria-pressed="false">Cauchy (x&#x2080;)</button>
          <button type="button" class="pill ef3-counter" data-counter="mixture" aria-pressed="false">Gaussian Mix (&delta;)</button>
        </span>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ef-links" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel interactive diagnostic either mapping linear predictors eta = b + w x through canonical GLM inverse links with variance ribbons, or contrasting non-exponential-family counterexamples against exponential-family log-ratio signatures"></canvas>
      <div class="legend-row">
        <span class="legend-item" id="ef3-leg-1" data-hl="canonical-inv-link"><span class="swatch" id="sw-ef3-primary"></span><span id="lbl-ef3-sw1">Mean curve $\hat{\mu}(x) = A'(b + wx)$</span></span>
        <span class="legend-item"><span class="swatch" id="sw-ef3-secondary"></span><span id="lbl-ef3-sw2">Spread band ($\pm 1\,\mathrm{SD}$)</span></span>
        <span class="legend-item" id="ef3-leg-3" data-hl="fisher-curvature"><span class="swatch" id="sw-ef3-accent"></span><span id="lbl-ef3-sw3">Probe point $x_0 = 1.0$ &amp; slope $A''(\eta)$</span></span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ef3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span id="lbl-ef3-p1">Slope $w$ (feature sensitivity)</span>
          <span class="control-val" id="val-ef3-p1">1.20</span>
        </div>
        <input id="sl-ef3-p1" type="range" min="-2.5" max="2.5" step="0.05" value="1.20" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span id="lbl-ef3-p2">Intercept $b$ (baseline tilt)</span>
          <span class="control-val" id="val-ef3-p2">0.00</span>
        </div>
        <input id="sl-ef3-p2" type="range" min="-2.5" max="2.5" step="0.05" value="0.00" />
      </div>
    </div>
    <div class="eq-bridge" id="ef3-eq"></div>
  </div>

  $$\begin{aligned}
  \eta = \mathbf{w}^\top \mathbf{x}, \qquad \hat{\mu} &= \hl{canonical-inv-link}{teal}{g^{-1}(\eta) = A'(\eta)} \;\implies\;
  g_{\mathrm{Bern}}(\mu) = \log\!\frac{\mu}{1-\mu}, \quad g_{\mathrm{Pois}}(\mu) = \log\mu, \quad g_{\mathrm{Norm}}(\mu) = \mu \\
  \hl{log-ratio-test}{crimson}{\log\!\frac{p(x \mid \theta)}{p(x \mid \theta_0)}} &= (\eta - \eta_0)^\top T(x) - \Delta A \qquad \text{(fixed support \& linear in } T(x)\text{)}
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">Canonical Links Are Convex; Outside the Family, Factorization Breaks</span>
    Pairing a linear predictor $\eta = \mathbf{w}^\top \mathbf{x}$ with the <em>canonical</em>
    link turns negative log-likelihood into $A(\mathbf{w}^\top \mathbf{x}) - y\,\mathbf{w}^\top \mathbf{x}$.
    Because $A$ is convex, <em>every</em> canonical GLM loss is globally convex&mdash;no hidden
    local minima! <strong>Zero Lies caveat:</strong> not every famous distribution belongs to
    this blueprint. Test the four counterexamples in the right mode:
    <strong>(1) $\mathrm{Uniform}[0, \theta]$</strong> violates <em>fixed support</em>&mdash;its
    log-ratio jumps to $\pm\infty$ past the moving cliff (when $\theta = 3$ vs. $\theta_0 = 2$,
    $x = 2.5$ breaks division by zero).
    <strong>(2) Student-$t_\nu$</strong> (unknown $\nu$) traps $\nu$ inside $\log(1 + x^2/\nu)$,
    so polynomial tails bend away from any quadratic in $x^2$.
    <strong>(3) Cauchy($x_0, 1$)</strong> (unknown $x_0$) produces a wavy log-ratio instead of
    a straight line in $x$ (no fixed finite sufficient statistic exists&mdash;the
    Pitman&ndash;Koopman&ndash;Darmois barrier).
    <strong>(4) 2-Component Gaussian Mixture</strong> $0.5\,\mathcal{N}(-\delta, 1) + 0.5\,\mathcal{N}(\delta, 1)$
    couples $\delta$ and $x$ inside $\log\cosh(\delta x)$, collapsing back into the exponential
    family only at $\delta = 0$!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Canonical GLM links &amp; $\mathrm{Uniform}[0,\theta]$ breakdown (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ef-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ef-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ef-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>eta &lt;- c(-1.5, 0.0, 1.0, 2.0)
mu_b &lt;- 1 / (1 + exp(-eta)); var_b &lt;- mu_b * (1 - mu_b)
mu_p &lt;- exp(eta); var_p &lt;- mu_p
cat("Bern mu:", round(mu_b, 3), " var:", round(var_b, 3), "\n")
cat("Pois mu:", round(mu_p, 3), " var:", round(var_p, 3), "\n")
x &lt;- c(0.5, 1.0, 1.5, 2.5)
cat("Unif log-ratio (3 vs 2):", round(log(dunif(x, 0, 3) / dunif(x, 0, 2)), 3), "\n")</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ef-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
eta = np.array([-1.5, 0.0, 1.0, 2.0])
mu_b = 1.0 / (1.0 + np.exp(-eta)); var_b = mu_b * (1.0 - mu_b)
mu_p = np.exp(eta); var_p = mu_p
print("Bern mu:", np.round(mu_b, 3), " var:", np.round(var_b, 3))
print("Pois mu:", np.round(mu_p, 3), " var:", np.round(var_p, 3))
x = np.array([0.5, 1.0, 1.5, 2.5])
log_ratio = np.where(x &lt;= 2.0, np.log(2.0 / 3.0), np.inf)
print("Unif log-ratio (3 vs 2):", np.round(log_ratio, 3))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="ef-q1" data-answer="b">
    <p class="quiz-q">
      1. Why is the log-partition function $A(\eta)$ of every exponential family guaranteed
      to be convex across its natural parameter domain?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because every base measure $h(x)$ is unimodal and symmetric around zero.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because its second derivative equals $A''(\eta) = \mathrm{Var}(T(X)) \ge 0$, which is also the Fisher information $\mathcal{I}(\eta)$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because the sufficient statistic $T(x)$ must always equal $x$ itself.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="ef-q2" data-answer="a">
    <p class="quiz-q">
      2. On Jaynes&rsquo; loaded die with pinned mean $\mathbb{E}[X] = 4.5$, suppose you perturb
      the Boltzmann MaxEnt distribution $p^*$ to a different distribution $q$ that keeps
      $\mathbb{E}_q[X] = 4.5$ exact. What equals the entropy drop $H(p^*) - H(q)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It equals the exact KL divergence $D_{\mathrm{KL}}(q \parallel p^*) \ge 0$, which vanishes only when $q = p^*$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It equals zero, because any two distributions with the same mean have the same entropy.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It equals the variance difference $\mathrm{Var}_q(X) - \mathrm{Var}_{p^*}(X)$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="ef-q3" data-answer="c">
    <p class="quiz-q">
      3. Which of the following distributions is <strong>not</strong> a 1-parameter exponential
      family when its listed parameter is unknown?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        $\mathrm{Pois}(\lambda)$ with unknown rate $\lambda > 0$ (where $\eta = \log\lambda$ and $T(x) = x$).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $\mathcal{N}(\mu, 1)$ with unknown mean $\mu \in \mathbb{R}$ and known variance $\sigma^2 = 1$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $\mathrm{Uniform}[0, \theta]$ with unknown upper endpoint $\theta > 0$, because its support depends on $\theta$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
