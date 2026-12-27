<section class="prose">
  <h2><span class="sec-num">01</span>Archery &amp; Parallel Worlds: Bias&sup2; + Variance + Noise</h2>
  <p>
    Imagine an archer trying to hit a tiny bullseye $\boldsymbol{\theta}^* = (0, 0)$ while
    random gusts of wind jostle the target by noise $\boldsymbol{\varepsilon}$ with variance
    $\sigma^2$. Each arrow stands for a trained model produced from one random training
    dataset&mdash;so firing 40 arrows shows what happens across 40 parallel training worlds.
    Two completely separate flaws can ruin your score: aiming consistently off-center
    (<strong>bias</strong>) or having shaky hands that scatter shots wildly around your own
    aim point (<strong>variance</strong>).
  </p>
  <p>
    Drag the aim point $\mathbf{b}$ directly on the bullseye target (or adjust the sliders
    below) and watch the stacked Pythagorean error bar split total squared error into three
    non-negative pieces that add up exactly:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Archery Bullseye &mdash; Systematic Shift vs. Scatter</span>
      <div class="viz-presets" role="group" aria-label="Archery bias and variance presets">
        <button type="button" class="pill bva-preset" data-preset="balanced" aria-pressed="false">Balanced (b=0.2, s=0.3)</button>
        <button type="button" class="pill bva-preset" data-preset="highbias" aria-pressed="false">High Bias (b=1.4, s=0.25)</button>
        <button type="button" class="pill bva-preset" data-preset="highvar" aria-pressed="false">High Var (b=0.1, s=0.95)</button>
        <button type="button" class="pill bva-preset" data-preset="both" aria-pressed="true">Both High (b=1.2, s=0.5)</button>
        <button type="button" class="pill bva-reseed" id="btn-bva-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bv-archery" class="viz-canvas" style="height: 335px;"
        aria-label="Interactive two-panel visualization showing a 2D bullseye target with 40 seeded arrow impacts and a draggable aim vector b on the left, paired with a stacked theoretical and empirical mean squared error decomposition into bias squared, variance, and irreducible noise on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="bias-squared"><span class="swatch" id="sw-bva-bias"></span>$\mathrm{Bias}^2 = \|\mathbf{b}\|^2$ (off-center aim)</span>
        <span class="legend-item" data-hl="variance-scatter"><span class="swatch" id="sw-bva-var"></span>$\mathrm{Var} = 2s^2$ (2D hand scatter)</span>
        <span class="legend-item" data-hl="irreducible-noise"><span class="swatch" id="sw-bva-noise"></span>Noise $\sigma^2$ (target gusts)</span>
        <span class="legend-item"><span class="swatch" id="sw-bva-mean" style="transform:rotate(45deg);width:8px;height:8px;"></span>Sample mean $\bar{\boldsymbol{\theta}}$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bva-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="bias-squared">
        <div class="control-label">
          <span>Aim offset $b = \|\mathbf{b}\|$ (drag bullseye!)</span>
          <span class="control-val" id="val-bva-b">1.20</span>
        </div>
        <input id="sl-bva-b" type="range" min="0.00" max="1.80" step="0.05" value="1.20" />
      </div>
      <div class="control-item" data-hl="variance-scatter">
        <div class="control-label">
          <span>Hand scatter $s$ (per-axis SD)</span>
          <span class="control-val" id="val-bva-s">0.50</span>
        </div>
        <input id="sl-bva-s" type="range" min="0.10" max="1.20" step="0.05" value="0.50" />
      </div>
      <div class="control-item" data-hl="irreducible-noise">
        <div class="control-label">
          <span>Target noise $\sigma$ (irreducible)</span>
          <span class="control-val" id="val-bva-sig">0.40</span>
        </div>
        <input id="sl-bva-sig" type="range" min="0.00" max="0.90" step="0.05" value="0.40" />
      </div>
    </div>
    <div class="eq-bridge" id="bva-eq"></div>
  </div>

  $$\mathbb{E}\!\left[\|y - \hat{f}\|^2\right] \;=\; \hl{bias-squared}{teal}{\underbrace{\|\mathbb{E}[\hat{f}] - f\|^2}_{\mathrm{Bias}^2}} \;+\; \hl{variance-scatter}{amber}{\underbrace{\mathbb{E}\!\left[\|\hat{f} - \mathbb{E}[\hat{f}]\|^2\right]}_{\mathrm{Var}}} \;+\; \hl{irreducible-noise}{purple}{\underbrace{\sigma^2}_{\text{irreducible noise}}}$$

  <div class="aha-box">
    <span class="aha-label">The Parallel-Axis Theorem on a Target</span>
    In <a href="#/topic/expectation-balance-beam">Random Variables as Mass &amp; Expectation as a Balance Beam</a>,
    variance measured rotational inertia around the center of mass $\mathbb{E}[\hat{f}]$.
    Measuring squared error around the true bullseye $f$ instead of the arrow cloud&rsquo;s own
    average shifts the pivot by $\mathbf{b}$, adding the exact Pythagorean term
    $\|\mathbf{b}\|^2$ while the cross-term vanishes because
    $\mathbb{E}[\hat{f} - \mathbb{E}[\hat{f}]] = \mathbf{0}$! Notice one crisp geometric
    detail: for a 2D bullseye with independent per-axis scatter $s$, total radial variance
    is $\mathrm{Var}(\hat{\theta}_x) + \mathrm{Var}(\hat{\theta}_y) = s^2 + s^2 = 2s^2$.
    So at $b = 1.20$, $s = 0.50$, and $\sigma = 0.40$, expected MSE splits cleanly into
    $\mathrm{Bias}^2 = 1.44$, $\mathrm{Var} = 0.50$, and $\sigma^2 = 0.16$, summing to
    exactly 2.10. <strong>Zero Lies caveat:</strong> the irreducible floor $\sigma^2$ comes
    from random target motion <em>after</em> you release the arrow&mdash;no amount of extra
    training data or clever modeling can reduce it.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify the 2D archery bias&sup2; + variance + noise identity (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bv-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bv-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bv-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); M &lt;- 20000; b &lt;- 1.2; s &lt;- 0.5; sig &lt;- 0.4
