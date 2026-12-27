<section class="prose">
  <h2><span class="sec-num">01</span>Expanding Loss Ellipses: Smooth $L_2$ Ball vs. Pointy $L_1$ Diamond</h2>
  <p>
    In <a href="#/topic/linear-regression-geometry">Linear Regression as Orthogonal Projection</a>,
    ordinary least squares (OLS) drops a shadow straight onto the predictor span with zero
    limit on how large the coefficients $\boldsymbol{\beta} = (\beta_1, \beta_2)^\top$ can grow.
    When predictors correlate or samples are small, unconstrained weights inflate variance.
    To calm them down, draw a hard budget fence around the origin and inflate the elliptical
    squared-error contours around $\hat{\boldsymbol{\beta}}_{\mathrm{OLS}}$ until a contour
    <em>first kisses</em> the fence.
  </p>
  <p>
    Drag the unconstrained peak $\hat{\boldsymbol{\beta}}_{\mathrm{OLS}}$ on either panel
    below (or adjust budget $t$ and correlation $r$). Notice the geometric miracle: the
    smooth <strong>Ridge ($L_2$) circle</strong> lets the ellipse kiss at a slanted tangent
    where both weights stay nonzero, while the pointy <strong>Lasso ($L_1$) diamond</strong>
    catches the expanding ellipse squarely on an axis corner, snapping $\beta_2$ to exact zero:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Loss Ellipses Kissing an $L_2$ Circle vs. an $L_1$ Diamond</span>
      <div class="viz-presets" role="group" aria-label="Ridge versus Lasso geometry presets">
        <button type="button" class="pill reg-preset" data-preset="corner" aria-pressed="true">Corner Hit (r=0.65)</button>
        <button type="button" class="pill reg-preset" data-preset="uncorr" aria-pressed="false">Uncorrelated (r=0)</button>
        <button type="button" class="pill reg-preset" data-preset="collinear" aria-pressed="false">Collinear (r=0.85)</button>
        <button type="button" class="pill reg-preset" data-preset="active" aria-pressed="false">Both Active</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-reg-geo" class="viz-canvas" style="height: 345px;"
        aria-label="Interactive two-panel visualization comparing elliptical squared-error contours around a draggable OLS center expanding to touch a circular L2 Ridge budget on the left versus a diamond L1 Lasso budget on the right, highlighting exact corner sparsity"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="ridge-shrink"><span class="swatch" id="sw-reg-l2"></span>Ridge $L_2$ ball ($\|\boldsymbol{\beta}\|_2 \le t$)</span>
        <span class="legend-item" data-hl="soft-threshold"><span class="swatch" id="sw-reg-l1"></span>Lasso $L_1$ diamond ($\|\boldsymbol{\beta}\|_1 \le t$)</span>
        <span class="legend-item"><span class="swatch" id="sw-reg-ols"></span>OLS center $\hat{\boldsymbol{\beta}}_{\mathrm{OLS}}$ (drag!)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="reg-geo-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="budget-radius">
        <div class="control-label">
          <span>Budget radius $t$ (smaller = stronger penalty)</span>
          <span class="control-val" id="val-reg-t">1.25</span>
        </div>
        <input id="sl-reg-t" type="range" min="0.40" max="2.60" step="0.05" value="1.25" />
      </div>
      <div class="control-item" data-hl="hessian-tilt">
        <div class="control-label">
          <span>Feature correlation $r$ (tilts ellipses)</span>
          <span class="control-val" id="val-reg-r">+0.65</span>
        </div>
        <input id="sl-reg-r" type="range" min="-0.85" max="0.85" step="0.05" value="0.65" />
      </div>
    </div>
    <div class="eq-bridge" id="reg-geo-eq"></div>
  </div>

  $$\min_{\boldsymbol{\beta}}\; (\boldsymbol{\beta} - \hat{\boldsymbol{\beta}}_{\mathrm{OLS}})^\top \hl{hessian-tilt}{amber}{H} (\boldsymbol{\beta} - \hat{\boldsymbol{\beta}}_{\mathrm{OLS}}) \quad \text{subject to} \quad \hl{budget-radius}{purple}{\|\boldsymbol{\beta}\|_p \le t} \quad (p = 2 \;\text{Ridge},\;\; p = 1 \;\text{Lasso})$$

  <div class="aha-box">
    <span class="aha-label">Corners Create Exact Zeros &mdash; Smoothness Shrinks Gently</span>
    The contours of squared error are precisely the Gaussian ellipses from
    <a href="#/topic/multivariate-normal-ellipses">Multivariate Normal &amp; Precision Ellipses</a>,
    tilted by feature correlation $r$. At the default <strong>Corner Hit</strong> preset
    ($\hat{\boldsymbol{\beta}}_{\mathrm{OLS}} = (2.10, 0.70)$, $r = 0.65$, $t = 1.25$),
    Ridge kisses the smooth circle at $(1.045, 0.687)$ with loss $Q = 1.133$&mdash;both
    coefficients stay comfortably nonzero. Lasso&rsquo;s diamond juts sharply out along the
    axes, so the expanding ellipse slams into the tip $(1.250, 0.000)$ with loss $Q = 1.986$:
    a built-in feature selector! Notice that by Lagrange duality, tightening the budget $t$
    is strictly equivalent to increasing the penalty weight $\lambda$ in
    $\min_{\boldsymbol{\beta}}\|\mathbf{y} - X\boldsymbol{\beta}\|_2^2 + \lambda\|\boldsymbol{\beta}\|_p^p$.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact 2D Ridge (circle) vs. Lasso (diamond) corner hit (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="reg-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="reg-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="reg-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>r &lt;- 0.65; t &lt;- 1.25; b_ols &lt;- c(2.1, 0.7); H &lt;- matrix(c(1, r, r, 1), 2, 2)
ridge &lt;- function(lam) as.vector(solve(H + lam * diag(2), H %*% b_ols))
lam_r &lt;- uniroot(function(l) sqrt(sum(ridge(l)^2)) - t, c(0, 50))$root
b_r &lt;- ridge(lam_r); qv &lt;- function(b) as.numeric(t(b - b_ols) %*% H %*% (b - b_ols))
pts &lt;- list(c(t,0), c(-t,0), c(0,t), c(0,-t))
for (s1 in c(-1,1)) for (s2 in c(-1,1)) { v &lt;- c(s1,-s2); p0 &lt;- c(0, s2*t)
  u &lt;- max(0, min(t, -sum(v*(H%*%(p0-b_ols))) / sum(v*(H%*%v)))); pts[[length(pts)+1]] &lt;- p0+u*v }
b_l &lt;- pts[[which.min(sapply(pts, qv))]]
c(r1=round(b_r[1],3), r2=round(b_r[2],3), l1=round(b_l[1],3), l2=round(b_l[2],3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="reg-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
r, t, b_ols = 0.65, 1.25, np.array([2.1, 0.7]); H = np.array([[1.0, r], [r, 1.0]])
lo, hi = 0.0, 50.0
for _ in range(50):
    mid = 0.5 * (lo + hi); br = np.linalg.solve(H + mid * np.eye(2), H @ b_ols)
    lo, hi = (mid, hi) if np.linalg.norm(br) &gt; t else (lo, mid)
pts = [np.array([t,0]), np.array([-t,0]), np.array([0,t]), np.array([0,-t])]
for s1 in (-1,1):
    for s2 in (-1,1):
        v, p0 = np.array([s1,-s2]), np.array([0, s2*t])
        pts.append(p0 + np.clip(-(v@H@(p0-b_ols))/(v@H@v), 0, t)*v)
bl = min(pts, key=lambda b: (b - b_ols) @ H @ (b - b_ols))
print(f"Ridge=({br[0]:.3f}, {br[1]:.3f})  Lasso=({bl[0]:.3f}, {bl[1]:.3f})")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Bayesian Priors &amp; Coefficient Paths: Gaussian ($L_2$) vs. Laplace ($L_1$)</h2>
  <p>
    Flip the constraint into probability language via
    <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating</a>. Adding a
    penalty $\lambda\|\boldsymbol{\beta}\|_p^p$ to negative log-likelihood is literally
    finding the <strong>maximum a posteriori (MAP)</strong> peak under a prior centered at
    zero: Ridge imposes a smooth <strong>Gaussian bell</strong>
    $p(\beta) \propto e^{-\frac{\lambda}{2}\beta^2}$, while Lasso imposes a spiky
    <strong>Laplace tent</strong> $p(\beta) \propto e^{-\lambda|\beta|}$ with a sharp cusp
    right at $\beta = 0$.
  </p>
  <p>
    On the left, watch how the Laplace cusp carves out a flat dead-zone
    $[-\lambda, +\lambda]$ that snaps tiny weights to exact zero while Ridge scales every
    weight proportionally. On the right, toggle between <strong>Lasso ($L_1$)</strong>,
    <strong>Ridge ($L_2$)</strong>, and <strong>Compare Both</strong> across a 5-feature
    regression (2 true signals, 3 pure noise features) as penalty $\lambda$ rises:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">1D Shrinkage Rules &amp; 5-Feature Regularization Paths</span>
      <div class="viz-presets" role="group" aria-label="Regularization path mode selector">
        <button type="button" class="pill rp-mode" data-mode="lasso" aria-pressed="true">Lasso (L&#x2081;)</button>
        <button type="button" class="pill rp-mode" data-mode="ridge" aria-pressed="false">Ridge (L&#x2082;)</button>
        <button type="button" class="pill rp-mode" data-mode="both" aria-pressed="false">Compare Both</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-reg-path" class="viz-canvas" style="height: 345px;"
        aria-label="Two-panel visualization showing 1D Ridge proportional shrinkage versus Lasso soft-thresholding with a shaded zero dead-zone on the left, paired with 5-feature coefficient regularization paths against penalty lambda on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-rp-sig"></span>True signals ($x_1, x_2$)</span>
        <span class="legend-item"><span class="swatch" id="sw-rp-noise"></span>Noise features ($x_3, x_4, x_5$)</span>
        <span class="legend-item" data-hl="penalty-lambda"><span class="swatch" id="sw-rp-cur" style="height:2px;border-top:2px dashed;background:none;"></span>Active penalty $\lambda$ / dead-zone</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="rp-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="penalty-lambda">
        <div class="control-label">
          <span>Penalty strength $\lambda$</span>
          <span class="control-val" id="val-rp-lam">0.35</span>
        </div>
        <input id="sl-rp-lam" type="range" min="0.00" max="1.60" step="0.02" value="0.35" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Observation noise $\sigma$</span>
          <span class="control-val" id="val-rp-sig">0.55</span>
        </div>
        <input id="sl-rp-sig" type="range" min="0.20" max="1.20" step="0.05" value="0.55" />
      </div>
    </div>
    <div class="eq-bridge" id="rp-eq"></div>
  </div>

  $$\hl{ridge-shrink}{blue}{\hat{\beta}_{\mathrm{Ridge}}} = \frac{\hat{\beta}_{\mathrm{OLS}}}{1 + \hl{penalty-lambda}{crimson}{\lambda}}, \qquad \hat{\beta}_{\mathrm{Lasso}} = \mathrm{sign}(\hat{\beta}_{\mathrm{OLS}})\hl{soft-threshold}{teal}{\max\!\bigl(0,\; |\hat{\beta}_{\mathrm{OLS}}| - \lambda\bigr)}$$

  <div class="aha-box">
    <span class="aha-label">Soft-Thresholding vs. Proportional Scaling</span>
    In <a href="#/topic/bias-variance-tradeoff">Bias&ndash;Variance Tradeoff: Archery &amp; Bullseyes</a>,
    we saw that trading a sliver of shrinkage bias can slash variance dramatically. On our
    5-feature standardized example ($\sigma = 0.55$, $\lambda = 0.35$), Ridge scales every
    feature gently toward zero, leaving all 5 nonzero $(0.977, -0.725, 0.216, 0.010, 0.175)$.
    Lasso applies soft-thresholding, dropping all 3 noise weights cleanly to zero while
    preserving the two genuine signals $(1.122, -0.632, 0, 0, 0)$. <strong>Zero Lies caveat:</strong>
    first, Lasso&rsquo;s sparsity is strictly a property of the <em>MAP mode</em> at the
    Laplace tent&rsquo;s sharp peak&mdash;the full Bayesian posterior <em>mean</em> under a
    Laplace prior is smooth and never hits exact zero. Second, when two true features are
    heavily correlated, Lasso arbitrarily picks one and drops its twin, whereas Ridge shares
    weight evenly between them (motivating Elastic Net, which mixes $L_1$ and $L_2$).
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; 1D shrinkage &amp; 5-feature Lasso coordinate descent vs. Ridge (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="reg-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="reg-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="reg-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>n &lt;- 24; t &lt;- seq(-1, 1, length.out = n)
Xr &lt;- cbind(sin(2*t), cos(3.1*t), 0.55*sin(2*t)+0.835*sin(4.8*t), cos(6.7*t), sin(8.9*t))
X &lt;- scale(Xr) * sqrt(n / (n - 1)); e &lt;- sin(13.7*t^2+3.1*t)+0.7*cos(29.3*t-0.5)
y &lt;- as.vector(X %*% c(1.5, -1.1, 0, 0, 0) + 0.55 * (e - mean(e)) / sd(e)); lam &lt;- 0.35
b_r &lt;- as.vector(solve(crossprod(X) / n + lam * diag(5), crossprod(X, y) / n))
b_l &lt;- rep(0, 5); for (it in 1:120) for (j in 1:5) {
  z &lt;- sum(X[,j] * (y - X %*% b_l + X[,j]*b_l[j])) / n; b_l[j] &lt;- sign(z) * max(0, abs(z) - lam) }
list(ridge = round(b_r, 3), lasso = round(b_l, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="reg-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
n, t = 24, np.linspace(-1, 1, 24)
Xr = np.column_stack([np.sin(2*t), np.cos(3.1*t), 0.55*np.sin(2*t)+0.835*np.sin(4.8*t), np.cos(6.7*t), np.sin(8.9*t)])
X = (Xr - Xr.mean(0)) / Xr.std(0); e = np.sin(13.7*t**2+3.1*t)+0.7*np.cos(29.3*t-0.5)
y = X @ np.array([1.5, -1.1, 0, 0, 0]) + 0.55 * (e - e.mean()) / e.std(); lam = 0.35
b_r = np.linalg.solve(X.T @ X / n + lam * np.eye(5), X.T @ y / n)
b_l = np.zeros(5)
for _ in range(120):
    for j in range(5): z = X[:,j] @ (y - X@b_l + X[:,j]*b_l[j]) / n; b_l[j] = np.sign(z)*max(0.0, abs(z)-lam)
print("ridge:", np.round(b_r, 3), "lasso:", np.round(b_l, 3))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>MacKay&rsquo;s Evidence &amp; Automatic Relevance Determination (ARD)</h2>
  <p>
    How should you pick $\lambda$ without carving away precious data for cross-validation&mdash;and
    can a <em>pure Gaussian</em> prior ever prune irrelevant features to zero? In
    <em>Information Theory, Inference, and Learning Algorithms</em> (Ch.&nbsp;28 &amp; 41),
    David MacKay answers both with the <strong>Bayesian evidence framework</strong>. First,
    treat $\lambda = \alpha\sigma^2$ as a hyperparameter controlling prior precision
    $\alpha$ on $\boldsymbol{\beta} \sim \mathcal{N}(\mathbf{0}, \alpha^{-1} I_p)$, and
    maximize the marginal likelihood $p(\mathbf{y} \mid \lambda)$ directly on the training
    data (Type-II ML / Empirical Bayes).
  </p>
  <p>
    Better yet, give <em>each feature its own precision</em> $\alpha_j$
    (<strong>Automatic Relevance Determination, ARD</strong>). Step through the fixed-point
    updates on the right: whenever a noise feature fails to justify its Occam volume penalty,
    $\alpha_j \to \infty$, crushing its prior variance to zero and pruning $\mu_j \to 0$
    without a single $L_1$ diamond corner:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">MacKay&rsquo;s Evidence Tuning ($\lambda$) &amp; Per-Feature ARD Pruning</span>
      <div class="viz-presets" role="group" aria-label="Evidence and ARD dataset presets and iteration controls">
        <button type="button" class="pill ard-preset" data-preset="2sig" aria-pressed="true">2 Signal + 4 Noise</button>
        <button type="button" class="pill ard-preset" data-preset="3sig" aria-pressed="false">3 Signal + 3 Noise</button>
        <button type="button" class="pill ard-preset" data-preset="high" aria-pressed="false">High Noise (&sigma;=1.4)</button>
        <button type="button" class="pill ard-act" data-act="step">Step +1</button>
        <button type="button" class="pill ard-act" data-act="reset">Reset</button>
        <button type="button" class="pill ard-act" data-act="conv">Converge (25)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-reg-ard" class="viz-canvas" style="height: 345px;"
        aria-label="Two-panel visualization showing exact Bayesian marginal log-evidence peaking near the oracle Expected Test MSE minimum over log10 lambda on the left, paired with a 6-feature bar chart comparing OLS weights against MacKay ARD posterior means and relevance scores gamma_j on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-ard-ev"></span>Log Evidence $\log p(\mathbf{y} \mid \lambda)$ / ARD $\mu_j$</span>
        <span class="legend-item"><span class="swatch" id="sw-ard-mse" style="height:2px;border-top:2px dashed;background:none;"></span>Oracle Expected Test MSE</span>
        <span class="legend-item"><span class="swatch" id="sw-ard-ols"></span>Unregularized OLS $\hat{\beta}_j$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ard-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>ARD fixed-point iteration</span>
          <span class="control-val" id="val-ard-iter">iter = 20</span>
        </div>
        <input id="sl-ard-iter" type="range" min="0" max="25" step="1" value="20" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Observation noise SD $\sigma$</span>
          <span class="control-val" id="val-ard-sig">1.00</span>
        </div>
        <input id="sl-ard-sig" type="range" min="0.40" max="1.50" step="0.05" value="1.00" />
      </div>
    </div>
    <div class="eq-bridge" id="ard-eq"></div>
  </div>

  $$\hl{eff-params}{teal}{\gamma_j} = 1 - \alpha_j \Sigma_{jj}, \qquad \hl{ard-precision}{crimson}{\alpha_j^{\mathrm{new}}} = \frac{\gamma_j}{\mu_j^2}, \qquad \Sigma = \bigl(\mathrm{diag}(\boldsymbol{\alpha}) + \sigma^{-2} X^\top X\bigr)^{-1}$$

  <div class="aha-box">
    <span class="aha-label">One Evidence Integral, Two Superpowers</span>
    On the default <strong>2 Signal + 4 Noise</strong> dataset ($n = 16$, $p = 6$,
    $\sigma = 1.00$), isotropic log-evidence peaks at $\lambda^* = 8.41$ ($\log p = -26.82$,
    effective parameters $\gamma = 3.37$), landing right near the oracle Expected Test MSE
    valley ($\lambda_{\mathrm{opt}} = 4.07$: 1.297 vs. 1.268, beating OLS&rsquo;s 1.375)
    <em>without touching a validation set</em>! Now look at ARD on the right: by iteration
    20, all 4 irrelevant predictors drop cleanly to 0.000 ($\gamma_j = 0$,
    $\alpha_j \to \infty$), while the two true signals stand tall at $(0.864, -0.451)$ with
    effective count $\sum \gamma_j = 1.73$. Switch to <strong>3 Signal + 3 Noise</strong> to
    watch all three active signals survive $(0.938, -0.451, 0.571)$ while the three noise
    bars evaporate. <strong>Zero Lies caveat:</strong> evidence maximization (Type-II ML)
    plugs in the point-estimate mode of $\boldsymbol{\alpha}$ instead of integrating over
    hyperparameter uncertainty. When $p \gg n$ or a true signal hides deep in noise, the
    non-convex ARD surface can over-prune a weak real feature&mdash;just like cross-validated
    Lasso.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Isotropic evidence peak &amp; 25-step MacKay ARD loop (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="reg-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="reg-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="reg-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>n &lt;- 16; p &lt;- 6; t &lt;- seq(-1, 1, length.out = n)
Xr &lt;- cbind(sin(2*t), cos(3.1*t), 0.8*sin(2*t)+0.6*sin(4.7*t), 0.75*cos(3.1*t)+0.66*cos(6.5*t), 0.7*sin(4.7*t)+0.71*sin(8.3*t), cos(10.1*t))
X &lt;- scale(Xr) * sqrt(n/(n-1)); e &lt;- sin(13.7*t^2+3.1*t)+0.7*cos(29.3*t-0.5)
y &lt;- as.vector(X %*% c(1, -0.8, 0, 0, 0, 0) + (e - mean(e))/sd(e)); a &lt;- rep(1, p); XtX &lt;- crossprod(X); Xty &lt;- crossprod(X, y)
for (it in 1:25) { S &lt;- solve(diag(a) + XtX); mu &lt;- as.vector(S %*% Xty)
  g &lt;- pmax(1e-6, 1 - a * diag(S)); a &lt;- pmin(1e6, g / pmax(mu^2, 1e-12)) }
lams &lt;- 10^seq(-1, 2.5, length.out=101); ev &lt;- sapply(lams, function(l) { C &lt;- diag(n)+tcrossprod(X)/l; -0.5*(n*log(2*pi)+determinant(C,TRUE)$modulus+sum(y*solve(C,y))) })
list(lam_star = round(lams[which.max(ev)], 2), mu_ARD = round(mu, 3), sum_g = round(sum(g), 2))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="reg-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
n, p, t = 16, 6, np.linspace(-1, 1, 16)
Xr = np.column_stack([np.sin(2*t), np.cos(3.1*t), 0.8*np.sin(2*t)+0.6*np.sin(4.7*t), 0.75*np.cos(3.1*t)+0.66*np.cos(6.5*t), 0.7*np.sin(4.7*t)+0.71*np.sin(8.3*t), np.cos(10.1*t)])
X = (Xr - Xr.mean(0))/Xr.std(0); e = np.sin(13.7*t**2+3.1*t)+0.7*np.cos(29.3*t-0.5)
y = X @ np.array([1, -0.8, 0, 0, 0, 0]) + (e - e.mean())/e.std(); a, XtX, Xty = np.ones(p), X.T@X, X.T@y
for _ in range(25):
    S = np.linalg.inv(np.diag(a) + XtX); mu = S @ Xty; g = np.maximum(1e-6, 1 - a*np.diag(S)); a = np.minimum(1e6, g/np.maximum(mu**2, 1e-12))
lams = np.logspace(-1, 2.5, 101); ev = [-0.5*(n*np.log(2*np.pi)+np.linalg.slogdet(C:=np.eye(n)+X@X.T/l)[1]+y@np.linalg.solve(C,y)) for l in lams]
print(f"lam*={lams[np.argmax(ev)]:.2f} mu_ARD={np.round(mu,3)} sum_g={g.sum():.2f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="reg-q1" data-answer="c">
    <p class="quiz-q">
      1. Why does constraining $\|\boldsymbol{\beta}\|_1 \le t$ (Lasso) routinely set
      coefficients to exact zero, whereas constraining $\|\boldsymbol{\beta}\|_2 \le t$
      (Ridge) almost never does?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because Ridge uses a smaller penalty $\lambda$ than Lasso for the same budget $t$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because the $L_1$ diamond has strictly larger area than the $L_2$ circle of radius $t$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because the $L_1$ diamond has sharp corners sitting directly on the coordinate axes where expanding loss ellipses first kiss cleanly, whereas the smooth $L_2$ circle has no corners.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="reg-q2" data-answer="b">
    <p class="quiz-q">
      2. In MacKay&rsquo;s Automatic Relevance Determination (ARD), every coefficient has a
      smooth <em>Gaussian</em> prior $\beta_j \sim \mathcal{N}(0, \alpha_j^{-1})$. How can it
      still prune irrelevant noise features down to zero without an $L_1$ diamond?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It deletes whichever feature has the smallest OLS coefficient after a single step.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Maximizing marginal likelihood $p(\mathbf{y} \mid \boldsymbol{\alpha})$ drives prior precision $\alpha_j \to \infty$ (shrinking variance $\alpha_j^{-1} \to 0$) on noise features whose fit fails to pay for their Occam volume penalty, pinning $\mu_j \to 0$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because multiplying two Gaussian densities automatically produces a Laplace cusp at zero.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
