<section class="prose">
  <h2><span class="sec-num">01</span>MacKay&rsquo;s Bent Coin: Exact Marginal Likelihood Over $k = 0 \dots N$</h2>
  <p>
    You flip a coin $N$ times and observe $k$ Heads. Is it a <strong>fair coin</strong>
    ($H_0$: $p = 0.5$ fixed) or a <strong>bent coin</strong> ($H_1$: unknown bias
    $p \sim \mathrm{Beta}(a, a)$, flat when $a = 1$)? In
    <em>Information Theory, Inference, and Learning Algorithms</em> (Ch.&nbsp;3 &amp; 28),
    David MacKay compares models by their exact <strong>predictive probability</strong> of
    the observed data, $\mathbb{P}(k \mid H)$: the exact normalizing constant from
    <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating</a>.
  </p>
  <p>
    Because every model must spend a fixed probability budget summing to 1 across all
    possible counts $k = 0, \dots, N$, the fair coin stacks all its mass sharply around
    $N/2$, while the bent coin spreads its budget thin across every outcome ($1/(N+1)$ when
    $a = 1$). Toggle the presets below to watch fairness actively <em>win</em> on
    <strong>5/10</strong> and lose decisively on <strong>155/250</strong>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Bent Coin &mdash; Predictive Budgets &amp; Exact Bayes Factor ($E_{\mathrm{dB}}$)</span>
      <div class="viz-presets" role="group" aria-label="Bent coin presets">
        <button type="button" class="pill bent-preset" data-preset="fair" aria-pressed="true">Fair (5/10)</button>
        <button type="button" class="pill bent-preset" data-preset="border" aria-pressed="false">Borderline (140/250)</button>
        <button type="button" class="pill bent-preset" data-preset="bent" aria-pressed="false">Clearly Bent (155/250)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bent" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel bent coin model comparison showing predictive probability distributions for fair H0 and bent H1 across outcomes k on the left, paired with the exact decibel Bayes factor curve showing where fairness beats bias on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="h0-pred"><span class="swatch" id="sw-bent-h0"></span>Fair coin $\mathbb{P}(k \mid H_0)$</span>
        <span class="legend-item" data-hl="h1-pred"><span class="swatch" id="sw-bent-h1"></span>Bent coin $\mathbb{P}(k \mid H_1)$</span>
        <span class="legend-item" data-hl="bf-db"><span class="swatch" id="sw-bent-bf"></span>Evidence $E_{\mathrm{dB}} = 10\log_{10}\mathrm{BF}_{10}$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bent-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Flips $N$</span>
          <span class="control-val" id="val-bent-n">N = 10</span>
        </div>
        <input id="sl-bent-n" type="range" min="10" max="250" step="5" value="10" />
      </div>
      <div class="control-item" data-hl="bf-db">
        <div class="control-label">
          <span>Observed Heads $k$</span>
          <span class="control-val" id="val-bent-k">k = 5</span>
        </div>
        <input id="sl-bent-k" type="range" min="0" max="250" step="1" value="5" />
      </div>
      <div class="control-item" data-hl="h1-pred">
        <div class="control-label">
          <span>Prior concentration $\mathrm{Beta}(a, a)$</span>
          <span class="control-val" id="val-bent-a">a = 1.0</span>
        </div>
        <input id="sl-bent-a" type="range" min="0.5" max="5.0" step="0.5" value="1.0" />
      </div>
    </div>
    <div class="eq-bridge" id="bent-eq"></div>
  </div>

  $$\hl{bf-db}{teal}{\mathrm{BF}_{10}(k) = \frac{\hl{h1-pred}{amber}{\mathbb{P}(k \mid H_1)}}{\hl{h0-pred}{blue}{\mathbb{P}(k \mid H_0)}}}, \qquad E_{\mathrm{dB}}(k) = 10\log_{10}\mathrm{BF}_{10}(k)$$

  <div class="aha-box">
    <span class="aha-label">A Model Can Win Simply by Refusing to Hedge</span>
    At <strong>Fair (5/10)</strong>, the fair coin gives $5$ Heads probability
    <strong>0.246</strong> while the flat bent coin spreads $1/11 = \mathbf{0.091}$ across
    every count&mdash;so the Bayes factor $\mathrm{BF}_{10} = 0.37$ ($-4.3\text{ dB}$)
    actively favors <strong>fairness</strong> by nearly 3-to-1! Move to
    <strong>Clearly Bent (155/250)</strong> and $H_0$ collapses into its far wing, handing
    $H_1$ a decisive victory ($+20.4\text{ dB}$). This is the exact discrete twin to the
    polynomial Occam&rsquo;s razor in
    <a href="#/topic/bias-variance-tradeoff">Bias&ndash;Variance Tradeoff</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact bent-coin Bayes factor in decibels (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bmc-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bmc-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bmc-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>log_bf10 &lt;- function(k, N, a = 1) {
  lp0 &lt;- dbinom(k, N, 0.5, log = TRUE)
  lp1 &lt;- lchoose(N, k) + lbeta(k + a, N - k + a) - lbeta(a, a)
  lp1 - lp0
}
cases &lt;- data.frame(k = c(5, 140, 155), N = c(10, 250, 250))
cases$BF10 &lt;- round(exp(mapply(log_bf10, cases$k, cases$N)), 2)
cases$dB   &lt;- round(10 * log10(cases$BF10), 1); print(cases)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bmc-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
def bf10_db(k, N, a=1.0):
    lp0 = math.lgamma(N+1) - math.lgamma(k+1) - math.lgamma(N-k+1) - N * math.log(2)
    lp1 = (math.lgamma(N+1) - math.lgamma(k+1) - math.lgamma(N-k+1)
           + math.lgamma(k+a) + math.lgamma(N-k+a) - math.lgamma(N+2*a)
           - (2*math.lgamma(a) - math.lgamma(2*a)))
    return (lp1 - lp0) / math.log(10) * 10
for k, N in ((5, 10), (140, 250), (155, 250)):
    print(f"{k}/{N}: {bf10_db(k, N):+.1f} dB (BF10={10**(bf10_db(k,N)/10):.2f})")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>MacKay&rsquo;s Occam Factor: Best-Fit Height &times; Volume Ratio</h2>
  <p>
    How does marginal likelihood penalize a flexible model automatically without counting
    parameters by hand? MacKay decomposes $\mathbb{P}(D \mid H_1)$ into two transparent
    factors: how well the best parameter fits the data ($\mathbb{P}(D \mid \theta^*, H_1)$),
    multiplied by the <strong>Occam factor</strong>&mdash;the fraction of the prior volume
    that survives after seeing the data ($\sigma_{\mathrm{post}} / \sigma_0$ in 1D).
  </p>
  <p>
    For a Gaussian prior $\theta \sim \mathcal{N}(0, \sigma_0^2)$ and summary measurement
    $\hat{\theta} \mid \theta \sim \mathcal{N}(\theta, \sigma_D^2)$, this decomposition is
    exact. Click <strong>Over-Wide Trap ($\sigma_0 = 8$)</strong> below and watch the
    crimson Occam penalty drag net evidence below the simple null $H_0$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Occam Factor &mdash; Best-Fit Gain vs. Prior-to-Posterior Shrinkage</span>
      <div class="viz-presets" role="group" aria-label="Occam factor presets">
        <button type="button" class="pill occ-preset" data-preset="cal" aria-pressed="true">Calibrated Prior</button>
        <button type="button" class="pill occ-preset" data-preset="wide" aria-pressed="false">Over-Wide Trap (&sigma;&#8320;=8)</button>
        <button type="button" class="pill occ-preset" data-preset="miss" aria-pressed="false">Tight Miss</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-occam" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel Occam factor visualization comparing wide prior versus narrow posterior volume brackets on the left, paired with a log-evidence decomposition bar chart adding best-fit likelihood gain and negative Occam shrinkage penalty against H0 on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="best-fit"><span class="swatch" id="sw-occ-fit"></span>Best-fit likelihood $\log \mathbb{P}(D \mid \theta^*)$</span>
        <span class="legend-item" data-hl="occam-vol"><span class="swatch" id="sw-occ-vol"></span>Occam shrinkage $\sigma_{\mathrm{post}}/\sigma_0$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="occ-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="occam-vol">
        <div class="control-label">
          <span>Prior width $\sigma_0$</span>
          <span class="control-val" id="val-occ-s0">1.5</span>
        </div>
        <input id="sl-occ-s0" type="range" min="0.5" max="10.0" step="0.1" value="1.5" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Data noise $\sigma_D$</span>
          <span class="control-val" id="val-occ-sd">0.45</span>
        </div>
        <input id="sl-occ-sd" type="range" min="0.15" max="1.50" step="0.05" value="0.45" />
      </div>
      <div class="control-item" data-hl="best-fit">
        <div class="control-label">
          <span>Observed shift $\hat{\theta}$</span>
          <span class="control-val" id="val-occ-th">1.10</span>
        </div>
        <input id="sl-occ-th" type="range" min="0.0" max="3.0" step="0.05" value="1.10" />
      </div>
    </div>
    <div class="eq-bridge" id="occ-eq"></div>
  </div>

  $$\log\mathbb{P}(D \mid H_1) \;=\; \underbrace{\hl{best-fit}{blue}{\log p(\hat{\theta} \mid \theta_{\mathrm{post}}, \sigma_D)}}_{\text{fit gain}} \;+\; \underbrace{\hl{occam-vol}{crimson}{\log\!\left(\frac{\sigma_{\mathrm{post}}}{\sigma_0}\right) - \frac{\theta_{\mathrm{post}}^2}{2\sigma_0^2}}}_{\text{Occam factor } (< \,0)}$$

  <div class="aha-box">
    <span class="aha-label">Wasting Prior Width Taxes Every Extra Order of Magnitude</span>
    Making your prior $10\times$ wider than necessary forces the posterior to crush down
    $10\times$ harder to explain the same data&mdash;costing a $-10\text{ dB}$ Occam tax
    ($\log 0.1 = -2.30$ nats)! That is the exact geometric engine behind the
    Jeffreys&ndash;Lindley prior-width warning in
    <a href="#/topic/ab-testing-and-power">A/B Testing &amp; Power</a>: Bayes factors
    always reward <em>domain-calibrated</em> priors rather than blindly flat ones.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact Normal&ndash;Normal evidence vs. Occam factor (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bmc-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bmc-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bmc-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>th_hat &lt;- 1.10; s_D &lt;- 0.45
occ_log_bf &lt;- function(s0) {
  ev1 &lt;- dnorm(th_hat, 0, sqrt(s0^2 + s_D^2), log = TRUE)
  ev0 &lt;- dnorm(th_hat, 0, s_D, log = TRUE)
  c(s0 = s0, log_BF = round(ev1 - ev0, 3), dB = round(10 * (ev1 - ev0) / log(10), 1))
}
t(sapply(c(1.5, 4.0, 8.0), occ_log_bf))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bmc-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
th_hat, s_D = 1.10, 0.45
lpdf = lambda x, s: -0.5 * math.log(2 * math.pi * s**2) - 0.5 * (x / s)**2
ev0 = lpdf(th_hat, s_D)
for s0 in (1.5, 4.0, 8.0):
    lbf = lpdf(th_hat, math.hypot(s0, s_D)) - ev0
    print(f"s0={s0:3.1f}  log_BF={lbf:+.3f}  dB={10*lbf/math.log(10):+.1f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>MacKay&rsquo;s Laplace Approximation &amp; Where Quadratic Bells Break</h2>
  <p>
    Outside tidy conjugate pairs, the evidence integral $Z = \int \tilde{p}(\theta)\,d\theta$
    rarely has a closed form. In <em>ITILA</em> (Ch.&nbsp;27), MacKay&rsquo;s workhorse
    shortcut is <strong>Laplace&rsquo;s method</strong>: locate the peak $\theta^*$, measure
    its downward curvature $A = -\frac{d^2}{d\theta^2}\log \tilde{p}(\theta^*)$ (the exact
    observed Fisher precision from
    <a href="#/topic/fisher-information-cramer-rao">Fisher Information</a>), and replace the
    entire curve with the matching Gaussian bell
    $\tilde{p}(\theta^*)\exp\!\bigl(-\tfrac{1}{2}A(\theta - \theta^*)^2\bigr)$.
  </p>
  <p>
    That bell integrates instantly to $Z_{\mathrm{Lap}} = \tilde{p}(\theta^*)\sqrt{2\pi / A}$.
    Switch to <strong>Skewed Boundary</strong> or <strong>Hidden Second Mode</strong> below
    and drag the distortion slider upward to watch the quadratic bell miss real mass:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Laplace&rsquo;s Method &mdash; Exact Integral vs. Fitted Gaussian Bell</span>
      <div class="viz-presets" role="group" aria-label="Laplace approximation presets">
        <button type="button" class="pill lap-preset" data-preset="clean" aria-pressed="true">Clean Peak</button>
        <button type="button" class="pill lap-preset" data-preset="skew" aria-pressed="false">Skewed Boundary</button>
        <button type="button" class="pill lap-preset" data-preset="bimodal" aria-pressed="false">Hidden Second Mode</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-laplace" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel Laplace approximation visualization comparing the unnormalized target curve against the peak-fitted Gaussian bell on the left, paired with exact numerical integral versus Laplace integral bars and signed percentage error on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="exact-int"><span class="swatch" id="sw-lap-ex"></span>Exact target $\tilde{p}(\theta)$ &amp; integral $Z_{\mathrm{exact}}$</span>
        <span class="legend-item" data-hl="laplace-bell"><span class="swatch" id="sw-lap-lp"></span>Laplace bell &amp; $Z_{\mathrm{Lap}}$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="lap-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Skew / 2nd-mode strength</span>
          <span class="control-val" id="val-lap-sev">0.00</span>
        </div>
        <input id="sl-lap-sev" type="range" min="0.0" max="1.0" step="0.02" value="0.0" />
      </div>
    </div>
    <div class="eq-bridge" id="lap-eq"></div>
  </div>

  $$\hl{exact-int}{teal}{Z_{\mathrm{exact}} = \int \tilde{p}(\theta)\,d\theta} \;\approx\; \hl{laplace-bell}{amber}{Z_{\mathrm{Lap}} = \tilde{p}(\theta^*)\sqrt{\frac{2\pi}{A}}}, \qquad A = -\left.\frac{d^2}{d\theta^2}\log \tilde{p}(\theta)\right|_{\theta^*}$$

  <div class="aha-box">
    <span class="aha-label">Local Curvature Is Blind to Distant Modes &amp; Heavy Tails</span>
    On <strong>Clean Peak</strong>, Laplace nails the integral within a fraction of a
    percent. On <strong>Hidden Second Mode</strong>, however, the local Hessian $A$ at the
    taller peak never sees the second hill across the valley&mdash;undercounting the true
    evidence by nearly <strong>40%</strong>! Always check for skewness, boundary walls, or
    multimodality before trusting a single-peak quadratic approximation.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact integral vs. Laplace Gaussian area (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bmc-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bmc-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bmc-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>f &lt;- function(x) exp(-0.5 * ((x + 1.2) / 0.6)^2) + 0.75 * exp(-0.5 * ((x - 1.5) / 0.6)^2)
th &lt;- seq(-4, 4, length.out = 2000); dx &lt;- th[2] - th[1]
z_ex &lt;- sum(f(th)) * dx
x0 &lt;- th[which.max(f(th))]; h &lt;- 1e-3
A &lt;- -(log(f(x0 + h)) - 2 * log(f(x0)) + log(f(x0 - h))) / h^2
z_lap &lt;- f(x0) * sqrt(2 * pi / A)
c(exact = round(z_ex, 3), laplace = round(z_lap, 3), err_pct = round(100 * (z_lap/z_ex - 1), 1))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bmc-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
f = lambda x: np.exp(-0.5 * ((x + 1.2) / 0.6)**2) + 0.75 * np.exp(-0.5 * ((x - 1.5) / 0.6)**2)
th = np.linspace(-4, 4, 2000); vals = f(th)
z_ex = np.trapezoid(vals, th) if hasattr(np, "trapezoid") else np.trapz(vals, th)
x0, h = th[np.argmax(vals)], 1e-3
A = -(math.log(float(f(x0+h))) - 2*math.log(float(f(x0))) + math.log(float(f(x0-h)))) / h**2
z_lap = float(f(x0)) * math.sqrt(2 * math.pi / A)
print(f"exact={z_ex:.3f}  laplace={z_lap:.3f}  err={100*(z_lap/z_ex-1):+.1f}%")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>
  <p>
    Three quick checks on marginal likelihood, Occam factors, and Laplace&rsquo;s method:
  </p>

  <div class="quiz-card" data-quiz-id="bmc-q1" data-answer="a">
    <p class="quiz-q">
      1. You observe exactly <strong>5 Heads in 10 flips</strong>. Which hypothesis wins
      MacKay&rsquo;s bent-coin Bayes factor comparing $H_0: p = 0.5$ against $H_1: p \sim \mathrm{Unif}(0, 1)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Fair $H_0$ wins ($\mathbb{P}(5 \mid H_0) = 0.246$ vs. $1/11 = 0.091$, nearly 3-to-1).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        They tie exactly at $\mathrm{BF}_{10} = 1.0$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Bent $H_1$ wins because it includes $p = 0.5$ inside its prior.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="bmc-q2" data-answer="b">
    <p class="quiz-q">
      2. Keeping the data $\hat{\theta} = 1.10, \sigma_D = 0.45$ fixed, you widen the prior
      on $H_1$ from $\sigma_0 = 1.5$ to $\sigma_0 = 8.0$. What happens to the Bayes factor $\mathrm{BF}_{10}$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It climbs higher because $H_1$ becomes less biased.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It drops sharply because the Occam shrinkage factor $\sigma_{\mathrm{post}}/\sigma_0$ taxes the wasted prior width.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It stays completely unchanged because $\hat{\theta}$ didn&rsquo;t move.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="bmc-q3" data-answer="c">
    <p class="quiz-q">
      3. When does Laplace&rsquo;s evidence approximation $Z_{\mathrm{Lap}} = \tilde{p}(\theta^*)\sqrt{2\pi / A}$
      most severely <strong>underestimate</strong> the true integral $Z_{\mathrm{exact}}$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        When the posterior is a perfectly symmetric Gaussian.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        When sample size $n$ is very large.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        When a large second mode sits far from the primary peak $\theta^*$, invisible to the local Hessian $A$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
