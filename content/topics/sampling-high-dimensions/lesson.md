<section class="prose">
  <h2><span class="sec-num">01</span>Rejection Sampling &amp; the Exponential Roof Collapse</h2>
  <p>
    In <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>,
    you threw blindfolded darts at a 2D unit square. In real Bayesian inference, you rarely
    know the normalizing constant of a posterior&mdash;you only have an unnormalized curve
    $\tilde{p}(x)$ (like prior $\times$ likelihood from
    <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating</a>).
    <strong>Rejection sampling</strong> draws candidate positions from an easy proposal
    $q(x)$ tucked beneath a roof $c\,q(x) \ge \tilde{p}(x)$, then draws a uniform height
    $u \in [0, c\,q(x)]$: keep the dart if it lands <em>under</em> $\tilde{p}(x)$, throw it
    away if it lands in the empty headroom above.
  </p>
  <p>
    That works wonderfully in 1D&mdash;and dies violently in high dimensions. As David MacKay
    shows in <em>Information Theory, Inference, and Learning Algorithms</em> (Ch.&nbsp;29),
    even covering a $D$-dimensional Gaussian target $\mathcal{N}(\mathbf{0}, \sigma_p^2 I_D)$
    with a slightly wider Gaussian proposal $\mathcal{N}(\mathbf{0}, \sigma_q^2 I_D)$ forces
    the tightest valid roof height at the origin to be $c = (\sigma_q/\sigma_p)^D$. Drag the
    <strong>Dimension $D$</strong> slider upward below and watch the wasted headroom swallow
    almost every dart:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Rejection Sampling &mdash; Proposal Roof &amp; High-$D$ Acceptance Cliff</span>
      <div class="viz-presets" role="group" aria-label="Rejection sampling presets">
        <button type="button" class="pill rej-preset" data-preset="gentle" aria-pressed="true">Gentle 1D (1.25&times;, D=1)</button>
        <button type="button" class="pill rej-preset" data-preset="tight" aria-pressed="false">Tight Roof (1.10&times;, D=20)</button>
        <button type="button" class="pill rej-preset" data-preset="cliff" aria-pressed="false">High-D Cliff (1.15&times;, D=40)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-rej" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel rejection sampling visualization showing a 1D target density under a dashed proposal roof populated by accepted teal and rejected crimson darts on the left, paired with the exact exponential acceptance probability curve dropping toward zero as dimension D climbs from 1 to 60 on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="target-curve"><span class="swatch" id="sw-rej-target"></span>Target $\tilde{p}(x)$ (accepted)</span>
        <span class="legend-item" data-hl="envelope-roof"><span class="swatch" id="sw-rej-roof"></span>Roof $c\,q(x)$ (rejected above $\tilde{p}$)</span>
        <span class="legend-item" data-hl="accept-rate"><span class="swatch" id="sw-rej-acc"></span>Acceptance $(\sigma_p/\sigma_q)^D$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="rej-throw-btn">Reseed 300 Darts</button>
      </div>
      <div class="viz-readout" id="rej-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="envelope-roof">
        <div class="control-label">
          <span>Proposal width ratio $\sigma_q / \sigma_p$</span>
          <span class="control-val" id="val-rej-ratio">1.25&times;</span>
        </div>
        <input id="sl-rej-ratio" type="range" min="1.05" max="2.00" step="0.05" value="1.25" />
      </div>
      <div class="control-item" data-hl="accept-rate">
        <div class="control-label">
          <span>Dimension $D$</span>
          <span class="control-val" id="val-rej-d">D = 12</span>
        </div>
        <input id="sl-rej-d" type="range" min="1" max="60" step="1" value="12" />
      </div>
    </div>
    <div class="eq-bridge" id="rej-eq"></div>
  </div>

  $$\hl{envelope-roof}{amber}{c\,q(\mathbf{x})} \ge \hl{target-curve}{teal}{\tilde{p}(\mathbf{x})}, \qquad \hl{accept-rate}{crimson}{\mathbb{P}(\text{accept})} = \frac{1}{c} = \left(\frac{\sigma_p}{\sigma_q}\right)^D$$

  <div class="aha-box">
    <span class="aha-label">A 10% Error Per Axis Compounds Into a 99% Waste</span>
    In 1D, a proposal only $10\%$ wider than the target ($\sigma_q/\sigma_p = 1.10$) looks
    nearly perfect and accepts <strong>90.9%</strong> of darts. Repeat that tiny $10\%$
    mismatch across $D = 50$ independent axes and acceptance plunges to
    $1.10^{-50} \approx \mathbf{0.85\%}$&mdash;you throw away more than 99 out of every 100
    draws! Because volume multiplies across dimensions (the same geometry behind the
    hollow shells in
    <a href="#/topic/multivariate-normal-ellipses">Multivariate Normal &amp; Precision Ellipses</a>),
    static global envelopes simply do not survive high dimensions.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Rejection sampling &amp; exponential high-D decay (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="shd-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="shd-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="shd-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(1); n &lt;- 20000; ratio &lt;- 1.25
x &lt;- rnorm(n, mean = 0, sd = ratio)                # proposal draws q(x)
u &lt;- runif(n)
acc_prob_1d &lt;- dnorm(x, 0, 1) / (ratio * dnorm(x, 0, ratio))
acc_1d &lt;- mean(u &lt;= acc_prob_1d)                   # empirical 1D accept (~0.80)
Ds &lt;- c(1, 10, 20, 50)
data.frame(D = Ds, exact_accept = round((1 / ratio)^Ds, 5), emp_1d = round(acc_1d, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="shd-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
rng = np.random.default_rng(1); n, ratio = 20_000, 1.25
x = rng.normal(0, ratio, size=n)                   # proposal draws q(x)
log_r = -0.5 * (x**2 - (x / ratio)**2)             # log(p(x) / (ratio * q(x)))
acc_1d = (rng.random(n) &lt;= np.exp(log_r)).mean()   # empirical 1D accept (~0.80)
for d in (1, 10, 20, 50):
    print(f"D={d:2d}  exact={(1/ratio)**d:.5f}  (1D emp={acc_1d:.3f})")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Importance Sampling &amp; Effective Sample Size Collapse</h2>
  <p>
    Throwing darts in the trash feels wasteful. <strong>Importance sampling</strong> keeps
    <em>every</em> proposal draw $x_i \sim q(x)$ and corrects for the mismatch by attaching
    an importance weight $w_i = \tilde{p}(x_i) / q(x_i)$: particles drawn from a region where
    $p$ sits higher than $q$ count for more, and particles in low-$p$ regions count for less.
    Normalizing $\bar{w}_i = w_i / \sum_{j=1}^N w_j$ lets you estimate expectations via a
    weighted balance beam $\widehat{\mathbb{E}}_p[X] = \sum_{i=1}^N \bar{w}_i x_i$.
  </p>
  <p>
    To measure how many <em>independent</em> target draws your $N$ weighted particles are
    actually worth, compute Kish&rsquo;s <strong>Effective Sample Size</strong>:
    $\mathrm{ESS} = (\sum_{i=1}^N w_i)^2 / \sum_{i=1}^N w_i^2 = 1 / \sum_{i=1}^N \bar{w}_i^2$.
    When weights are uniform ($\bar{w}_i = 1/N$), $\mathrm{ESS} = N$; when one lucky particle
    grabs all the weight, $\mathrm{ESS} \to 1$. Slide the target away from the proposal&mdash;or
    click <strong>Thin-Tail Trap</strong>&mdash;and watch a single giant bubble hijack the
    entire sample:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Importance Sampling &mdash; Weighted Bubbles &amp; ESS Collapse</span>
      <div class="viz-presets" role="group" aria-label="Importance sampling presets">
        <button type="button" class="pill imp-preset" data-preset="matched" aria-pressed="false">Well-Matched</button>
        <button type="button" class="pill imp-preset" data-preset="shifted" aria-pressed="true">Shifted Target (&mu;=1.6)</button>
        <button type="button" class="pill imp-preset" data-preset="thintail" aria-pressed="false">Thin-Tail Trap (&sigma;q=0.65)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-imp" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel importance sampling visualization showing target and proposal densities with weight-scaled particle bubbles along the x-axis on the left, paired with the sorted top-15 normalized weights and Effective Sample Size efficiency bar on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-imp-target"></span>Target $p(x) = \mathcal{N}(\mu_p, 1)$</span>
        <span class="legend-item"><span class="swatch" id="sw-imp-prop"></span>Proposal $q(x) = \mathcal{N}(0, \sigma_q^2)$</span>
        <span class="legend-item" data-hl="imp-weight"><span class="swatch" id="sw-imp-wt"></span>Bubble weight $\bar{w}_i$</span>
        <span class="legend-item" data-hl="ess-ratio"><span class="swatch" id="sw-imp-ess"></span>Effective Sample Size ($\mathrm{ESS}/N$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="imp-resample-btn">Resample Particles</button>
      </div>
      <div class="viz-readout" id="imp-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Target shift $\mu_p$</span>
          <span class="control-val" id="val-imp-mu">1.6</span>
        </div>
        <input id="sl-imp-mu" type="range" min="0.0" max="3.5" step="0.1" value="1.6" />
      </div>
      <div class="control-item" data-hl="imp-weight">
        <div class="control-label">
          <span>Proposal spread $\sigma_q$</span>
          <span class="control-val" id="val-imp-sq">1.00</span>
        </div>
        <input id="sl-imp-sq" type="range" min="0.55" max="2.50" step="0.05" value="1.00" />
      </div>
      <div class="control-item" data-hl="ess-ratio">
        <div class="control-label">
          <span>Particles $N$</span>
          <span class="control-val" id="val-imp-n">120</span>
        </div>
        <input id="sl-imp-n" type="range" min="40" max="300" step="20" value="120" />
      </div>
    </div>
    <div class="eq-bridge" id="imp-eq"></div>
  </div>

  $$\hl{imp-weight}{purple}{w_i = \frac{\tilde{p}(x_i)}{q(x_i)}}, \qquad \bar{w}_i = \frac{w_i}{\sum_{j=1}^N w_j}, \qquad \hl{ess-ratio}{crimson}{\mathrm{ESS} = \frac{\left(\sum_{i=1}^N w_i\right)^2}{\sum_{i=1}^N w_i^2} = \frac{1}{\sum_{i=1}^N \bar{w}_i^2}}$$

  <div class="aha-box">
    <span class="aha-label">One Giant Bubble Hijacks the Average (&amp; Thin Tails Can Fool ESS)</span>
    Watch the sorted weight bars on the right when you slide $\mu_p$ past $2.5$ or click
    <strong>Thin-Tail Trap</strong>: a single draw that happens to wander furthest toward
    $\mu_p$ explodes in weight $p(x)/q(x)$ and collapses $\mathrm{ESS}$ from $N$ down to a
    handful of particles. <strong>Zero Lies caveat (MacKay, Ch.&nbsp;29):</strong> $\mathrm{ESS}$
    can even lie upward when $q$ is thinner-tailed than $p$! If zero particles ever reach
    the target&rsquo;s far peak, the remaining weights look deceptively balanced even while
    $\widehat{\mathbb{E}}_p[X]$ sits silently biased far below $\mu_p$.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Importance weights, mean estimate &amp; Kish ESS (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="shd-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="shd-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="shd-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(7); N &lt;- 2000; mu_p &lt;- 1.6; sq &lt;- 1.0
x &lt;- rnorm(N, mean = 0, sd = sq)                   # proposal draws q(x)
lw &lt;- dnorm(x, mu_p, 1, log = TRUE) - dnorm(x, 0, sq, log = TRUE)
w &lt;- exp(lw - max(lw)); wn &lt;- w / sum(w)           # stable normalized weights
est_mu &lt;- sum(wn * x)
ess &lt;- 1 / sum(wn^2)
c(true_mu = mu_p, est_mu = round(est_mu, 3), ESS = round(ess, 1), frac = round(ess / N, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="shd-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(7); N, mu_p, sq = 2000, 1.6, 1.0
x = rng.normal(0, sq, size=N)                      # proposal draws q(x)
lw = -0.5 * (x - mu_p)**2 + 0.5 * (x / sq)**2 + np.log(sq)
w = np.exp(lw - lw.max()); wn = w / w.sum()        # stable normalized weights
est_mu, ess = (wn * x).sum(), 1.0 / (wn**2).sum()
print(f"true={mu_p:.1f}  est={est_mu:.3f}  ESS={ess:.1f}/{N} ({ess/N:.3f})")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>MacKay&rsquo;s Slice Sampling: Self-Sizing Steps With Zero Global Envelope</h2>
  <p>
    Rejection and importance sampling both struggle because they demand a <em>global</em>
    proposal $q(x)$ that covers the entire target before you take a single draw. In Ch.&nbsp;29.7
    of <em>Information Theory, Inference, and Learning Algorithms</em>, David MacKay champions
    a remarkably clean local escape hatch: <strong>slice sampling</strong>.
  </p>
  <p>
    From your current point $x_t$, draw a random vertical slice height
    $y \sim \mathrm{Unif}(0, \tilde{p}(x_t))$ under the curve. Place a horizontal bracket
    $[L, R]$ of initial width $w$ around $x_t$ and <strong>step outward</strong> until both
    ends sit below $y$. Then draw $x'$ uniformly inside $[L, R]$: if $\tilde{p}(x') \ge y$,
    accept $x_{t+1} = x'$; otherwise, shrink the bracket inward to $x'$ and try again. Click
    <strong>Step +1 Move</strong> below to watch one self-sizing slice step unfold:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Slice Sampling &mdash; Vertical Lift, Stepping-Out Bracket &amp; Shrinkage</span>
      <div class="viz-presets" role="group" aria-label="Slice sampling target presets">
        <button type="button" class="pill slc-preset" data-preset="bimodal" aria-pressed="true">Bimodal Peaks</button>
        <button type="button" class="pill slc-preset" data-preset="skewed" aria-pressed="false">Skewed Funnel</button>
        <button type="button" class="pill slc-preset" data-preset="needle" aria-pressed="false">Narrow Needle</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-slice" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel slice sampling visualization showing an unnormalized target curve with the vertical slice height y, stepped-out horizontal bracket L to R, shrunk rejected probes, and accepted hop x_t to x_{t+1} on the left, paired with the running histogram of collected samples matching the exact normalized density on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="slice-height"><span class="swatch" id="sw-slc-y"></span>Slice height $y \sim \mathrm{Unif}(0, \tilde{p}(x_t))$</span>
        <span class="legend-item" data-hl="slice-bracket"><span class="swatch" id="sw-slc-lr"></span>Bracket $[L, R]$ &amp; shrunk probes</span>
        <span class="legend-item" data-hl="slice-hist"><span class="swatch" id="sw-slc-hist"></span>Collected samples vs. exact $p(x)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="slc-step-btn">Step +1 Move</button>
        <button type="button" class="btn-secondary" id="slc-run100-btn">+100 Steps</button>
        <button type="button" class="btn-secondary" id="slc-play-btn" aria-pressed="false">Play</button>
        <button type="button" class="btn-secondary" id="slc-reset-btn">Reset</button>
      </div>
      <div class="viz-readout" id="slc-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="slice-bracket">
        <div class="control-label">
          <span>Initial bracket width $w$ (auto-adapts!)</span>
          <span class="control-val" id="val-slc-w">1.5</span>
        </div>
        <input id="slc-width" type="range" min="0.3" max="4.0" step="0.1" value="1.5" />
      </div>
    </div>
    <div class="eq-bridge" id="slc-eq"></div>
  </div>

  $$\hl{slice-height}{amber}{y \sim \mathrm{Unif}\bigl(0, \tilde{p}(x_t)\bigr)}, \qquad \hl{slice-bracket}{purple}{x_{t+1} \sim \mathrm{Unif}\bigl(\{x \in [L, R] : \tilde{p}(x) \ge y\}\bigr)}, \qquad \hl{slice-hist}{teal}{\hat{p}_T(x) \to p(x)}$$

  <div class="aha-box">
    <span class="aha-label">100% Accepted Moves &amp; Automatic Step Scaling</span>
    Switch between <strong>Bimodal Peaks</strong> and <strong>Narrow Needle</strong> without
    touching the width slider $w$: when $w$ is too narrow, stepping-out widens $[L, R]$
    automatically; when $w$ is too wide, shrinkage zooms straight onto the needle. Every
    move produces a new accepted state with zero global roof constant $c$. That local
    Markov-chain idea opens the door to
    <a href="#/topic/markov-chains-and-mixing">Markov Chains &amp; Mixing</a>, where
    Metropolis&ndash;Hastings and Hamiltonian Monte Carlo glide across thousands of
    coupled dimensions.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Minimal 1D stepping-out &amp; shrinkage slice sampler (9 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="shd-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="shd-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="shd-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(3); f &lt;- function(x) 0.65 * exp(-0.5 * ((x + 1.7) / 0.65)^2) + exp(-0.5 * ((x - 1.6) / 0.75)^2)
slice_step &lt;- function(x, w = 1.5) {
  y &lt;- runif(1, 0, f(x)); L &lt;- x - runif(1, 0, w); R &lt;- L + w
  while (f(L) &gt; y) L &lt;- L - w; while (f(R) &gt; y) R &lt;- R + w
  repeat {
    xp &lt;- runif(1, L, R); if (f(xp) &gt;= y) return(xp)
    if (xp &lt; x) L &lt;- xp else R &lt;- xp
  }
}
s &lt;- numeric(2000); x &lt;- 0; for (i in seq_along(s)) { x &lt;- slice_step(x); s[i] &lt;- x }
c(mean = round(mean(s), 3), sd = round(sd(s), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="shd-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
rng = np.random.default_rng(3)
f = lambda x: 0.65 * math.exp(-0.5 * ((x + 1.7) / 0.65)**2) + math.exp(-0.5 * ((x - 1.6) / 0.75)**2)
def slice_step(x, w=1.5):
    y = rng.uniform(0, f(x)); L = x - rng.uniform(0, w); R = L + w
    while f(L) &gt; y: L -= w
    while f(R) &gt; y: R += w
    while True:
        xp = rng.uniform(L, R)
        if f(xp) &gt;= y: return xp
        if xp &lt; x: L = xp
        else: R = xp
s = []; x = 0.0
for _ in range(2000): x = slice_step(x); s.append(x)
print(f"mean={np.mean(s):.3f}  sd={np.std(s):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>
  <p>
    Three quick checks on why direct Monte Carlo fails in high dimensions&mdash;and how slice
    sampling responds:
  </p>

  <div class="quiz-card" data-quiz-id="shd-q1" data-answer="c">
    <p class="quiz-q">
      1. In Rejection Sampling, suppose your Gaussian proposal is only <strong>10% wider</strong>
      than the target along every axis ($\sigma_q/\sigma_p = 1.10$). Roughly what fraction of
      darts survive at dimension $D = 50$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        About 91%, matching the 1D acceptance rate.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        About 45%, shrinking slowly like $1/\sqrt{D}$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Less than 1% ($1.10^{-50} \approx 0.85\%$) because volume ratios multiply exponentially.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="shd-q2" data-answer="b">
    <p class="quiz-q">
      2. You draw $N = 1{,}000$ particles in Importance Sampling, and after normalizing, a
      single lucky particle holds weight $\bar{w}_{(1)} = 0.90$ while the remaining 999 split
      $0.10$. Roughly what is your Effective Sample Size ($\mathrm{ESS}$)?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Close to $900$, because almost all particles were retained.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Barely above $1$ ($\approx 1.23$), because one particle dominates $\sum \bar{w}_i^2$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Exactly $100$, one tenth of $N$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="shd-q3" data-answer="a">
    <p class="quiz-q">
      3. Why does MacKay&rsquo;s 1D slice sampler avoid the global roof constant $c$ required
      by rejection sampling?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It slices horizontally at $y \sim \mathrm{Unif}(0, \tilde{p}(x_t))$ and adapts bracket $[L, R]$ locally around the current state.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It assumes the target distribution is always Gaussian.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It computes the exact normalizing integral $\int \tilde{p}(x)\,dx$ before starting.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
