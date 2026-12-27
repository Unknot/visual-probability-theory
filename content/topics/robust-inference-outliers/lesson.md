<section class="prose">
  <h2><span class="sec-num">01</span>One Wild Outlier: Gaussian vs. Redescending Student-$t$ Likelihood</h2>
  <p>
    In <a href="#/topic/expectation-balance-beam">Expectation as a Balance Beam</a>, a single
    distant pebble pulled the sample mean wildly off center. The exact same fragility haunts
    a <strong>Gaussian likelihood</strong>: because its negative log-likelihood grows
    quadratically ($(x_i - \mu)^2 / 2$), a single glitch $10\sigma$ away exerts $10\times$
    the pulling force of an ordinary observation&mdash;and never lets go.
  </p>
  <p>
    Swap the likelihood to a heavy-tailed <strong>Student-$t_\nu$</strong> (or Cauchy when
    $\nu = 1$, highlighted in Jaynes&rsquo; <em>Probability Theory</em>, Ch.&nbsp;21). Its
    penalty grows only <em>logarithmically</em> in the far tails, so once a point wanders
    too far from the crowd, its pulling force peaks and <strong>redescends back toward
    zero</strong>. Drag the wild observation $x_{\mathrm{out}}$ across the canvas below:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Gaussian vs. Student-$t_\nu$ &mdash; Posterior &amp; Redescending Influence</span>
      <div class="viz-presets" role="group" aria-label="Outlier position presets">
        <button type="button" class="pill r1-preset" data-out="0.5" aria-pressed="false">Clean (0.5)</button>
        <button type="button" class="pill r1-preset" data-out="4.0" aria-pressed="false">Moderate (+4.0)</button>
        <button type="button" class="pill r1-preset" data-out="10.0" aria-pressed="true">Extreme (+10.0)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-rob1" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel outlier robustness visualization comparing a Gaussian posterior dragged far rightward against a heavy-tailed Student-t posterior anchored near zero on the left, paired with the influence curve showing unbounded linear Gaussian pull versus redescending Student-t pull on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="gauss-drag"><span class="swatch" id="sw-r1-g"></span>Gaussian likelihood (dragged linearly)</span>
        <span class="legend-item" data-hl="t-redescend"><span class="swatch" id="sw-r1-t"></span>Student-$t_\nu$ likelihood (lets go!)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="r1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="gauss-drag">
        <div class="control-label">
          <span>Wild point $x_{\mathrm{out}}$ (7 clean near 0)</span>
          <span class="control-val" id="val-r1-out">+10.0</span>
        </div>
        <input id="sl-r1-out" type="range" min="-1.0" max="14.0" step="0.2" value="10.0" />
      </div>
      <div class="control-item" data-hl="t-redescend">
        <div class="control-label">
          <span>Tail degrees of freedom $\nu$ (1 = Cauchy)</span>
          <span class="control-val" id="val-r1-nu">&nu; = 2</span>
        </div>
        <input id="sl-r1-nu" type="range" min="1" max="30" step="1" value="2" />
      </div>
    </div>
    <div class="eq-bridge" id="r1-eq"></div>
  </div>

  $$\hl{t-redescend}{teal}{p(x_i \mid \mu) \propto \left(1 + \frac{(x_i - \mu)^2}{\nu}\right)^{-(\nu+1)/2}}, \qquad \hl{gauss-drag}{amber}{\hat{\mu}_{\mathrm{Gauss}} = \frac{1}{8}\sum_{i=1}^8 x_i = \frac{x_{\mathrm{out}}}{8}}$$

  <div class="aha-box">
    <span class="aha-label">A Spring That Snaps Back Beats One That Stretches Forever</span>
    At <strong>Extreme (+10.0)</strong>, the amber Gaussian posterior happily reports
    $\mu \approx +1.25$&mdash;well outside all seven clean measurements! Watch the
    Student-$t_2$ influence curve on the right instead: pull the outlier past $+2$, and the
    teal curve peaks and <strong>drops right back toward 0</strong>, concluding &ldquo;one
    bad sensor glitched&rdquo; rather than corrupting the consensus. Dial $\nu$ up to 30
    and the Student-$t$ stiffens back into the fragile Gaussian spring.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Gaussian vs. Student-t posterior under a wild outlier (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="rob-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="rob-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="rob-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>x &lt;- c(-1.1, -0.6, -0.2, 0.0, 0.3, 0.7, 0.9, 10.0)   # 7 clean + 1 wild outlier
mu &lt;- seq(-2, 4, length.out = 601); dmu &lt;- mu[2] - mu[1]
lp_g &lt;- sapply(mu, function(m) sum(dnorm(x, m, 1, log = TRUE)))
lp_t &lt;- sapply(mu, function(m) sum(dt(x - m, df = 2, log = TRUE)))
pg &lt;- exp(lp_g - max(lp_g)); pg &lt;- pg / sum(pg * dmu)
pt &lt;- exp(lp_t - max(lp_t)); pt &lt;- pt / sum(pt * dmu)
c(gauss_mean = round(sum(mu * pg * dmu), 3), t2_mean = round(sum(mu * pt * dmu), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="rob-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
x = np.array([-1.1, -0.6, -0.2, 0.0, 0.3, 0.7, 0.9, 10.0])
mu = np.linspace(-2, 4, 601); dmu = mu[1] - mu[0]
diff = x[:, None] - mu[None, :]
lg = -0.5 * (diff**2).sum(axis=0)
lt = -1.5 * np.log(1 + diff**2 / 2.0).sum(axis=0)
pg = np.exp(lg - lg.max()); pg /= (pg.sum() * dmu)
pt = np.exp(lt - lt.max()); pt /= (pt.sum() * dmu)
print(f"gauss_mean={(mu*pg*dmu).sum():.3f}  t2_mean={(mu*pt*dmu).sum():.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Bimodal Conflict of Evidence: Good-vs.-Bad Sensor Mixture</h2>
  <p>
    What happens when two groups of sensors openly disagree&mdash;say two read near $-3$
    and two read near $+3$? A naive Gaussian likelihood splits the difference and puts its
    sharpest peak at $\mu = 0$, the <em>one place where not a single sensor agrees</em>!
  </p>
  <p>
    Jaynes&rsquo; principled fix models each reading as a <strong>two-component mixture</strong>:
    with probability $1 - \varepsilon$ it is a clean sensor ($\sigma = 1$), and with
    probability $\varepsilon$ it is a corrupted glitch ($\sigma = 6$). Watch the purple
    mixture posterior split honestly into two modes on <strong>2 vs. 2 Conflict</strong>,
    and automatically assign a tiny inlier weight to the lone dissenter on
    <strong>3 vs. 1 Outlier</strong>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Mixture Likelihood &mdash; Honest Bimodal Split vs. Naive Average</span>
      <div class="viz-presets" role="group" aria-label="Sensor conflict presets">
        <button type="button" class="pill r2-preset" data-preset="agree" aria-pressed="false">All Agree</button>
        <button type="button" class="pill r2-preset" data-preset="split" aria-pressed="true">2 vs. 2 Conflict</button>
        <button type="button" class="pill r2-preset" data-preset="three" aria-pressed="false">3 vs. 1 Outlier</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-rob2" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel mixture likelihood visualization comparing a naive Gaussian posterior peaking in the empty middle against a bimodal mixture posterior covering both conflicting sensor groups on the left, paired with per-sensor inlier probability weights on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="gauss-compromise"><span class="swatch" id="sw-r2-g"></span>Naive Gaussian (compromises at 0)</span>
        <span class="legend-item" data-hl="mixture-split"><span class="swatch" id="sw-r2-m"></span>Mixture posterior (honest split)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="r2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="mixture-split">
        <div class="control-label">
          <span>Sensor group separation $\Delta$</span>
          <span class="control-val" id="val-r2-sep">6.0</span>
        </div>
        <input id="sl-r2-sep" type="range" min="0.0" max="8.0" step="0.2" value="6.0" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Glitch rate $\varepsilon$</span>
          <span class="control-val" id="val-r2-eps">0.15</span>
        </div>
        <input id="sl-r2-eps" type="range" min="0.02" max="0.40" step="0.02" value="0.15" />
      </div>
    </div>
    <div class="eq-bridge" id="r2-eq"></div>
  </div>

  $$\hl{mixture-split}{purple}{p(x_i \mid \mu) = (1 - \varepsilon)\,\mathcal{N}(x_i;\, \mu, 1) + \varepsilon\,\mathcal{N}(x_i;\, \mu, 6^2)}$$

  <div class="aha-box">
    <span class="aha-label">When Data Contradicts Itself, Uncertainty Should Widen&mdash;Not Collapse</span>
    Click <strong>2 vs. 2 Conflict</strong>: the amber Gaussian claims with tight confidence
    that the truth sits near $0$, even though zero measurements landed there. The purple
    mixture stays honest&mdash;either the left pair or the right pair is telling the truth,
    producing two distinct peaks. Switch to <strong>3 vs. 1 Outlier</strong> and watch the
    right-hand bar chart automatically flag the lone sensor as a likely glitch.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Bimodal mixture posterior under 2-vs-2 conflict (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="rob-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="rob-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="rob-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>x &lt;- c(-3.2, -2.8, 2.8, 3.2); eps &lt;- 0.15
mu &lt;- seq(-6, 6, length.out = 601); dmu &lt;- mu[2] - mu[1]
lp_m &lt;- sapply(mu, function(m) sum(log((1 - eps) * dnorm(x, m, 1) + eps * dnorm(x, m, 6))))
pm &lt;- exp(lp_m - max(lp_m)); pm &lt;- pm / sum(pm * dmu)
# Compare posterior density at true sensor clusters (pm=+-3) vs. empty middle (0):
c(at_minus3 = round(pm[mu == -3], 3), at_zero = round(pm[mu == 0], 3),
  at_plus3 = round(pm[mu == 3], 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="rob-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
x, eps = np.array([-3.2, -2.8, 2.8, 3.2]), 0.15
mu = np.linspace(-6, 6, 601); dmu = mu[1] - mu[0]
diff = x[:, None] - mu[None, :]
inlier = np.exp(-0.5 * diff**2) / np.sqrt(2 * np.pi)
glitch = np.exp(-0.5 * (diff / 6)**2) / (6 * np.sqrt(2 * np.pi))
lm = np.log((1 - eps) * inlier + eps * glitch).sum(axis=0)
pm = np.exp(lm - lm.max()); pm /= (pm.sum() * dmu)
print(f"p(-3)={pm[150]:.3f}  p(0)={pm[300]:.3f}  p(+3)={pm[450]:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Robust Regression: OLS ($L_2$) vs. Huber IRLS</h2>
  <p>
    In <a href="#/topic/linear-regression-geometry">Linear Regression as Orthogonal Projection</a>,
    ordinary least squares minimizes $\sum r_i^2$, so each point&rsquo;s tug on the line
    equals its residual $r_i$ times its leverage. Move a single point at the far right edge
    ($x = 3.8$) downward and it acts like a wrench on a long lever arm.
  </p>
  <p>
    <strong>Huber loss</strong> acts quadratic inside $|r| \le \delta$ (smooth precision near
    the line) and linear outside $|r| > \delta$ (capping the pull strictly at $\pm \delta$).
    Compare OLS against exact iteratively reweighted least squares (IRLS) Huber regression
    below:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">High-Leverage Outlier &mdash; Unbounded OLS vs. Capped Huber Pull</span>
      <div class="viz-presets" role="group" aria-label="Regression outlier presets">
        <button type="button" class="pill r3-preset" data-yout="3.5" aria-pressed="false">Clean Line</button>
        <button type="button" class="pill r3-preset" data-yout="-2.5" aria-pressed="false">Moderate Drop</button>
        <button type="button" class="pill r3-preset" data-yout="-5.5" aria-pressed="true">High-Leverage Lever</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-rob3" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel robust regression visualization showing 12 clean points and 1 high-leverage outlier with OLS tilted downward versus Huber staying locked to the trend on the left, paired with the linear unbounded OLS pull curve versus the flat-capped Huber psi function on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="ols-lever"><span class="swatch" id="sw-r3-ols"></span>OLS line (pull $\psi(r) = r$)</span>
        <span class="legend-item" data-hl="huber-cap"><span class="swatch" id="sw-r3-hub"></span>Huber IRLS (capped at $\pm\delta$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="r3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="ols-lever">
        <div class="control-label">
          <span>Outlier height $y_{\mathrm{out}}$ (at $x = 3.8$)</span>
          <span class="control-val" id="val-r3-yout">-5.5</span>
        </div>
        <input id="sl-r3-yout" type="range" min="-6.0" max="10.0" step="0.2" value="-5.5" />
      </div>
      <div class="control-item" data-hl="huber-cap">
        <div class="control-label">
          <span>Huber cap $\delta$</span>
          <span class="control-val" id="val-r3-delta">1.0</span>
        </div>
        <input id="sl-r3-delta" type="range" min="0.3" max="4.0" step="0.1" value="1.0" />
      </div>
    </div>
    <div class="eq-bridge" id="r3-eq"></div>
  </div>

  $$\hl{ols-lever}{amber}{\psi_{\mathrm{OLS}}(r) = r}, \qquad \hl{huber-cap}{teal}{\psi_{\mathrm{Huber}}(r) = \mathrm{clamp}(r,\; -\delta,\; +\delta)}$$

  <div class="aha-box">
    <span class="aha-label">Capping the Derivative Stops One Point From Owning the Slope</span>
    On <strong>High-Leverage Lever</strong> ($y_{\mathrm{out}} = -5.5$ at $x = 3.8$), OLS
    tilts its slope from $+0.80$ all the way down near $-0.3$ just to reduce one giant
    squared residual. Huber IRLS notices that point&rsquo;s residual exceeds $\delta = 1.0$,
    caps its pull, and keeps the teal regression line pinned right across the 12 clean
    observations&mdash;bridging squared vs. absolute loss from
    <a href="#/topic/bayesian-decision-theory">Bayesian Decision Theory</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; OLS vs. 20-step Huber IRLS slope under leverage (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="rob-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="rob-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="rob-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>x &lt;- c(seq(-2.5, 2.2, length.out = 12), 3.8)
y &lt;- c(0.5 + 0.8 * x[1:12] + c(-0.2,0.3,-0.1,0.2,0.0,-0.3,0.1,0.2,-0.2,0.1,0.0,-0.1), -5.5)
ols &lt;- coef(lm(y ~ x))
b &lt;- ols; delta &lt;- 1.0
for (iter in 1:25) {
  r &lt;- y - (b[1] + b[2] * x); w &lt;- ifelse(abs(r) &lt;= delta, 1, delta / abs(r))
  b &lt;- coef(lm(y ~ x, weights = w))
}
c(ols_slope = round(ols[2], 3), huber_slope = round(b[2], 3), true_slope = 0.8)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="rob-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
x = np.append(np.linspace(-2.5, 2.2, 12), 3.8)
y = np.append(0.5 + 0.8 * x[:12] + np.array([-0.2,0.3,-0.1,0.2,0.0,-0.3,0.1,0.2,-0.2,0.1,0.0,-0.1]), -5.5)
X = np.column_stack([np.ones_like(x), x])
ols = np.linalg.lstsq(X, y, rcond=None)[0]
b, delta = ols.copy(), 1.0
for _ in range(25):
    r = y - X @ b; w = np.where(np.abs(r) &lt;= delta, 1.0, delta / np.maximum(np.abs(r), 1e-12))
    b = np.linalg.lstsq(X * np.sqrt(w)[:, None], y * np.sqrt(w), rcond=None)[0]
print(f"ols_slope={ols[1]:.3f}  huber_slope={b[1]:.3f}  true=0.800")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>
  <p>
    Three quick checks on heavy tails, conflict-of-evidence mixtures, and robust regression:
  </p>

  <div class="quiz-card" data-quiz-id="rob-q1" data-answer="b">
    <p class="quiz-q">
      1. You move a single outlier from $x_{\mathrm{out}} = 4$ to $x_{\mathrm{out}} = 14$ while
      7 clean points sit near 0. What happens to the <strong>Student-$t_2$</strong> posterior mean?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It moves linearly farther right, just like the Gaussian mean.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It actually pulls <em>back closer to 0</em> because Student-$t$ influence redescends in the far tails.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It jumps to $+14$ to fit the outlier.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="rob-q2" data-answer="c">
    <p class="quiz-q">
      2. Four sensors split <strong>2 vs. 2</strong> at $-3$ and $+3$. Why is a mixture
      posterior qualitatively more honest than a Gaussian posterior?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It picks $+3$ and ignores $-3$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It produces a narrower bell centered at $0$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It splits into two modes at $-3$ and $+3$ instead of pretending truth lies in the empty gap at $0$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="rob-q3" data-answer="a">
    <p class="quiz-q">
      3. In Huber regression with threshold $\delta$, what happens to the effective influence
      $\psi(r)$ when an outlier&rsquo;s residual grows from $r = 3\delta$ to $r = 10\delta$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It stays capped flat at $\delta$ instead of growing more than $3\times$ larger.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It grows quadratically as $r^2$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It flips sign and pushes the line away from the outlier.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
