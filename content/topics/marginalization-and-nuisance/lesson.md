<section class="prose">
  <h2><span class="sec-num">01</span>Plug-In Knife-Slice vs. True Marginalization</h2>
  <p>
    Almost every real model carries two kinds of unknowns: the <strong>signal $\theta$</strong>
    you care about and a <strong>nuisance parameter $\nu$</strong> you do not (like background
    noise, calibration drift, or a baseline offset). The tempting shortcut is to pick one
    best-guess value $\hat{\nu}$ and freeze it&mdash;slicing straight across the 2D posterior
    $p(\theta, \nu \mid D)$ like a knife.
  </p>
  <p>
    Whenever $\theta$ and $\nu$ are coupled along a tilted ridge (correlation $\rho \ne 0$),
    that rigid knife slice discards all uncertainty about $\nu$. As both E.&nbsp;T.&nbsp;Jaynes
    (<em>Probability Theory</em>, Ch.&nbsp;15) and David MacKay (<em>ITILA</em>, Ch.&nbsp;24)
    insist, the honest answer sums over <em>every</em> plausible $\nu$ by projecting the
    whole ridge downward onto $\theta$. Drag $\rho$ and the slice offset below to see the
    width collapse and bias:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Coupled Ridge &mdash; Plug-In Slice vs. Honest Marginal Projection</span>
      <div class="viz-presets" role="group" aria-label="Nuisance coupling presets">
        <button type="button" class="pill nuis-preset" data-preset="uncorr" aria-pressed="false">Uncorrelated (&rho;=0)</button>
        <button type="button" class="pill nuis-preset" data-preset="ridge" aria-pressed="true">Coupled Ridge (&rho;=0.80)</button>
        <button type="button" class="pill nuis-preset" data-preset="biased" aria-pressed="false">Biased Plug-In</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-nuis" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel nuisance parameter visualization showing 2D posterior contours over signal theta and nuisance nu with a horizontal plug-in slice line on the left, paired with the narrow conditional slice versus the true wide marginal projection on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="plugin-slice"><span class="swatch" id="sw-nuis-plug"></span>Plug-in slice $p(\theta \mid \nu = \hat{\nu}, D)$</span>
        <span class="legend-item" data-hl="marginal-proj"><span class="swatch" id="sw-nuis-marg"></span>Marginal $p(\theta \mid D) = \int p(\theta, \nu \mid D)\,d\nu$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="nuis-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="plugin-slice">
        <div class="control-label">
          <span>Ridge coupling $\rho$</span>
          <span class="control-val" id="val-nuis-rho">0.80</span>
        </div>
        <input id="sl-nuis-rho" type="range" min="-0.92" max="0.92" step="0.02" value="0.80" />
      </div>
      <div class="control-item" data-hl="plugin-slice">
        <div class="control-label">
          <span>Plug-in error $\hat{\nu} - \mu_\nu$</span>
          <span class="control-val" id="val-nuis-off">0.00</span>
        </div>
        <input id="sl-nuis-off" type="range" min="-2.0" max="2.0" step="0.05" value="0.0" />
      </div>
    </div>
    <div class="eq-bridge" id="nuis-eq"></div>
  </div>

  $$\hl{marginal-proj}{teal}{p(\theta \mid D) = \int p(\theta, \nu \mid D)\,d\nu}, \qquad \hl{plugin-slice}{amber}{\mathrm{SD}(\theta \mid \nu = \hat{\nu}, D) = \sigma_\theta\sqrt{1 - \rho^2}}$$

  <div class="aha-box">
    <span class="aha-label">Freezing a Coupled Nuisance Shrinks Your Error Bars by $\sqrt{1 - \rho^2}$</span>
    At $\rho = 0.80$, the plug-in slice shrinks your standard deviation to
    $\sqrt{1 - 0.80^2} = 0.60\times$ the true marginal width&mdash;you claim $40\%$ less
    uncertainty purely by pretending $\nu$ is known! And if $\hat{\nu}$ is off by even one
    standard deviation (click <strong>Biased Plug-In</strong>), the amber curve shifts off
    the true mean by $\rho\,\hat{\nu}$ while bragging about narrow error bars.
    Marginalization projects the entire tilted ridge, capturing both its full width and
    honest center.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Plug-in conditional slice vs. marginal width (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mn-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mn-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mn-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(1); rho &lt;- 0.80; nu_hat &lt;- 1.0
z1 &lt;- rnorm(50000); nu &lt;- rnorm(50000)
theta &lt;- rho * nu + sqrt(1 - rho^2) * z1          # marginal theta ~ N(0, 1)
cond_mean &lt;- rho * nu_hat                         # conditional E[theta | nu_hat]
cond_sd   &lt;- sqrt(1 - rho^2)                      # shrunk slice SD = 0.60
c(marg_sd = round(sd(theta), 3), cond_mean = cond_mean, cond_sd = round(cond_sd, 3),
  shrink = round(cond_sd / sd(theta), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mn-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(1); rho, nu_hat = 0.80, 1.0
z1, nu = rng.standard_normal(50_000), rng.standard_normal(50_000)
theta = rho * nu + np.sqrt(1 - rho**2) * z1       # marginal theta ~ N(0, 1)
cond_mean, cond_sd = rho * nu_hat, np.sqrt(1 - rho**2)
print(f"marg_sd={theta.std():.3f}  cond_mean={cond_mean:.2f}  cond_sd={cond_sd:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>How Integrating Out Unknown $\sigma$ Births Student-$t$</h2>
  <p>
    The most famous example of marginalization happens whenever you estimate a mean $\mu$
    from $n$ Gaussian measurements with <em>unknown</em> noise scale $\sigma$. Using the
    scale-invariant Jeffreys/Jaynes prior $p(\sigma) \propto 1/\sigma$ from
    <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating</a>, the joint
    posterior over $(\mu, \sigma)$ forms a flaring <strong>funnel</strong>:
    $$p(\mu, \sigma \mid D) \propto \sigma^{-(n+1)}\exp\!\left(-\frac{(n - 1)s^2 + n(\mu - \bar{x})^2}{2\sigma^2}\right)$$
    where $\bar{x}$ is the sample mean and $s$ is the sample standard deviation (here
    centered at $\bar{x} = 0$, $s = 1$). Large plausible values of $\sigma$ spread $\mu$
    wide across the top of the funnel. Integrate vertically over all $\sigma > 0$ and a
    Gaussian mixture of widths emerges&mdash;exact <strong>Student-$t_{n-1}$</strong>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Joint $(\mu, \sigma)$ Funnel &rarr; Heavy-Tailed Student-$t_{n-1}$</span>
      <div class="viz-presets" role="group" aria-label="Sample size presets">
        <button type="button" class="pill tb-preset" data-n="3" aria-pressed="false">Tiny (n=3)</button>
        <button type="button" class="pill tb-preset" data-n="6" aria-pressed="true">Small (n=6)</button>
        <button type="button" class="pill tb-preset" data-n="30" aria-pressed="false">Large (n=30)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-tbirth" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel visualization showing the joint posterior funnel over mu and unknown sigma with horizontal slice chords on the left, paired with the marginalized heavy-tailed Student-t density versus the narrow plug-in Gaussian on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="sigma-funnel"><span class="swatch" id="sw-tb-funnel"></span>Joint $(\mu, \sigma)$ funnel &amp; $\sigma$ slices</span>
        <span class="legend-item" data-hl="t-marginal"><span class="swatch" id="sw-tb-t"></span>Marginal Student-$t_{n-1}$</span>
        <span class="legend-item"><span class="swatch" id="sw-tb-g"></span>Plug-in $\mathcal{N}(0, s^2/n)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="tb-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="t-marginal">
        <div class="control-label">
          <span>Sample size $n$ ($\nu = n - 1$ df)</span>
          <span class="control-val" id="val-tb-n">n = 6 (df = 5)</span>
        </div>
        <input id="sl-tb-n" type="range" min="2" max="40" step="1" value="6" />
      </div>
    </div>
    <div class="eq-bridge" id="tb-eq"></div>
  </div>

  $$\hl{t-marginal}{teal}{p(\mu \mid D) = \int_0^\infty \hl{sigma-funnel}{purple}{p(\mu, \sigma \mid D)}\,d\sigma} \;\propto\; \left(1 + \frac{n(\mu - \bar{x})^2}{(n - 1)s^2}\right)^{-n/2}$$

  <div class="aha-box">
    <span class="aha-label">Heavy Tails Come From Summing Fat Slices of the Funnel</span>
    At <strong>Tiny (n=3)</strong>, the upper funnel stays wide because two degrees of
    freedom barely pin down $\sigma$. Summing those wide upper Gaussian slices lifts the
    tails dramatically&mdash;expanding the 95% interval from the plug-in Gaussian&rsquo;s
    $\pm 1.96\,s/\sqrt{n}$ all the way out to $\pm 4.30\,s/\sqrt{n}$! Drag $n$ up to 30
    and the funnel pinches tightly around $\sigma \approx s$, so Student-$t$ quietly
    collapses onto the Gaussian bell from
    <a href="#/topic/interval-rainstorms-and-shuffles">Intervals &amp; Shuffles</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify Student-t emerges by integrating out σ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mn-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mn-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mn-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>n &lt;- 6; s &lt;- 1.0; df &lt;- n - 1
sig &lt;- seq(0.15, 6.0, length.out = 400); dsig &lt;- sig[2] - sig[1]
w_sig &lt;- sig^(-n) * exp(-df * s^2 / (2 * sig^2))   # marginal p(sigma | D)
w_sig &lt;- w_sig / sum(w_sig * dsig)
t_grid &lt;- 2.0                                      # compare at t = 2.0
mix_pdf &lt;- sum(dnorm(t_grid, 0, sig / s) * w_sig) * dsig
c(num_int = round(mix_pdf, 4), exact_t = round(dt(t_grid, df), 4),
  exact_norm = round(dnorm(t_grid), 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mn-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
n, s = 6, 1.0; df = n - 1
sig = np.linspace(0.15, 6.0, 400); dsig = sig[1] - sig[0]
w = sig**(-n) * np.exp(-df * s**2 / (2 * sig**2)); w /= (w.sum() * dsig)
z = 2.0
mix = np.sum(np.exp(-0.5 * (z / sig)**2) / (np.sqrt(2 * np.pi) * sig) * w) * dsig
t_exact = math.gamma(n/2) / (math.sqrt(df * math.pi) * math.gamma(df/2)) * (1 + z**2/df)**(-n/2)
print(f"num_int={mix:.4f}  exact_t={t_exact:.4f}  norm={math.exp(-0.5*z**2)/math.sqrt(2*math.pi):.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>The Neyman&ndash;Scott Trap: When Plug-In MLE Stays 50% Biased Forever</h2>
  <p>
    Plug-in maximization doesn&rsquo;t just underestimate uncertainty&mdash;when the number of
    nuisance parameters grows with the dataset, it breaks consistency outright. In the
    classic <strong>Neyman&ndash;Scott paradox</strong>, you observe $K$ separate groups with
    $m$ measurements each: every group has its own unknown nuisance mean $\mu_k$, while all
    groups share one true noise variance $\sigma^2 = 1.0$.
  </p>
  <p>
    Maximizing jointly over $(\mu_1, \dots, \mu_K, \sigma^2)$ plugs in each group&rsquo;s
    sample mean $\bar{x}_k$, dividing the sum of squared residuals by $Km$ instead of
    $K(m - 1)$. Integrating out every $\mu_k$ (Bayesian marginalization, or REML) automatically
    recovers the exact $K(m - 1)$ denominator. Compare 400 simulated datasets below:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Neyman&ndash;Scott Paradox &mdash; Plug-In MLE vs. Marginalized Variance</span>
      <div class="viz-presets" role="group" aria-label="Neyman-Scott presets">
        <button type="button" class="pill ns-preset" data-preset="pairs" aria-pressed="true">Pairs (m=2, K=50)</button>
        <button type="button" class="pill ns-preset" data-preset="quads" aria-pressed="false">Quads (m=4, K=30)</button>
        <button type="button" class="pill ns-preset" data-preset="dense" aria-pressed="false">Dense (m=10, K=20)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ns" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel Neyman-Scott visualization comparing histograms of biased plug-in MLE variance estimates against unbiased marginalized REML variance estimates centered on true sigma squared equals 1 on the left, paired with the asymptotic limit curve (m-1)/m over group size m on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="mle-bias"><span class="swatch" id="sw-ns-mle"></span>Plug-in MLE $\hat{\sigma}^2_{\mathrm{MLE}}$ (divisor $Km$)</span>
        <span class="legend-item" data-hl="marg-unbiased"><span class="swatch" id="sw-ns-marg"></span>Marginal / REML $\hat{\sigma}^2_{\mathrm{marg}}$ (divisor $K(m-1)$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="ns-reroll-btn">Resample 400 Worlds</button>
      </div>
      <div class="viz-readout" id="ns-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="mle-bias">
        <div class="control-label">
          <span>Observations per group $m$</span>
          <span class="control-val" id="val-ns-m">m = 2</span>
        </div>
        <input id="sl-ns-m" type="range" min="2" max="12" step="1" value="2" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Number of groups $K$</span>
          <span class="control-val" id="val-ns-k">K = 50</span>
        </div>
        <input id="sl-ns-k" type="range" min="5" max="100" step="5" value="50" />
      </div>
    </div>
    <div class="eq-bridge" id="ns-eq"></div>
  </div>

  $$\hl{mle-bias}{crimson}{\hat{\sigma}^2_{\mathrm{MLE}} = \frac{1}{Km}\sum_{k=1}^K\sum_{j=1}^m (x_{kj} - \bar{x}_k)^2 \;\xrightarrow{K\to\infty}\; \frac{m - 1}{m}\,\sigma^2}, \qquad \hl{marg-unbiased}{teal}{\hat{\sigma}^2_{\mathrm{marg}} = \frac{1}{K(m - 1)}\sum_{k=1}^K\sum_{j=1}^m (x_{kj} - \bar{x}_k)^2 \;\to\; \sigma^2}$$

  <div class="aha-box">
    <span class="aha-label">More Data Makes the Plug-In Trap <em>More</em> Confidently Wrong</span>
    On <strong>Pairs (m=2, K=50)</strong>, crank $K$ up from $10$ to $100$: the crimson
    plug-in MLE histogram tightens razor-sharp around <strong>0.50</strong>&mdash;half the
    true variance $\sigma^2 = 1.00$! Adding more pairs never rescues it, because each new
    pair smuggles in one new nuisance mean $\mu_k$. Integrating out every $\mu_k$ locks
    the teal distribution squarely on $1.00$ for <em>every</em> $m \ge 2$.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify Neyman&ndash;Scott 50% MLE bias vs. REML (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mn-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mn-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mn-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); K &lt;- 500; m &lt;- 2                     # 500 paired groups, true sigma^2 = 1
mu_k &lt;- rnorm(K, 0, 5)                             # arbitrary nuisance means
x &lt;- matrix(rnorm(K * m, rep(mu_k, m), 1), nrow = K)
ssw &lt;- sum((x - rowMeans(x))^2)                    # within-group squared error
mle  &lt;- ssw / (K * m)                              # biased toward (m-1)/m = 0.50!
reml &lt;- ssw / (K * (m - 1))                        # unbiased toward 1.00!
c(MLE = round(mle, 3), REML = round(reml, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mn-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); K, m = 500, 2
mu_k = rng.normal(0, 5, size=(K, 1))
x = mu_k + rng.standard_normal((K, m))
ssw = ((x - x.mean(axis=1, keepdims=True))**2).sum()
print(f"MLE={ssw/(K*m):.3f} (limit {(m-1)/m:.2f})  REML={ssw/(K*(m-1)):.3f} (true 1.00)")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>
  <p>
    Three quick checks separating plug-in shortcuts from honest marginalization:
  </p>

  <div class="quiz-card" data-quiz-id="mn-q1" data-answer="b">
    <p class="quiz-q">
      1. Signal $\theta$ and nuisance $\nu$ share correlation $\rho = 0.80$ inside a 2D
      Gaussian posterior. How wide is the plug-in slice $p(\theta \mid \nu = \hat{\nu}, D)$
      compared to the true marginal $p(\theta \mid D)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The exact same width, because $\hat{\nu}$ sits at the peak.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Only $60\%$ as wide ($\sqrt{1 - 0.80^2} = 0.60$), hiding nuisance uncertainty.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Wider by a factor of $1 / \sqrt{1 - 0.80^2}$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="mn-q2" data-answer="c">
    <p class="quiz-q">
      2. Why does the marginal posterior $p(\mu \mid D)$ have heavier tails than a Normal
      bell when sample size $n$ is small?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because the sample mean $\bar{x}$ stops obeying linearity at small $n$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because Jeffreys&rsquo; prior puts infinite mass at $\mu = \pm \infty$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because integrating over unknown $\sigma$ mixes narrow low-$\sigma$ bells with wide high-$\sigma$ bells from the upper funnel.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="mn-q3" data-answer="a">
    <p class="quiz-q">
      3. In the Neyman&ndash;Scott paired problem ($m = 2$ per group), what happens to the
      plug-in MLE $\hat{\sigma}^2_{\mathrm{MLE}}$ as the number of pairs $K \to \infty$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It concentrates tightly around $\frac{1}{2}\sigma^2$, staying 50% biased forever.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It converges to the true $\sigma^2$ once $K > 100$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It diverges toward $+\infty$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
