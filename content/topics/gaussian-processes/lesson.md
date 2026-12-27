<section class="prose">
  <h2><span class="sec-num">01</span>Click-to-Pin Function Space: RBF, Mat&eacute;rn 3/2 &amp; Periodic Ribbons</h2>
  <p>
    In <a href="#/topic/multivariate-normal-ellipses">Multivariate Normal &amp; Precision Ellipses</a>,
    a covariance matrix linked two or three coordinates together. David MacKay
    (<em>ITILA</em>, Ch.&nbsp;45) takes one breathtaking leap: what if the random vector
    has one coordinate $f(x)$ for <em>every</em> real input $x$? That infinite-dimensional
    bell is a <strong>Gaussian Process (GP)</strong>, completely specified by a mean
    function (here $0$) and a <strong>kernel</strong> $k(x, x')$ declaring how tightly two
    function heights must move together.
  </p>
  <p>
    Click anywhere on the canvas below to pin a new observation $(x_i, y_i)$ (click near
    an existing dot to remove it). Watch the correlated sample curves snap like elastic
    ribbons through your pins while the $\pm 2\sigma^*$ uncertainty band cinches tight at
    measured inputs and balloons back to the prior wherever data is absent. Switch between
    <strong>RBF</strong> (infinitely smooth), <strong>Mat&eacute;rn 3/2</strong> (rougher,
    once-differentiable), and <strong>Periodic</strong> (repeating waves):
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Gaussian Process Posterior &mdash; Click Canvas to Pin Observations</span>
      <div class="viz-presets" role="group" aria-label="Gaussian process kernel and dataset presets">
        <button type="button" class="pill gp-kern" data-kern="rbf" aria-pressed="true">RBF (Smooth)</button>
        <button type="button" class="pill gp-kern" data-kern="matern" aria-pressed="false">Mat&eacute;rn 3/2</button>
        <button type="button" class="pill gp-kern" data-kern="periodic" aria-pressed="false">Periodic</button>
        <button type="button" class="pill gp-act" id="btn-gp-wave">Wave Pins</button>
        <button type="button" class="pill gp-act" id="btn-gp-resample">Resample</button>
        <button type="button" class="pill gp-act" id="btn-gp-clear">Clear</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-gp-fn" class="viz-canvas" style="height: 340px;"
        aria-label="Interactive Gaussian Process function-space plot where clicking pins observations, displaying the posterior mean curve, shaded plus-or-minus two standard deviation uncertainty ribbon, and six correlated posterior sample functions"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="gp-mean"><span class="swatch" id="sw-gp-mean"></span>Posterior mean $\mu^*(x)$</span>
        <span class="legend-item" data-hl="gp-ribbon"><span class="swatch" id="sw-gp-band"></span>Uncertainty ribbon $\mu^*(x) \pm 2\sigma^*(x)$</span>
        <span class="legend-item" data-hl="gp-samples"><span class="swatch" id="sw-gp-samp"></span>Posterior sample curves</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="gp-fn-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="gp-samples">
        <div class="control-label">
          <span>Length-scale $\ell$</span>
          <span class="control-val" id="val-gp-ell">&ell; = 1.10</span>
        </div>
        <input id="sl-gp-ell" type="range" min="0.25" max="2.60" step="0.05" value="1.10" />
      </div>
      <div class="control-item" data-hl="gp-ribbon">
        <div class="control-label">
          <span>Observation noise $\sigma_n$</span>
          <span class="control-val" id="val-gp-sn">&sigma;<sub>n</sub> = 0.12</span>
        </div>
        <input id="sl-gp-sn" type="range" min="0.02" max="0.60" step="0.02" value="0.12" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Prior amplitude $\sigma_f$</span>
          <span class="control-val" id="val-gp-sf">&sigma;<sub>f</sub> = 1.00</span>
        </div>
        <input id="sl-gp-sf" type="range" min="0.50" max="1.60" step="0.05" value="1.00" />
      </div>
    </div>
    <div class="eq-bridge" id="gp-fn-eq"></div>
  </div>

  $$\hl{gp-mean}{blue}{\mu^* = K_*^\top K_y^{-1}\mathbf{y}}, \qquad \hl{gp-ribbon}{teal}{\Sigma^* = K_{**} - K_*^\top K_y^{-1} K_*}, \qquad \hl{gp-samples}{amber}{f_* \sim \mathcal{N}(\mu^*, \Sigma^*)}$$

  <div class="aha-box">
    <span class="aha-label">Conditioning Never Fits One Curve &mdash; It Carves Away Disallowed Universes</span>
    Every click slices the infinite-dimensional Gaussian bell just like
    <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating</a>, discarding
    sample paths that miss your dot (up to noise $\sigma_n$). Drag $\sigma_n$ down to
    <code>0.02</code> and the ribbon pinches to razor points right on the observations;
    switch to <strong>Periodic</strong> and pinning a single hill automatically raises
    ghost echoes one period $p$ away! Notice the <strong>Zero Lies caveat</strong>: exact
    GP inference inverts an $n \times n$ matrix ($K_y = K + \sigma_n^2 I$), costing
    $\mathcal{O}(n^3)$ work&mdash;effortless for $n = 100$, painful at $n = 100{,}000$
    without inducing-point or spectral approximations.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact RBF Gaussian Process posterior mean &amp; SD (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="gp-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="gp-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="gp-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>x &lt;- c(-3.2, -1.5, 0.1, 1.8, 3.4); y &lt;- c(0.18, 0.96, -0.15, -0.92, 0.56)
xs &lt;- c(-0.7, 0.9, 2.7); ell &lt;- 1.1; sn &lt;- 0.12
k_rbf &lt;- function(a, b) exp(-0.5 * outer(a, b, "-")^2 / ell^2)
Ky &lt;- k_rbf(x, x) + diag(sn^2, length(x)); Ks &lt;- k_rbf(x, xs)
mu &lt;- as.vector(t(Ks) %*% solve(Ky, y))
sd &lt;- sqrt(pmax(0, diag(k_rbf(xs, xs) - t(Ks) %*% solve(Ky, Ks))))
data.frame(xs = xs, mu = round(mu, 3), sd = round(sd, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="gp-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
x = np.array([-3.2, -1.5, 0.1, 1.8, 3.4]); y = np.array([0.18, 0.96, -0.15, -0.92, 0.56])
xs = np.array([-0.7, 0.9, 2.7]); ell, sn = 1.1, 0.12
k_rbf = lambda a, b: np.exp(-0.5 * (a[:, None] - b[None, :])**2 / ell**2)
Ky = k_rbf(x, x) + sn**2 * np.eye(len(x)); Ks = k_rbf(x, xs)
mu = Ks.T @ np.linalg.solve(Ky, y)
sd = np.sqrt(np.maximum(0.0, np.diag(k_rbf(xs, xs) - Ks.T @ np.linalg.solve(Ky, Ks))))
print(np.round(np.c_[xs, mu, sd], 3))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Inside the Covariance Matrix: Length-Scale $\ell$ &amp; Kernel Smoothness</h2>
  <p>
    Every personality trait of a Gaussian Process lives inside its Gram covariance matrix
    $K_{ij} = k(x_i, x_j)$. A thick glowing diagonal band means distant inputs are correlated,
    producing broad sweeping curves; a razor-thin diagonal stripe means neighboring points
    barely speak to each other, spawning jagged wiggles.
  </p>
  <p>
    Hover anywhere across the $24 \times 24$ heatmap below to inspect the exact covariance
    pair $(x_i, x_j)$, or sweep $\ell$ and switch kernels to watch the 1D slice $k(d, 0)$
    transform from RBF&rsquo;s smooth bell to Mat&eacute;rn 3/2&rsquo;s sharper cusp and
    Periodic&rsquo;s echoing stripes:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Live Covariance Matrix $K(x_i, x_j)$ &amp; 1D Kernel Slice</span>
      <div class="viz-presets" role="group" aria-label="Covariance matrix kernel presets">
        <button type="button" class="pill gpc-kern" data-kern="rbf" aria-pressed="true">RBF</button>
        <button type="button" class="pill gpc-kern" data-kern="matern" aria-pressed="false">Mat&eacute;rn 3/2</button>
        <button type="button" class="pill gpc-kern" data-kern="periodic" aria-pressed="false">Periodic</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-gp-cov" class="viz-canvas" style="height: 330px;"
        aria-label="Two-panel Gaussian Process covariance visualization showing a 24x24 Gram matrix heatmap synchronized with length-scale and kernel type on the left, paired with the 1D kernel decay slice k(d, 0) versus dashed RBF reference on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="cov-band"><span class="swatch" id="sw-gpc-hi"></span>Diagonal correlation band $K_{ij}$</span>
        <span class="legend-item" data-hl="kernel-slice"><span class="swatch" id="sw-gpc-sl"></span>Active slice $k(d, 0)$ vs. RBF</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="gpc-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="cov-band">
        <div class="control-label">
          <span>Length-scale $\ell$</span>
          <span class="control-val" id="val-gpc-ell">&ell; = 1.00</span>
        </div>
        <input id="sl-gpc-ell" type="range" min="0.25" max="2.50" step="0.05" value="1.00" />
      </div>
      <div class="control-item" data-hl="kernel-slice">
        <div class="control-label">
          <span>Period $p$ (Periodic kernel)</span>
          <span class="control-val" id="val-gpc-per">p = 2.0</span>
        </div>
        <input id="sl-gpc-per" type="range" min="1.0" max="4.0" step="0.2" value="2.0" />
      </div>
    </div>
    <div class="eq-bridge" id="gpc-eq"></div>
  </div>

  $$\hl{cov-band}{teal}{k_{\mathrm{RBF}}(d)} = e^{-\frac{d^2}{2\ell^2}}, \qquad \hl{kernel-slice}{amber}{k_{\mathrm{M3/2}}(d)} = \Bigl(1 + \frac{\sqrt{3}d}{\ell}\Bigr)e^{-\frac{\sqrt{3}d}{\ell}}, \qquad k_{\mathrm{Per}}(d) = \exp\!\Bigl(-\frac{2\sin^2(\pi d/p)}{\ell^2}\Bigr)$$

  <div class="aha-box">
    <span class="aha-label">Off-Diagonal Structure Encodes Your Entire Structural Prior</span>
    At lag $d = 1.0$ with $\ell = 1.0$, RBF keeps correlation at <strong>0.6065</strong>,
    Mat&eacute;rn 3/2 drops faster near the origin to <strong>0.4834</strong> (allowing
    realistic physical kinks because its second derivative is discontinuous), and Periodic
    with $p = 2.0$ plunges to <strong>0.1353</strong> at the half-period before snapping
    right back to <code>1.000</code> at $d = 2.0$ (visible as glowing parallel stripes in
    the matrix!). Designing a kernel is literally sketching the correlation matrix you
    believe nature generates.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Compare RBF, Mat&eacute;rn 3/2 &amp; Periodic correlations (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="gp-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="gp-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="gp-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>d &lt;- c(0.0, 0.5, 1.0, 2.0); ell &lt;- 1.0; p &lt;- 2.0
rbf  &lt;- exp(-0.5 * (d / ell)^2)
m32  &lt;- (1 + sqrt(3) * d / ell) * exp(-sqrt(3) * d / ell)
per  &lt;- exp(-2 * sin(pi * d / p)^2 / ell^2)
data.frame(d = d, rbf = round(rbf, 4), matern32 = round(m32, 4), periodic = round(per, 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="gp-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
ell, p = 1.0, 2.0
for d in (0.0, 0.5, 1.0, 2.0):
    rbf = math.exp(-0.5 * (d / ell)**2)
    m32 = (1 + math.sqrt(3) * d / ell) * math.exp(-math.sqrt(3) * d / ell)
    per = math.exp(-2 * math.sin(math.pi * d / p)**2 / ell**2)
    print(f"d={d:.1f}  rbf={rbf:.4f}  matern32={m32:.4f}  periodic={per:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Marginal Likelihood Tuning: Automatic Occam&rsquo;s Razor Over $\ell$</h2>
  <p>
    How should we choose the length-scale $\ell$ without cross-validation guesswork? In
    <a href="#/topic/bayesian-model-comparison">Bayesian Model Comparison</a>, MacKay showed
    that marginal likelihood $\log p(\mathbf{y} \mid \mathbf{x}, \ell)$ automatically
    balances <em>fit</em> against <em>complexity</em>. For a Gaussian Process, that exact
    evidence pops out in closed form as three terms:
    data fit ($-\tfrac{1}{2}\mathbf{y}^\top K_y^{-1}\mathbf{y}$), complexity
    ($-\tfrac{1}{2}\log |K_y|$), and a constant ($-\tfrac{n}{2}\log 2\pi$).
  </p>
  <p>
    Drag $\ell$ from <strong>0.25 (Overfit)</strong> through <strong>1.76 (Optimal)</strong>
    to <strong>2.80 (Underfit)</strong> below and watch the two rival forces collide on the
    left while the mini posterior ribbon morphs on the right:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Log Marginal Likelihood $\log p(\mathbf{y} \mid \mathbf{x}, \ell)$ Tradeoff</span>
      <div class="viz-presets" role="group" aria-label="Length-scale tuning presets">
        <button type="button" class="pill gpm-preset" data-ell="0.25" aria-pressed="false">Overfit (&ell;=0.25)</button>
        <button type="button" class="pill gpm-preset" data-ell="1.76" aria-pressed="true">Optimal (&ell;*=1.76)</button>
        <button type="button" class="pill gpm-preset" data-ell="2.80" aria-pressed="false">Underfit (&ell;=2.80)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-gp-mll" class="viz-canvas" style="height: 335px;"
        aria-label="Two-panel GP hyperparameter tuning chart showing log marginal likelihood, data-fit term, and log-determinant complexity term across length-scale on the left, paired with the live posterior curve at the active length-scale on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="gp-lml"><span class="swatch" id="sw-gpm-lml"></span>Total $\log p(\mathbf{y} \mid \mathbf{x}, \ell)$</span>
        <span class="legend-item" data-hl="gp-fit-term"><span class="swatch" id="sw-gpm-fit"></span>Data fit $-\tfrac{1}{2}\mathbf{y}^\top K_y^{-1}\mathbf{y}$</span>
        <span class="legend-item" data-hl="gp-occam-term"><span class="swatch" id="sw-gpm-occ"></span>Complexity $-\tfrac{1}{2}\log|K_y|$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="gpm-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="gp-lml">
        <div class="control-label">
          <span>Active length-scale $\ell$</span>
          <span class="control-val" id="val-gpm-ell">&ell; = 1.76</span>
        </div>
        <input id="sl-gpm-ell" type="range" min="0.25" max="3.00" step="0.01" value="1.76" />
      </div>
    </div>
    <div class="eq-bridge" id="gpm-eq"></div>
  </div>

  $$\hl{gp-lml}{teal}{\log p(\mathbf{y} \mid \mathbf{x}, \ell)} \;=\; \underbrace{\hl{gp-fit-term}{blue}{-\tfrac{1}{2}\mathbf{y}^\top K_y^{-1}\mathbf{y}}}_{\text{data fit}} \;+\; \underbrace{\hl{gp-occam-term}{crimson}{-\tfrac{1}{2}\log |K_y|}}_{\text{Occam / volume term}} \;-\; \tfrac{n}{2}\log(2\pi)$$

  <div class="aha-box">
    <span class="aha-label">Why Short Length-Scales Lose Even When They Hit Every Dot</span>
    On this 9-point wave ($\sigma_n = 0.12$), a twitchy <strong>Overfit ($\ell = 0.25$)</strong>
    GP effortlessly threads near every observation (fit $= -1.814$), yet its diagonal-like
    covariance matrix packs a huge determinant, sinking its complexity term to
    <strong>$-0.064$</strong> and dragging net evidence down to <strong>$-10.149$</strong>!
    Stretched to <strong>Underfit ($\ell = 2.80$)</strong>, the complexity term climbs to
    <strong>$+10.612$</strong> (simpler smooth matrices compress into tiny volume), but the
    stiff curve can&rsquo;t bend through the wave, crashing data fit to
    <strong>$-13.550$</strong> (net $-11.208$). Right in the goldilocks valley at
    <strong>$\ell^* = 1.76$</strong>, the evidence peaks at <strong>$-3.062$</strong>&mdash;the
    exact continuous sibling of the bias&ndash;variance sweep in
    <a href="#/topic/bias-variance-tradeoff">Bias&ndash;Variance Tradeoff</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact GP log marginal likelihood decomposition (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="gp-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="gp-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="gp-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>x &lt;- c(-3.2,-2.3,-1.5,-0.7,0.1,0.9,1.8,2.7,3.4)
y &lt;- c(0.18,0.72,0.96,0.52,-0.15,-0.84,-0.92,-0.25,0.56); sn &lt;- 0.12
lml &lt;- function(ell) { K &lt;- exp(-0.5 * outer(x, x, "-")^2 / ell^2) + diag(sn^2, length(x))
  L &lt;- chol(K); alpha &lt;- backsolve(L, forwardsolve(t(L), y))
  fit &lt;- -0.5 * sum(y * alpha); comp &lt;- -sum(log(diag(L)))
  c(ell = ell, fit = round(fit, 3), comp = round(comp, 3),
    lml = round(fit + comp - 0.5 * length(x) * log(2 * pi), 3)) }
t(sapply(c(0.25, 0.60, 1.20, 1.76, 2.80), lml))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="gp-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
x = np.array([-3.2,-2.3,-1.5,-0.7,0.1,0.9,1.8,2.7,3.4])
y = np.array([0.18,0.72,0.96,0.52,-0.15,-0.84,-0.92,-0.25,0.56]); sn = 0.12
for ell in (0.25, 0.60, 1.20, 1.76, 2.80):
    K = np.exp(-0.5 * (x[:, None] - x[None, :])**2 / ell**2) + sn**2 * np.eye(len(x))
    L = np.linalg.cholesky(K); alpha = np.linalg.solve(L.T, np.linalg.solve(L, y))
    fit, comp = -0.5 * float(y @ alpha), -float(np.sum(np.log(np.diag(L))))
    print(f"ell={ell:4.2f}  fit={fit:7.3f}  comp={comp:6.3f}  lml={fit+comp-0.5*len(x)*np.log(2*np.pi):7.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="gp-q1" data-answer="a">
    <p class="quiz-q">
      1. In a noiseless Gaussian Process ($\sigma_n \to 0$) with an RBF kernel, what happens
      to the posterior uncertainty ribbon $\pm 2\sigma^*(x)$ right at an observed point $x_i$
      versus far away from all observations?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It pinches to zero width at every observed $x_i$ and smoothly relaxes back to the prior band $\pm 2\sigma_f$ far away from the data.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It stays completely flat everywhere at width $\pm 2\sigma_f$ because the kernel doesn&rsquo;t depend on $\mathbf{y}$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It grows widest at the observed points and shrinks to zero at infinity.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="gp-q2" data-answer="b">
    <p class="quiz-q">
      2. At lag $d = 1.0$ with length-scale $\ell = 1.0$, which kernel displays glowing
      off-diagonal repeating stripes in the covariance matrix $K$ and drops all the way to
      $0.1353$ at $d = 1.0$ (with period $p = 2.0$)?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The RBF kernel, which decays monotonically to zero as $d$ grows.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        The Periodic kernel, which dips at half-period $d = p/2$ and rebounds to $1.0$ at every full period $d = p$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The Mat&eacute;rn 3/2 kernel, which has no off-diagonal entries.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="gp-q3" data-answer="c">
    <p class="quiz-q">
      3. Why does GP log marginal likelihood prefer $\ell^* = 1.76$ ($\mathrm{lml} = -3.062$)
      over a very short length-scale $\ell = 0.25$ ($\mathrm{lml} = -10.149$)?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because $\ell = 0.25$ cannot pass near the data points.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because $\log |K_y|$ is ignored when optimizing length-scale.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because $-\tfrac{1}{2}\log |K_y|$ acts as an automatic Occam penalty against overly flexible short-$\ell$ covariance matrices whose predictive mass spreads across wildly wiggly functions.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