fhat_x &lt;- b + rnorm(M, 0, s); fhat_y &lt;- rnorm(M, 0, s)
y_x &lt;- rnorm(M, 0, sig); y_y &lt;- 0                    # target noise (var = sig^2)
mse &lt;- mean((y_x - fhat_x)^2 + (y_y - fhat_y)^2)
bias2 &lt;- mean(fhat_x)^2 + mean(fhat_y)^2
var2d &lt;- var(fhat_x) + var(fhat_y)                   # 2 * s^2 = 0.50
c(mse = round(mse, 3), bias2 = round(bias2, 3),
  var = round(var2d, 3), sum = round(bias2 + var2d + sig^2, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bv-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); M, b, s, sig = 20000, 1.2, 0.5, 0.4
fhat_x, fhat_y = b + rng.normal(0, s, M), rng.normal(0, s, M)
y_x, y_y = rng.normal(0, sig, M), np.zeros(M)        # target noise (var = sig^2)
mse = np.mean((y_x - fhat_x)**2 + (y_y - fhat_y)**2)
bias2 = fhat_x.mean()**2 + fhat_y.mean()**2
var2d = fhat_x.var() + fhat_y.var()                  # 2 * s^2 = 0.50
print(f"mse={mse:.3f} bias2={bias2:.3f} var={var2d:.3f} sum={bias2+var2d+sig**2:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>30 Parallel Training Worlds &amp; the Classic U-Curve</h2>
  <p>
    Now trade the bullseye for a curve. Suppose nature generates data from the smooth wave
    $f(x) = \sin(\pi x)$ plus Gaussian noise of SD $\sigma$, and you draw $n = 12$ noisy
    points on $[-0.95, 0.95]$. Fitting an orthogonal Legendre polynomial of degree $d$ is
    just the orthogonal projection from
    <a href="#/topic/linear-regression-geometry">Linear Regression as Orthogonal Projection</a>.
    Re-draw the noise 30 separate times and refit all 30 parallel training worlds:
  </p>
  <p>
    Step from <strong>Underfit (d=1)</strong> to <strong>Sweet Spot (d=3)</strong> to
    <strong>Overfit (d=9)</strong>. Watch all 30 straight lines agree tightly with one
    another yet miss the S-wave (high bias, low variance). Then watch the 30 degree-9 curves
    chase the random dots, thrashing violently between worlds (zero bias, exploding variance)
    while their <em>training</em> error plunges deceivingly toward zero:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">30 Parallel Training Worlds &mdash; Exact Bias&sup2; / Variance U-Curve</span>
      <div class="viz-presets" role="group" aria-label="Polynomial complexity presets">
        <button type="button" class="pill bvu-preset" data-d="1" aria-pressed="false">Underfit (d=1)</button>
        <button type="button" class="pill bvu-preset" data-d="3" aria-pressed="true">Sweet Spot (d=3)</button>
        <button type="button" class="pill bvu-preset" data-d="6" aria-pressed="false">Wiggly (d=6)</button>
        <button type="button" class="pill bvu-preset" data-d="9" aria-pressed="false">Overfit (d=9)</button>
        <button type="button" class="pill bvu-reseed" id="btn-bvu-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bv-ucurve" class="viz-canvas" style="height: 345px;"
        aria-label="Two-panel visualization showing 30 translucent polynomial fits from parallel noisy training worlds against the true sine wave and their exact mean curve on the left, paired with the stacked Bias squared, Variance, and Noise U-curve for Test MSE alongside falling Training MSE across degrees 0 through 9 on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="variance-scatter"><span class="swatch" id="sw-bvu-world"></span>30 world fits $\hat{f}_d^{(w)}$ / $\mathrm{Var}$</span>
        <span class="legend-item" data-hl="bias-squared"><span class="swatch" id="sw-bvu-mean"></span>Average fit $\bar{f}_d(x)$ / $\mathrm{Bias}^2$</span>
        <span class="legend-item" data-hl="irreducible-noise"><span class="swatch" id="sw-bvu-noise"></span>Noise floor $\sigma^2$</span>
        <span class="legend-item"><span class="swatch" id="sw-bvu-train" style="height:2px;border-top:2px dashed;background:none;"></span>Train MSE (falls forever!)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bvu-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Polynomial degree $d$ (complexity)</span>
          <span class="control-val" id="val-bvu-d">d = 3</span>
        </div>
        <input id="sl-bvu-d" type="range" min="0" max="9" step="1" value="3" />
      </div>
      <div class="control-item" data-hl="irreducible-noise">
        <div class="control-label">
          <span>Observation noise $\sigma$</span>
          <span class="control-val" id="val-bvu-sig">0.40</span>
        </div>
        <input id="sl-bvu-sig" type="range" min="0.10" max="0.70" step="0.05" value="0.40" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Training sample size $n$</span>
          <span class="control-val" id="val-bvu-n">n = 12</span>
        </div>
        <input id="sl-bvu-n" type="range" min="11" max="28" step="1" value="12" />
      </div>
    </div>
    <div class="eq-bridge" id="bvu-eq"></div>
  </div>

  $$\overline{\mathrm{MSE}}_{\mathrm{test}}(d) \;=\; \hl{bias-squared}{teal}{\frac{1}{m}\sum_{j=1}^{m}\Bigl(\bar{f}_d(x_j) - f(x_j)\Bigr)^2} \;+\; \sigma^2 \cdot \frac{1}{m}\sum_{j=1}^{m}\hl{hat-leverage}{amber}{\|H_d(x_j)\|^2} \;+\; \hl{irreducible-noise}{purple}{\sigma^2}$$

  <div class="aha-box">
    <span class="aha-label">Training Error Lies &mdash; Shrinkage Buys Variance Cheaply</span>
    At $n = 12$ and $\sigma = 0.40$, moving from degree $d = 3$ to $d = 9$ slashes training
    MSE nearly in four (from 0.111 down to 0.027), yet out-of-sample test MSE jumps from
    0.210 to 0.370! Why? Bias barely budges (0.004 to 0.000), while variance across parallel
    worlds surges more than fourfold (0.046 to 0.210) because the curve bends wildly between
    dots to memorize noise. Notice how sliding $n$ up to 28 flattens the right side of the
    U-curve: more data lowers variance without hurting bias. You can also trade a tiny slice
    of bias for a steep drop in variance via <em>early stopping</em> in
    <a href="#/topic/gradient-descent-and-sgd">Gradient Descent &amp; SGD</a> or explicit
    coefficient penalties in
    <a href="#/topic/regularization-ridge-lasso">Ridge vs. Lasso Regularization</a>.
    <strong>Zero Lies caveat:</strong> this classic U-curve governs <em>unregularized</em>
    models approaching the interpolation threshold ($p \approx n$). In modern
    overparameterized networks ($p \gg n$), test error often exhibits <strong>double
    descent</strong>&mdash;spiking at $p \approx n$, then falling again because gradient
    descent&rsquo;s minimum-norm inductive bias picks the smoothest interpolating fit.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact Legendre bias&sup2;, variance &amp; U-curve (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bv-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bv-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bv-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>leg &lt;- function(x, d) { P &lt;- matrix(1, length(x), d + 1); if (d &gt;= 1) P[, 2] &lt;- x
  if (d &gt;= 2) for (k in 2:d) P[, k+1] &lt;- ((2*k-1)*x*P[, k] - (k-1)*P[, k-1]) / k; P }
n &lt;- 12; sig &lt;- 0.40; x_tr &lt;- seq(-0.95, 0.95, length.out = n)
x_te &lt;- seq(-0.95, 0.95, length.out = 101); f_tr &lt;- sin(pi*x_tr); f_te &lt;- sin(pi*x_te)
for (d in c(0, 1, 3, 9)) {
  Pt &lt;- leg(x_tr, d); Pe &lt;- leg(x_te, d); H &lt;- Pe %*% solve(crossprod(Pt), t(Pt))
  b2 &lt;- mean((as.vector(H %*% f_tr) - f_te)^2); v &lt;- sig^2 * mean(rowSums(H^2))
  cat(sprintf("d=%d  bias2=%.4f  var=%.4f  test=%.4f\n", d, b2, v, b2 + v + sig^2))
}</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bv-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
def leg(x, d):
    P = np.ones((len(x), d + 1))
    if d &gt;= 1: P[:, 1] = x
    for k in range(2, d + 1): P[:, k] = ((2*k-1)*x*P[:, k-1] - (k-1)*P[:, k-2]) / k
    return P
n, sig = 12, 0.40; x_tr = np.linspace(-0.95, 0.95, n); x_te = np.linspace(-0.95, 0.95, 101)
for d in (0, 1, 3, 9):
    Pt, Pe = leg(x_tr, d), leg(x_te, d); H = Pe @ np.linalg.solve(Pt.T @ Pt, Pt.T)
    b2, v = np.mean((H @ np.sin(np.pi*x_tr) - np.sin(np.pi*x_te))**2), sig**2 * np.mean(np.sum(H**2, 1))
    print(f"d={d}  bias2={b2:.4f}  var={v:.4f}  test={b2+v+sig**2:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>MacKay&rsquo;s Bayesian Occam&rsquo;s Razor: Evidence $\mathbb{P}(D \mid H)$ Spreads Mass</h2>
  <p>
    Wait&mdash;can probability theory penalize overfitting <em>automatically</em> without
    splitting off a validation set? In <em>Information Theory, Inference, and Learning
    Algorithms</em> (Ch.&nbsp;28), David MacKay gives one of the most illuminating pictures
    in all of inference. Every model $H$ must assign a proper probability distribution
    $p(D \mid H)$ over all possible datasets&mdash;and its total probability must sum to 1.
  </p>
  <p>
    A simple model $H_1$ can only explain a narrow band of datasets, so it stacks its
    probability tall and proud. A complex model $H_2$ can fit wild, wiggly data too, so it
    must spread the exact same unit budget thinly across a vast landscape. Drag the observed
    dataset $D_{\mathrm{obs}}$ across the left axis to watch the Bayes factor flip&mdash;then
    compare exact <strong>log evidence</strong> $\log p(\mathbf{y} \mid M_d)$ against
    monotonically rising best-fit log-likelihood on the right:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">MacKay&rsquo;s Bayesian Occam&rsquo;s Razor &amp; Exact Model Evidence</span>
      <div class="viz-presets" role="group" aria-label="True signal datasets for Occam evidence">
        <button type="button" class="pill bvo-preset" data-preset="linear" aria-pressed="false">Linear Truth</button>
        <button type="button" class="pill bvo-preset" data-preset="cubic" aria-pressed="true">Cubic / Sine</button>
        <button type="button" class="pill bvo-preset" data-preset="high" aria-pressed="false">High-Order Signal</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bv-occam" class="viz-canvas" style="height: 345px;"
        aria-label="Two-panel visualization showing MacKay's conceptual Occam razor curves where a simple model stacks unit probability narrowly and a complex model spreads it widely over all possible datasets with a draggable observation marker on the left, paired with exact Bayesian marginal log-likelihood versus rising OLS log-likelihood across polynomial degrees 0 through 8 on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="marginal-evidence"><span class="swatch" id="sw-bvo-simple"></span>Simple $H_1$ / Log Evidence $\log p(\mathbf{y} \mid M_d)$</span>
        <span class="legend-item" data-hl="prior-covariance"><span class="swatch" id="sw-bvo-complex"></span>Complex $H_2$ / Best-fit $\log p(\mathbf{y} \mid \hat{\mathbf{w}}_{\mathrm{OLS}})$</span>
        <span class="legend-item" data-hl="occam-volume"><span class="swatch" id="sw-bvo-gap"></span>Occam penalty (wasted volume)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bvo-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Observed dataset $D_{\mathrm{obs}}$ (drag left plot!)</span>
          <span class="control-val" id="val-bvo-dobs">0.45</span>
        </div>
        <input id="sl-bvo-dobs" type="range" min="-3.50" max="3.50" step="0.05" value="0.45" />
      </div>
      <div class="control-item" data-hl="prior-covariance">
        <div class="control-label">
          <span>Prior weight SD $\tau = \alpha^{-1/2}$</span>
          <span class="control-val" id="val-bvo-tau">1.41</span>
        </div>
        <input id="sl-bvo-tau" type="range" min="0.40" max="4.00" step="0.05" value="1.41" />
      </div>
    </div>
    <div class="eq-bridge" id="bvo-eq"></div>
  </div>

  $$\hl{marginal-evidence}{teal}{\log p(\mathbf{y} \mid M_d)} \;=\; \underbrace{-\tfrac{n}{2}\log(2\pi) - \hl{occam-volume}{crimson}{\tfrac{1}{2}\log\det C_d} - \tfrac{1}{2}\mathbf{y}^\top C_d^{-1}\mathbf{y}}_{\text{exact marginal likelihood}}, \qquad C_d = \sigma^2 I_n + \hl{prior-covariance}{amber}{\tau^2 \Phi_d \Phi_d^\top}$$

  <div class="aha-box">
    <span class="aha-label">No Free Complexity &mdash; Probability Must Integrate to 1</span>
    That normalizing constant $p(\mathbf{y} \mid M_d) = \int p(\mathbf{y} \mid \mathbf{w}, M_d)\,p(\mathbf{w} \mid M_d)\,d\mathbf{w}$
    from <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating</a> is secretly
    a built-in complexity judge! On the default <strong>Cubic / Sine</strong> dataset
    ($n = 14$, $\sigma = 0.35$, $\alpha = 0.5$), degree $M_8$ beats $M_3$ on maximum
    log-likelihood (-0.34 vs. -1.98), yet $M_3$ beats $M_8$ on exact log evidence by a
    landslide (-11.19 vs. -16.36)&mdash;a <strong>Bayes factor of 175.7</strong> in favor of
    the simpler model (posterior probability 68.8%). Switch to <strong>Linear Truth</strong>
    and $M_1$ crushes $M_8$ by a Bayes factor over 11,000; switch to
    <strong>High-Order Signal</strong> and the data finally sit out in complex territory
    $C_2$, so $M_7$ wins decisively. <strong>Zero Lies caveat:</strong> unlike asymptotic
    AIC/BIC approximations, exact Bayesian evidence depends directly on your prior width
    $\tau = \alpha^{-1/2}$. Drag $\tau$ up to 4.00 and watch the Occam penalty widen: an
    absurdly diffuse prior penalizes extra parameters toward $-\infty$
    (<em>Lindley&rsquo;s paradox</em>), so honest model comparison demands sensible priors.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact Bayesian log-evidence &amp; Bayes factor (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bv-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bv-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bv-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>leg &lt;- function(x, d) { P &lt;- matrix(1, length(x), d + 1); if (d &gt;= 1) P[, 2] &lt;- x
  if (d &gt;= 2) for (k in 2:d) P[, k+1] &lt;- ((2*k-1)*x*P[, k] - (k-1)*P[, k-1]) / k; P }
n &lt;- 14; sig &lt;- 0.35; alpha &lt;- 0.5; x &lt;- seq(-0.95, 0.95, length.out = n)
y &lt;- sin(pi * x) + 0.35 * cos(13 * x)
log_ev &lt;- function(d) { Ph &lt;- leg(x, d); C &lt;- sig^2 * diag(n) + tcrossprod(Ph) / alpha
  -0.5 * (n * log(2*pi) + as.numeric(determinant(C, TRUE)$modulus) + sum(y * solve(C, y))) }
evs &lt;- sapply(0:8, log_ev); p &lt;- exp(evs - max(evs)); p &lt;- p / sum(p)
c(M3 = round(evs[4], 2), M8 = round(evs[9], 2), post_M3 = round(p[4], 3), BF = round(exp(evs[4]-evs[9]), 1))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bv-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
def leg(x, d):
    P = np.ones((len(x), d + 1))
    if d &gt;= 1: P[:, 1] = x
    for k in range(2, d + 1): P[:, k] = ((2*k-1)*x*P[:, k-1] - (k-1)*P[:, k-2]) / k
    return P
n, sig, alpha = 14, 0.35, 0.5; x = np.linspace(-0.95, 0.95, n); y = np.sin(np.pi*x) + 0.35*np.cos(13*x)
evs = np.array([-0.5*(n*np.log(2*np.pi) + np.linalg.slogdet(C := sig**2*np.eye(n) + leg(x,d)@leg(x,d).T/alpha)[1] + y@np.linalg.solve(C, y)) for d in range(9)])
p = np.exp(evs - evs.max()); p /= p.sum()
print(f"M3={evs[3]:.2f} M8={evs[8]:.2f} post_M3={p[3]:.3f} BF={np.exp(evs[3]-evs[8]):.1f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="bv-q1" data-answer="b">
    <p class="quiz-q">
      1. Fitting unregularized Legendre polynomials to $n = 12$ noisy samples from
      $f(x) = \sin(\pi x)$ ($\sigma = 0.40$), increasing degree from $d = 3$ to $d = 9$ drops
      Training MSE from 0.111 to 0.027&mdash;yet Test MSE jumps from 0.210 to 0.370. What
      happened?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The irreducible noise floor $\sigma^2$ grew larger when more parameters were added.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Bias barely changed (0.004 to 0.000), while variance across parallel training worlds surged from 0.046 to 0.210 as the degree-9 curve memorized sample noise.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The degree-9 polynomial became more biased because it could no longer represent $\sin(\pi x)$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="bv-q2" data-answer="a">
    <p class="quiz-q">
      2. On the Cubic / Sine dataset, degree $M_8$ achieves a higher best-fit log-likelihood
      (-0.34) than degree $M_3$ (-1.98), yet MacKay&rsquo;s Bayesian Occam&rsquo;s razor favors
      $M_3$ by a Bayes factor of about 176. Why?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because $\int p(\mathbf{y} \mid M)\,d\mathbf{y} = 1$, the flexible model $M_8$ spreads its predictive probability thinly over vastly more possible datasets and pays a steeper Occam volume penalty.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because Bayesian evidence ignores the data likelihood completely and always picks the model with the fewest parameters.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because $M_8$ has strictly higher training error than $M_3$ on the observed sample.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
