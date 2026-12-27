<section class="prose">
  <h2><span class="sec-num">01</span>Two Worlds, One Right Triangle: Data Space vs. Observation Space</h2>
  <p>
    Most textbooks introduce ordinary least squares (OLS) as a calculus chore: differentiate
    a sum of squared errors, set the derivative to zero, and memorize a formula. Step back
    into <strong>observation space</strong> $\mathbb{R}^n$ and the calculus vanishes! Your
    entire column of outcomes $\mathbf{y}$ is just <em>one arrow</em>; your predictor column
    $\mathbf{x}$ defines <em>one line</em> through the origin. Picking a slope $\beta$ picks
    a point $\beta\mathbf{x}$ along that line&mdash;and the residual vector
    $\mathbf{e}(\beta) = \mathbf{y} - \beta\mathbf{x}$ stretches from that point up to the
    tip of $\mathbf{y}$.
  </p>
  <p>
    Drag the slope $\beta$ away from OLS below (or orbit the 3D arrow picture on the right)
    and watch both worlds lock together: the total area of the crimson squares on the left
    equals the squared length $\|\mathbf{e}\|^2$ on the right, minimized at the exact moment
    $\mathbf{e}$ drops straight down at <strong>90&deg;</strong>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Data Space vs. $\mathbb{R}^3$ Observation Space &mdash; Casting the 90&deg; Shadow</span>
      <div class="viz-presets" role="group" aria-label="Slope and signal-to-noise presets">
        <button type="button" class="pill sh-preset" data-preset="ols">Snap to OLS (90&deg;)</button>
        <button type="button" class="pill sh-preset" data-preset="steep">Too Steep</button>
        <button type="button" class="pill sh-preset" data-preset="flat">Too Flat</button>
        <button type="button" class="pill sh-preset" data-preset="tight">High R&sup2; (tight)</button>
        <button type="button" class="pill sh-preset" data-preset="noisy">Low R&sup2; (noisy)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-shadow" class="viz-canvas" style="height: 335px;"
        aria-label="Dual panel showing a 3-point scatterplot with candidate line and squared-error residual squares in Data Space on the left, paired with a pointer-orbitable 3D vector projection diagram showing outcome y, predictor ray span(x), shadow beta x, and perpendicular residual vector e in Observation Space on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-sh-data"></span>Outcome $\mathbf{y}$ / data points</span>
        <span class="legend-item"><span class="swatch" id="sw-sh-hat"></span>OLS shadow $\hat{\mathbf{y}}$ / $\mathrm{span}(\mathbf{x})$</span>
        <span class="legend-item"><span class="swatch" id="sw-sh-cand"></span>Candidate $\beta\mathbf{x}$</span>
        <span class="legend-item" data-hl="ortho-zero"><span class="swatch" id="sw-sh-res"></span>Residual $\mathbf{e} = \mathbf{y} - \beta\mathbf{x}$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="sh-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Candidate slope $\beta$ (drag to tilt line)</span>
          <span class="control-val" id="val-sh-beta">&beta; = 1.40</span>
        </div>
        <input id="sl-sh-beta" type="range" min="-0.50" max="2.50" step="0.02" value="1.40" />
      </div>
      <div class="control-item" data-hl="r2-cosine">
        <div class="control-label">
          <span>Outcome angle $\gamma$ (signal vs. noise)</span>
          <span class="control-val" id="val-sh-gamma">&gamma; = 32&deg;</span>
        </div>
        <input id="sl-sh-gamma" type="range" min="10" max="80" step="1" value="32" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Camera orbit $\psi$ (or drag right panel)</span>
          <span class="control-val" id="val-sh-psi">&psi; = 32&deg;</span>
        </div>
        <input id="sl-sh-psi" type="range" min="-180" max="180" step="2" value="32" />
      </div>
    </div>
    <div class="eq-bridge" id="sh-eq"></div>
  </div>

  $$\|\mathbf{y}\|^2 \;=\; \|\hat{\mathbf{y}}\|^2 + \|\mathbf{e}\|^2 \quad\Longleftrightarrow\quad \hl{ortho-zero}{crimson}{\mathbf{x}^\top (\mathbf{y} - \hat{\beta}\mathbf{x}) = 0} \quad\Longrightarrow\quad R^2 \;=\; \frac{\|\hat{\mathbf{y}}\|^2}{\|\mathbf{y}\|^2} \;=\; \hl{r2-cosine}{blue}{\cos^2 \gamma}$$

  <div class="aha-box">
    <span class="aha-label">Pythagoras Explains Both Least Squares and $R^2$</span>
    By the Pythagorean theorem, the shortest line from the tip of $\mathbf{y}$ to the ray
    $\mathrm{span}(\mathbf{x})$ is the <strong>perpendicular drop</strong>. That single
    right-angle rule $\mathbf{x}^\top \mathbf{e} = 0$ solves for $\hat{\beta}$ instantly
    with zero derivatives! Better yet, because $\mathbf{x}$ and $\mathbf{y}$ are centered,
    the triangle&rsquo;s squared legs turn directly into the ANOVA variance breakdown:
    $\mathrm{TSS} = \mathrm{ESS} + \mathrm{RSS}$, and $R^2$ is literally $\cos^2 \gamma$&mdash;the
    squared cosine of the angle between $\mathbf{x}$ and $\mathbf{y}$ (linking straight to
    correlation $r = \cos\gamma$ in
    <a href="#/topic/covariance-and-correlation">Covariance &amp; Correlation as Shadow Geometry</a>
    and the balance-beam variance split in
    <a href="#/topic/expectation-balance-beam">Random Variables as Mass &amp; Expectation as a Balance Beam</a>).
    <strong>Zero Lies caveat:</strong> $R^2 = \cos^2 \gamma$ requires centered columns (an
    intercept in the model); forcing a regression line through the origin breaks
    $\mathbf{1}^\top \mathbf{e} = 0$ and can distort naive $R^2$.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify 90&deg; orthogonality, Pythagoras &amp; $R^2 = \cos^2\gamma$ (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="lrg-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="lrg-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="lrg-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>x &lt;- c(-1.2, 0.2, 1.0); c_perp &lt;- c(0.8, -2.2, 1.4); gam &lt;- 32 * pi / 180
u_x &lt;- x / sqrt(sum(x^2)); u_p &lt;- c_perp / sqrt(sum(c_perp^2))
y   &lt;- 2.6 * (cos(gam) * u_x + sin(gam) * u_p)
b_hat &lt;- sum(x * y) / sum(x^2); y_hat &lt;- b_hat * x; e &lt;- y - y_hat
r2 &lt;- sum(y_hat^2) / sum(y^2)
c(b_hat = round(b_hat, 3), dot_xe = round(sum(x * e), 10),
  pyth_gap = round(sum(y^2) - sum(y_hat^2) - sum(e^2), 10), R2 = round(r2, 4), cos2 = round(cos(gam)^2, 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="lrg-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
x, c_perp, gam = np.array([-1.2, 0.2, 1.0]), np.array([0.8, -2.2, 1.4]), np.deg2rad(32)
u_x, u_p = x / np.linalg.norm(x), c_perp / np.linalg.norm(c_perp)
y = 2.6 * (np.cos(gam) * u_x + np.sin(gam) * u_p)
b_hat = (x @ y) / (x @ x); y_hat = b_hat * x; e = y - y_hat
r2 = (y_hat @ y_hat) / (y @ y)
print(f"b_hat={b_hat:.3f} dot={x@e:.1e} pyth_gap={y@y-y_hat@y_hat-e@e:.1e} R2={r2:.4f} cos2={np.cos(gam)**2:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Multiple Regression in 3D: Plane Projection &amp; Collinearity Collapse</h2>
  <p>
    Add a second predictor column $\mathbf{x}_2$ and the target line opens into a flat
    <strong>plane</strong> $\mathrm{col}(X) = \mathrm{span}(\mathbf{x}_1, \mathbf{x}_2)$.
    The geometric rule doesn&rsquo;t change a bit: the <strong>hat matrix</strong>
    $H = X(X^\top X)^{-1}X^\top$ drops a plumb line straight from $\mathbf{y}$ onto that
    plane so $\mathbf{e}$ stands perpendicular to <em>both</em> $\mathbf{x}_1$ and
    $\mathbf{x}_2$ simultaneously ($X^\top \mathbf{e} = \mathbf{0}$).
  </p>
  <p>
    Here the two unit predictors sit on the flat $xy$-floor separated by angle $\phi$, while
    $\mathbf{y} = (1.3, 0.9, y_\perp)$ hovers overhead. Drag $\phi$ down toward
    <strong>Collinear Cliff (10&deg;)</strong> and watch an astonishing split: the shadow
    $\hat{\mathbf{y}}$ on the floor <em>doesn&rsquo;t move a millimeter</em>, yet the two
    coordinates $(\hat{\beta}_1, \hat{\beta}_2)$ and their noise cloud explode in opposite
    directions!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">3D Column-Space Plane &mdash; Projection &amp; Collinearity Collapse</span>
      <div class="viz-presets" role="group" aria-label="Predictor angle and residual presets">
        <button type="button" class="pill pl-preset" data-phi="90" data-yp="1.20">Orthogonal (90&deg;)</button>
        <button type="button" class="pill pl-preset" data-phi="35" data-yp="1.20">Correlated (35&deg;)</button>
        <button type="button" class="pill pl-preset" data-phi="10" data-yp="1.20">Collinear Cliff (10&deg;)</button>
        <button type="button" class="pill pl-preset" data-phi="55" data-yp="0.00">In-Plane (e = 0)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-plane" class="viz-canvas" style="height: 340px;"
        aria-label="Dual panel showing a pointer-orbitable 3D span plane spanned by x1 and x2 with outcome vector y, orthogonal shadow y-hat, and perpendicular residual e on the left, paired with signed coefficient bars, VIF badge, and noise-perturbed coefficient scatter cloud on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-pl-y"></span>Outcome $\mathbf{y}$</span>
        <span class="legend-item" data-hl="hat-matrix"><span class="swatch" id="sw-pl-hat"></span>Shadow $\hat{\mathbf{y}} = H\mathbf{y}$</span>
        <span class="legend-item"><span class="swatch" id="sw-pl-e"></span>Residual $\mathbf{e} \perp \mathrm{col}(X)$</span>
        <span class="legend-item"><span class="swatch" id="sw-pl-x1"></span>Predictor $\mathbf{x}_1$</span>
        <span class="legend-item"><span class="swatch" id="sw-pl-x2"></span>Predictor $\mathbf{x}_2$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="pl-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="vif-collinearity">
        <div class="control-label">
          <span>Predictor angle $\phi = \angle(\mathbf{x}_1, \mathbf{x}_2)$</span>
          <span class="control-val" id="val-pl-phi">&phi; = 55&deg;</span>
        </div>
        <input id="sl-pl-phi" type="range" min="8" max="90" step="1" value="55" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Residual height $y_\perp = \|\mathbf{e}\|$</span>
          <span class="control-val" id="val-pl-yp">1.20</span>
        </div>
        <input id="sl-pl-yp" type="range" min="0.00" max="2.40" step="0.05" value="1.20" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Camera orbit (or drag left panel)</span>
          <span class="control-val" id="val-pl-cam">&minus;38&deg;</span>
        </div>
        <input id="sl-pl-cam" type="range" min="-180" max="180" step="2" value="-38" />
      </div>
    </div>
    <div class="eq-bridge" id="pl-eq"></div>
  </div>

  $$\hat{\mathbf{y}} \;=\; \hl{hat-matrix}{amber}{\underbrace{X(X^\top X)^{-1}X^\top}_{H}}\mathbf{y}, \qquad \hat{\boldsymbol{\beta}} \;=\; (X^\top X)^{-1}X^\top \mathbf{y}, \qquad \mathrm{VIF} \;=\; \hl{vif-collinearity}{purple}{\frac{1}{\sin^2 \phi}}$$

  <div class="aha-box">
    <span class="aha-label">Stable Shadow, Exploding Coordinates</span>
    Why does collinearity wreck regression coefficients without hurting in-sample fit? Picture
    trying to reach the spot $(1.3, 0.9)$ on a flat floor using two almost-parallel rulers
    separated by just $\phi = 10^\circ$. You must sprint way out along $+\mathbf{x}_2$
    ($\hat{\beta}_2 \approx +5.18$) and then race almost all the way back along
    $-\mathbf{x}_1$ ($\hat{\beta}_1 \approx -3.80$) just to creep sideways by 0.9! Any tiny
    bump of noise sends both arrows flying along the diagonal&mdash;multiplying their
    sampling variance by $\mathrm{VIF} = 1/\sin^2(10^\circ) \approx 33.2\times$. Yet the
    hat matrix $H$ is <strong>idempotent</strong> ($H^2 = H$): casting the shadow of a
    shadow changes nothing! Notice the direct doorway to
    <a href="#/topic/regularization-ridge-lasso">Ridge vs. Lasso Regularization</a>: adding a
    tiny ridge penalty $\lambda I$ to $X^\top X$ rescues those collapsing coordinates by
    preventing enormous canceling steps, trading a sliver of bias for dramatic stability in
    <a href="#/topic/bias-variance-tradeoff">Bias&ndash;Variance Tradeoff</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Hat matrix $H^2 = H$, orthogonality &amp; collinearity VIF (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="lrg-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="lrg-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="lrg-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>y &lt;- c(1.3, 0.9, 1.2)
solve_phi &lt;- function(deg) {
  p &lt;- deg * pi / 180; X &lt;- cbind(c(1, 0, 0), c(cos(p), sin(p), 0))
  H &lt;- X %*% solve(t(X) %*% X) %*% t(X); b &lt;- solve(t(X) %*% X, t(X) %*% y)
  c(deg = deg, b1 = round(b[1], 2), b2 = round(b[2], 2),
    vif = round(1 / sin(p)^2, 1), idem = round(max(abs(H %*% H - H)), 10))
}
rbind(solve_phi(90), solve_phi(10))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="lrg-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
y = np.array([1.3, 0.9, 1.2])
for deg in (90, 10):
    p = np.deg2rad(deg); X = np.column_stack(([1, 0, 0], [np.cos(p), np.sin(p), 0]))
    XtX_inv = np.linalg.inv(X.T @ X); H = X @ XtX_inv @ X.T; b = XtX_inv @ (X.T @ y)
    print(f"phi={deg:&lt;2} b=({b[0]:.2f}, {b[1]:.2f}) VIF={1/np.sin(p)**2:.1f} idem={np.max(np.abs(H@H-H)):.1e}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Hat-Matrix Leverage $h_{ii}$ &amp; The Outlier Crowbar</h2>
  <p>
    Every observation doesn&rsquo;t pull the shadow equally. Because
    $\hat{y}_i = \sum_j h_{ij} y_j$, the diagonal entry $h_{ii}$ of the hat matrix
    measures how much observation $i$ pulls its <em>own</em> fitted value&mdash;called its
    <strong>leverage</strong>. And across any $n$ observations and $p$ parameters, the
    total leverage budget is fixed forever: $\sum_{i=1}^n h_{ii} = \mathrm{tr}(H) = p$.
  </p>
  <p>
    Grab the crimson point #11 directly on the scatterplot below and drag it around! Compare
    <strong>Center Outlier</strong> (huge vertical residual $e_{11}$, tiny leverage $h_{11}$,
    slope barely twitches) against <strong>High-Lev Lever</strong> (modest residual, huge
    leverage, line snaps dramatically toward it) and <strong>Good Leverage</strong> (far out
    in $x$, right on trend, tiny influence):
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Leverage $h_{ii}$ &amp; Influence &mdash; Drag the Crimson Point</span>
      <div class="viz-presets" role="group" aria-label="Outlier position presets">
        <button type="button" class="pill lev-preset" data-x="3.0" data-y="3.1">Calm Inlier</button>
        <button type="button" class="pill lev-preset" data-x="3.0" data-y="9.0">Center Outlier</button>
        <button type="button" class="pill lev-preset" data-x="9.5" data-y="2.0">High-Lev Lever</button>
        <button type="button" class="pill lev-preset" data-x="9.5" data-y="7.6">Good Leverage</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-leverage" class="viz-canvas" style="height: 330px;"
        aria-label="Dual panel showing a 10-point scatterplot plus a draggable crimson point #11 comparing OLS lines with and without point #11 on the left, paired with a bar chart of hat-matrix leverages h_ii against p/n and 2p/n reference lines plus a Cook's distance readout badge on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-lev-base" style="height:2px;border-top:2px dashed;background:none;"></span>Base fit (10 pts, dashed)</span>
        <span class="legend-item"><span class="swatch" id="sw-lev-with"></span>Full fit (11 pts, solid)</span>
        <span class="legend-item" data-hl="leverage-arm"><span class="swatch" id="sw-lev-out"></span>Draggable point #11 &amp; leverage $h_{11}$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="lev-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="leverage-arm">
        <div class="control-label">
          <span>Point #11 position $x_{11}$ (lever arm)</span>
          <span class="control-val" id="val-lev-x">x = 9.50</span>
        </div>
        <input id="sl-lev-x" type="range" min="0.50" max="11.00" step="0.25" value="9.50" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Point #11 outcome $y_{11}$ (vertical pull)</span>
          <span class="control-val" id="val-lev-y">y = 2.00</span>
        </div>
        <input id="sl-lev-y" type="range" min="-1.00" max="10.00" step="0.25" value="2.00" />
      </div>
    </div>
    <div class="eq-bridge" id="lev-eq"></div>
  </div>

  $$h_{ii} \;=\; \frac{1}{n} + \hl{leverage-arm}{crimson}{\frac{(x_i - \bar{x})^2}{\sum_{j=1}^n (x_j - \bar{x})^2}}, \qquad \hl{trace-budget}{blue}{\sum_{i=1}^n h_{ii}} \;=\; p \;=\; 2, \qquad D_i \;=\; \frac{e_i^2}{p\,s^2}\,\hl{cooks-amplifier}{amber}{\frac{h_{ii}}{(1 - h_{ii})^2}}$$

  <div class="aha-box">
    <span class="aha-label">Zero Lies: Why High-Leverage Points Hide Their Own Crime</span>
    Notice the subtle trap inside $h_{11}$: leverage depends <strong>only on $x$</strong>,
    never on $y$! A lonely point far from $\bar{x}$ behaves like a crowbar&mdash;it bends
    the fitted line straight toward itself, shrinking its <em>own</em> residual
    $e_{11}$ even while wrecking the slope for all 10 clean points! That is why checking
    raw residuals alone misses dangerous levers, whereas <strong>Cook&rsquo;s distance</strong>
    $D_i$ multiplies discrepancy ($e_i^2$) by leverage ($h_{ii}/(1-h_{ii})^2$) to catch
    true influence (for a single far-out point, $h_{11}$ can climb toward 1, leaving
    almost zero residual!). Cross-check against
    <a href="#/topic/interval-rainstorms-and-shuffles">Uncertainty in Estimates: Interval Rainstorms &amp; Permutation Shuffles</a>:
    OLS confidence bands assume homoscedastic, non-pathological points; one unchecked
    crowbar can flip a slope estimate from positive to flat or negative overnight.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Hat-matrix trace budget &amp; outlier vs. lever influence (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="lrg-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="lrg-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="lrg-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>bx &lt;- c(1.0, 1.4, 1.9, 2.3, 2.7, 3.1, 3.6, 4.0, 4.4, 4.9)
by &lt;- c(1.6, 2.2, 2.1, 2.8, 2.7, 3.4, 3.3, 4.0, 3.9, 4.6)
b0_base &lt;- coef(lm(by ~ bx))[2]
probe &lt;- function(x11, y11) {
  x &lt;- c(bx, x11); y &lt;- c(by, y11); fit &lt;- lm(y ~ x)
  h &lt;- hatvalues(fit); c(h11 = round(h[11], 3), trH = sum(h), e11 = round(resid(fit)[11], 2),
                         d_slope = round(coef(fit)[2] - b0_base, 3))
}
rbind(center = probe(3.0, 9.0), lever = probe(9.5, 2.0))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="lrg-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
bx = np.array([1.0, 1.4, 1.9, 2.3, 2.7, 3.1, 3.6, 4.0, 4.4, 4.9])
by = np.array([1.6, 2.2, 2.1, 2.8, 2.7, 3.4, 3.3, 4.0, 3.9, 4.6])
b_base = np.linalg.lstsq(np.column_stack((np.ones(10), bx)), by, rcond=None)[0][1]
for name, x11, y11 in (("center", 3.0, 9.0), ("lever", 9.5, 2.0)):
    X = np.column_stack((np.ones(11), np.append(bx, x11))); y = np.append(by, y11)
    H = X @ np.linalg.inv(X.T @ X) @ X.T; b = np.linalg.lstsq(X, y, rcond=None)[0]
    print(f"{name:&lt;6} h11={H[10,10]:.3f} trH={np.trace(H):.1f} e11={(y-X@b)[10]:.2f} d_slope={b[1]-b_base:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      1. In centered observation space $\mathbb{R}^n$, why does ordinary least squares force
      the residual vector $\mathbf{e} = \mathbf{y} - \hat{\mathbf{y}}$ to satisfy
      $X^\top \mathbf{e} = \mathbf{0}$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because every individual residual $e_i$ must equal zero whenever the sample size exceeds the number of predictors.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because the shortest distance from the tip of $\mathbf{y}$ to the subspace $\mathrm{col}(X)$ is the perpendicular drop, creating a right triangle where $\|\mathbf{y}\|^2 = \|\hat{\mathbf{y}}\|^2 + \|\mathbf{e}\|^2$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because the hat matrix $H$ always equals the identity matrix $I_n$, leaving residuals parallel to $\mathbf{x}$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="c">
    <p class="quiz-q">
      2. Two unit predictors $\mathbf{x}_1$ and $\mathbf{x}_2$ shrink from $90^\circ$ apart
      down to $10^\circ$ apart while outcome $\mathbf{y} = (1.3, 0.9, 1.2)$ stays fixed.
      What happens to the fitted shadow $\hat{\mathbf{y}}$ and the slope estimates
      $(\hat{\beta}_1, \hat{\beta}_2)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The shadow $\hat{\mathbf{y}}$ jumps violently away from the plane, while $(\hat{\beta}_1, \hat{\beta}_2)$ stay fixed and stable.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Both $\hat{\mathbf{y}}$ and $(\hat{\beta}_1, \hat{\beta}_2)$ shrink smoothly to zero because $\mathrm{VIF}$ drops below 1.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The shadow $\hat{\mathbf{y}}$ on the plane barely moves, while $(\hat{\beta}_1, \hat{\beta}_2)$ explode in opposite signs and their noise variance inflates by $\mathrm{VIF} = 1/\sin^2(10^\circ) \approx 33\times$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
