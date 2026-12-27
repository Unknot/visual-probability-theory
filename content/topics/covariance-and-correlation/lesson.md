<section class="prose">
  <h2><span class="sec-num">01</span>Signed Corner Rectangles: Covariance as Net Area</h2>
  <p>
    In <a href="#/topic/expectation-balance-beam">Random Variables as Mass &amp; Expectation as a Balance Beam</a>,
    a single variable $X$ balanced at its center of mass $\mu_X = \mathbb{E}[X]$, and its spread
    measured rotational inertia $\mathrm{Var}(X) = \mathbb{E}[(X - \mu_X)^2]$&mdash;literally
    the average area of a <em>square</em> drawn from the fulcrum to each point.
    Now attach two numbers $(X, Y)$ to every outcome (foreshadowing
    <a href="#/topic/joint-marginal-landscapes">Joint, Marginal &amp; Conditional 2D Landscapes</a>).
    Drop vertical and horizontal crosshairs through the centroid $(\bar{x}, \bar{y})$,
    and connect the centroid to every point $(x_i, y_i)$ with a rectangle.
  </p>
  <p>
    Points in the top-right ($+x, +y$) and bottom-left ($-x, -y$) quadrants build
    <strong>positive (teal) rectangles</strong>; points in the top-left and bottom-right
    quadrants build <strong>negative (amber) rectangles</strong>. Sample covariance is simply
    the net balance of teal minus amber area divided by $n$. Try dragging the glowing target
    point directly across the crosshairs below&mdash;then switch to
    <strong>Outlier Hijack</strong> to watch one gigantic corner rectangle overpower an
    otherwise shapeless cloud:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Signed Corner Rectangles &mdash; Drag the Highlighted Point</span>
      <div class="viz-presets" role="group" aria-label="Scatter cloud presets and reset control">
        <button type="button" class="pill cov1-preset" data-preset="pos" aria-pressed="true">Strong Positive</button>
        <button type="button" class="pill cov1-preset" data-preset="neg" aria-pressed="false">Negative Tilt</button>
        <button type="button" class="pill cov1-preset" data-preset="uncorr" aria-pressed="false">Uncorrelated Cloud</button>
        <button type="button" class="pill cov1-preset" data-preset="outlier" aria-pressed="false">Outlier Hijack</button>
        <button type="button" class="pill" id="btn-cov1-reset">Reset Point</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-cov-rect" class="viz-canvas" style="height: 360px; touch-action: none; cursor: grab;"
        aria-label="Interactive two-panel visualization showing a 2D scatter cloud with centroid crosshairs, translucent teal positive and amber negative corner rectangles, and a draggable highlighted point on the left, paired with net-area covariance balance bars and a scale-free Pearson r gauge on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-cov1-pos"></span>Positive area $(+,+)$ &amp; $(-,-)$</span>
        <span class="legend-item"><span class="swatch" id="sw-cov1-neg"></span>Negative area $(-,+)$ &amp; $(+,-)$</span>
        <span class="legend-item"><span class="swatch" id="sw-cov1-drag"></span>Draggable point $P^*$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="cov1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Cloud tilt $\rho$ (target correlation)</span>
          <span class="control-val" id="val-cov1-rho">0.85</span>
        </div>
        <input id="sl-cov1-rho" type="range" min="-0.95" max="0.95" step="0.05" value="0.85" />
      </div>
      <div class="control-item" data-hl="unit-scale">
        <div class="control-label">
          <span>Horizontal scale $\sigma_X$ (units of $X$)</span>
          <span class="control-val" id="val-cov1-sx">1.0</span>
        </div>
        <input id="sl-cov1-sx" type="range" min="0.5" max="3.0" step="0.1" value="1.0" />
      </div>
    </div>
    <div class="eq-bridge" id="cov1-eq"></div>
  </div>

  $$\mathrm{Cov}(X, Y) = \mathbb{E}\bigl[\hl{signed-area}{teal}{(X - \mu_X)(Y - \mu_Y)}\bigr], \qquad r = \frac{\mathrm{Cov}(X, Y)}{\hl{unit-scale}{blue}{\mathrm{SD}(X)\,\mathrm{SD}(Y)}}$$

  <div class="aha-box">
    <span class="aha-label">Why Divide by Both Spreads&mdash;and Why One Outlier Can Lie</span>
    Drag the horizontal scale slider $\sigma_X$ from <strong>1.0</strong> to <strong>2.5</strong>:
    every rectangle stretches 2.5&times; wider, so $\widehat{\mathrm{Cov}}(X, Y)$ multiplies
    by <strong>2.5&times;</strong> even though the pattern never changed! (Converting height from
    meters to centimeters inflates covariance by 100&times; without adding a shred of new
    relationship.) Dividing by $\mathrm{SD}(X)\,\mathrm{SD}(Y)$ strips the units away, freezing
    Pearson $r$ completely. <strong>Zero Lies caveat:</strong> because rectangle area grows
    <em>quadratically</em> with distance from the centroid, a single extreme outlier hijacks
    both $\widehat{\mathrm{Cov}}$ and $r$. In our code twin below, adding just one point
    $(3.4, 3.0)$ to 24 uncorrelated draws leaps covariance from $0.135$ to $0.533$ (nearly
    4&times;) and jumps $r$ from $0.105$ to $0.324$! Notice also that in
    <a href="#/topic/expectation-balance-beam">Expectation as a Balance Beam</a>, the
    variance of a sum gains the cross-term
    $\mathrm{Var}(X + Y) = \mathrm{Var}(X) + \mathrm{Var}(Y) + 2\,\mathrm{Cov}(X, Y)$&mdash;the
    exact two extra rectangles completing the square $(a + b)^2$.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Population covariance, unit scaling &amp; outlier hijack (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cov-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cov-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cov-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); x &lt;- rnorm(24); y &lt;- rnorm(24)
cov_p &lt;- function(a, b) mean((a - mean(a)) * (b - mean(b)))
c0 &lt;- cov_p(x, y); r0 &lt;- cor(x, y)
c2 &lt;- cov_p(2.5 * x, y); r2 &lt;- cor(2.5 * x, y)
xo &lt;- c(x, 3.4); yo &lt;- c(y, 3.0)
cat(sprintf("base: cov=%.3f r=%.3f | 2.5x: cov=%.3f r=%.3f | +outlier: cov=%.3f r=%.3f\n",
  c0, r0, c2, r2, cov_p(xo, yo), cor(xo, yo)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cov-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); x, y = rng.standard_normal(24), rng.standard_normal(24)
cov_p = lambda a, b: np.mean((a - a.mean()) * (b - b.mean()))
c0, r0 = cov_p(x, y), np.corrcoef(x, y)[0, 1]
c2, r2 = cov_p(2.5 * x, y), np.corrcoef(2.5 * x, y)[0, 1]
xo, yo = np.append(x, 3.4), np.append(y, 3.0)
print(f"base: cov={c0:.3f} r={r0:.3f} | 2.5x: cov={c2:.3f} r={r2:.3f} | +outlier: cov={cov_p(xo,yo):.3f} r={np.corrcoef(xo,yo)[0,1]:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Shadow Geometry in $\mathbb{R}^n$: Correlation as $\cos\theta$</h2>
  <p>
    Flip your perspective. Instead of plotting $n$ points in a 2D scatter plane, bundle all
    centered $X$-deviations into one arrow $\tilde{\mathbf{x}} = \mathbf{x} - \bar{x}\mathbf{1}$
    and all centered $Y$-deviations into a second arrow
    $\tilde{\mathbf{y}} = \mathbf{y} - \bar{y}\mathbf{1}$ inside $n$-dimensional observation
    space $\mathbb{R}^n$. Remarkably, sample covariance is just their inner product
    divided by $n$: $\widehat{\mathrm{Cov}}(X, Y) = \frac{1}{n}\,\tilde{\mathbf{x}}\cdot\tilde{\mathbf{y}}$.
  </p>
  <p>
    By the Euclidean dot-product identity, dividing by both lengths leaves purely the
    <strong>cosine of the angle</strong> between the two centered data arrows:
    $r = \cos\theta$. Drop a perpendicular plumb line straight down from $\tilde{\mathbf{y}}$
    onto the span of $\tilde{\mathbf{x}}$&mdash;that shadow $\hat{\mathbf{y}} = \beta_1 \tilde{\mathbf{x}}$
    is literally least-squares linear regression, connecting directly to
    <a href="#/topic/linear-regression-geometry">Linear Regression as Orthogonal Shadow Projection</a>
    and the tilted ellipses of
    <a href="#/topic/multivariate-normal-ellipses">Multivariate Normal &amp; Precision Ellipses</a>.
    Sweep the angle $\theta$ and stretch the horizontal scale $\sigma_X$ below:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Correlation as Cosine Angle &amp; Orthogonal Regression Shadow</span>
      <div class="viz-presets" role="group" aria-label="Vector angle presets">
        <button type="button" class="pill cov2-preset" data-theta="26" aria-pressed="false">Tight (r&approx;0.90)</button>
        <button type="button" class="pill cov2-preset" data-theta="53" aria-pressed="true">Moderate (r&approx;0.60)</button>
        <button type="button" class="pill cov2-preset" data-theta="90" aria-pressed="false">Orthogonal (r=0)</button>
        <button type="button" class="pill cov2-preset" data-theta="139" aria-pressed="false">Opposing (r&approx;&minus;0.75)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-cov-cos" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel geometry visualization showing centered data vectors x-tilde and y-tilde separated by angle theta with a perpendicular shadow projection and right-angle marker on the left, paired with the corresponding 2D scatter cloud and least-squares regression line with vertical residual stems on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-cov2-x"></span>Centered $\tilde{\mathbf{x}}$</span>
        <span class="legend-item"><span class="swatch" id="sw-cov2-y"></span>Centered $\tilde{\mathbf{y}}$</span>
        <span class="legend-item" data-hl="shadow-proj"><span class="swatch" id="sw-cov2-proj"></span>Shadow $\hat{\mathbf{y}} = \beta_1 \tilde{\mathbf{x}}$</span>
        <span class="legend-item" data-hl="resid-orth"><span class="swatch" id="sw-cov2-res"></span>Residual $\mathbf{e} = \tilde{\mathbf{y}} - \hat{\mathbf{y}}$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="cov2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="cos-angle">
        <div class="control-label">
          <span>Vector angle $\theta$ (sets $r = \cos\theta$)</span>
          <span class="control-val" id="val-cov2-theta">53&deg;</span>
        </div>
        <input id="sl-cov2-theta" type="range" min="0" max="180" step="1" value="53" />
      </div>
      <div class="control-item" data-hl="unit-scale">
        <div class="control-label">
          <span>Axis scale $\sigma_X$ (stretches $\tilde{\mathbf{x}}$, freezes $\theta$)</span>
          <span class="control-val" id="val-cov2-sx">1.0</span>
        </div>
        <input id="sl-cov2-sx" type="range" min="0.5" max="3.0" step="0.1" value="1.0" />
      </div>
    </div>
    <div class="eq-bridge" id="cov2-eq"></div>
  </div>

  $$r = \hl{cos-angle}{amber}{\cos\theta} = \frac{\tilde{\mathbf{x}} \cdot \tilde{\mathbf{y}}}{\|\tilde{\mathbf{x}}\|\,\|\tilde{\mathbf{y}}\|}, \qquad \beta_1 = \frac{\widehat{\mathrm{Cov}}(X, Y)}{\widehat{\mathrm{Var}}(X)} = r\,\frac{\sigma_Y}{\sigma_X}, \qquad \|\tilde{\mathbf{y}}\|^2 = \underbrace{\hl{shadow-proj}{teal}{\|\hat{\mathbf{y}}\|^2}}_{r^2\|\tilde{\mathbf{y}}\|^2} + \underbrace{\hl{resid-orth}{crimson}{\|\mathbf{e}\|^2}}_{(1-r^2)\|\tilde{\mathbf{y}}\|^2}$$

  <div class="aha-box">
    <span class="aha-label">Pythagoras Connects Angle, Slope, and Explained Variance</span>
    Because the residual $\mathbf{e}$ stands at an exact $90^\circ$ right angle to the shadow
    $\hat{\mathbf{y}}$, Pythagoras immediately gives $R^2 = r^2 = \cos^2\theta$: the fraction
    of $Y$'s variance captured by the line is simply the squared shadow length! Watch what
    happens when you scale $\sigma_X$ up by <strong>2.5&times;</strong>: the arrow
    $\tilde{\mathbf{x}}$ grows longer in $\mathbb{R}^n$, so
    $\widehat{\mathrm{Cov}}(X, Y)$ multiplies by 2.5 and the OLS slope $\beta_1$ shrinks by
    $1/2.5$ (from $0.792$ to $0.317$ in our code twin below)&mdash;yet the ray direction,
    angle $\theta = 29.6^\circ$, correlation $r = 0.870$, and explained variance
    $r^2 = 0.756$ remain <strong>identically locked</strong>.
    <strong>Zero Lies caveat:</strong> correlation is symmetric ($\cos\theta$ treats $X$ and
    $Y$ alike), but the regression slope $\beta_1 = r\,\sigma_Y/\sigma_X$ is
    <em>asymmetric</em>! Regressing $X$ on $Y$ projects onto a different ray and never simply
    inverts $\beta_1$ unless $|r| = 1$&mdash;the exact geometry behind regression toward the
    mean. Also, because covariance depends quadratically on vector lengths, a single
    high-leverage point with extreme $x$-distance rotates the entire plane and yanks the
    shadow angle $\theta$ toward itself.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Cosine angle, shadow projection &amp; scale invariance (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cov-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cov-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cov-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); x &lt;- rnorm(40); y &lt;- 0.8 * x + 0.6 * rnorm(40)
xc &lt;- x - mean(x); yc &lt;- y - mean(y)
cos_th &lt;- sum(xc * yc) / sqrt(sum(xc^2) * sum(yc^2))
theta &lt;- acos(cos_th) * 180 / pi
b1 &lt;- sum(xc * yc) / sum(xc^2); yh &lt;- b1 * xc; r2 &lt;- sum(yh^2) / sum(yc^2)
xs &lt;- 2.5 * xc; b1s &lt;- sum(xs * yc) / sum(xs^2)
cat(sprintf("r=%.3f cos_th=%.3f th=%.1fdeg b1=%.3f b1_scaled=%.3f r2=%.3f r^2=%.3f\n",
  cor(x, y), cos_th, theta, b1, b1s, r2, cos_th^2))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cov-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); x = rng.standard_normal(40); y = 0.8 * x + 0.6 * rng.standard_normal(40)
xc, yc = x - x.mean(), y - y.mean()
cos_th = (xc @ yc) / np.sqrt((xc @ xc) * (yc @ yc))
theta = np.degrees(np.arccos(cos_th))
b1 = (xc @ yc) / (xc @ xc); yh = b1 * xc; r2 = (yh @ yh) / (yc @ yc)
xs = 2.5 * xc; b1s = (xs @ yc) / (xs @ xs)
print(f"r={np.corrcoef(x,y)[0,1]:.3f} cos_th={cos_th:.3f} th={theta:.1f}deg b1={b1:.3f} b1_scaled={b1s:.3f} r2={r2:.3f} r^2={cos_th**2:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>The $r = 0$ Circle Trap: Why Independence Needs Information</h2>
  <p>
    Remember the horizontal independence roof from
    <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>:
    true independence demands $p(x, y) = p(x)\,p(y)$ everywhere, meaning conditioning on $X$
    leaves $Y$'s distribution completely unchanged. Pearson $r = \cos\theta$ only tests
    whether the <em>straight-line shadow</em> tilts upward or downward!
  </p>
  <p>
    Bend a cloud into a <strong>Unit Circle</strong>, a <strong>Parabola $Y = X^2$</strong>,
    or an <strong>X-Cross</strong>. Positive and negative corner rectangles cancel identically,
    flattening the regression line near $r \approx 0$&mdash;yet inside the shaded vertical
    $X$-slice, $Y$ is sharply pinned! To expose curved dependence, tile the plane into a
    $6 \times 6$ grid and compare the empirical joint density $p_{ij}$ against the
    independence product $p_{i\cdot}\,p_{\cdot j}$. Their average log-lift is David
    MacKay's discrete <strong>Mutual Information</strong> $I(X; Y)$ in bits (bridging
    ahead to <a href="#/topic/noisy-channels-mutual-info">Noisy Channels, Mutual Information &amp; Error-Correcting Codes</a>):
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">The $r = 0$ Trap &mdash; Linear Correlation vs. Mutual Information</span>
      <div class="viz-presets" role="group" aria-label="Nonlinear shape presets and reseed control">
        <button type="button" class="pill cov3-preset" data-shape="circle" aria-pressed="true">Unit Circle</button>
        <button type="button" class="pill cov3-preset" data-shape="parabola" aria-pressed="false">Parabola Y=X&sup2;</button>
        <button type="button" class="pill cov3-preset" data-shape="xcross" aria-pressed="false">X-Cross</button>
        <button type="button" class="pill cov3-preset" data-shape="line" aria-pressed="false">Noisy Line</button>
        <button type="button" class="pill" id="btn-cov3-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-cov-trap" class="viz-canvas" style="height: 365px;"
        aria-label="Two-panel nonlinear dependence visualization showing a scatter cloud with a flat dashed OLS regression line and conditional slice band on the left, paired with a 6-by-6 binned joint-versus-product log-lift heatmap with marginal bars and a linear |r| versus Mutual Information I(X;Y) comparison strip on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-cov3-pos"></span>Excess joint mass ($p_{ij} \gt p_{i\cdot}p_{\cdot j}$)</span>
        <span class="legend-item"><span class="swatch" id="sw-cov3-neg"></span>Depleted joint mass ($p_{ij} \lt p_{i\cdot}p_{\cdot j}$)</span>
        <span class="legend-item"><span class="swatch" id="sw-cov3-ols"></span>OLS regression line</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="cov3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Scatter noise $\sigma$ (crank up to erase signal!)</span>
          <span class="control-val" id="val-cov3-noise">0.06</span>
        </div>
        <input id="sl-cov3-noise" type="range" min="0.02" max="1.20" step="0.02" value="0.06" />
      </div>
    </div>
    <div class="eq-bridge" id="cov3-eq"></div>
  </div>

  $$I(X; Y) = \hl{mutual-info}{teal}{D_{\mathrm{KL}}(P_{XY} \parallel P_X P_Y)} = \sum_{i=1}^{K}\sum_{j=1}^{K} p_{ij}\,\log_2\!\left(\frac{p_{ij}}{\hl{indep-product}{blue}{p_{i\cdot}\,p_{\cdot j}}}\right)$$

  <div class="aha-box">
    <span class="aha-label">Zero Correlation &ne; Independence (Except for Joint Gaussians)</span>
    In our code twin ($n = 360$, $K = 6$ bins), the <strong>Unit Circle</strong> gives
    $r = -0.039$ yet shouts $I(X; Y) = 0.812$ bits; the <strong>Parabola</strong> gives
    $r = -0.005$ yet carries $1.212$ bits; and the <strong>X-Cross</strong> gives
    $r = 0.034$ with $1.175$ bits! Compare that to the <strong>Noisy Line</strong> control
    case ($r = 0.965$, $I = 1.120$ bits): Mutual Information recognizes <em>every</em>
    departure from the product rectangle $p_{i\cdot}\,p_{\cdot j}$, whether tilted, curved,
    or circular. In the special world of
    <a href="#/topic/multivariate-normal-ellipses">Multivariate Normal &amp; Precision Ellipses</a>,
    zero correlation <em>does</em> imply independence because the Gaussian density contains
    only linear and quadratic terms&mdash;never trust that shortcut on arbitrary data!
    <strong>Zero Lies caveat:</strong> histogram Mutual Information is sensitive to bin
    width $K$ and suffers a small upward <em>Miller&ndash;Madow plug-in bias</em> of roughly
    $(K - 1)^2 / (2n\ln 2) \approx 0.050$ bits for $K = 6, n = 360$. Crank $\sigma$ up to
    $1.20$ on the Unit Circle: the visible ring dissolves into pure noise, yet plug-in $I$
    hovers around $0.054$ bits rather than exact zero.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Pearson $r$ vs. $6\times 6$ Mutual Information in bits (9 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cov-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cov-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cov-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 360; ph &lt;- runif(n, 0, 2 * pi); u &lt;- runif(n, -1.5, 1.5)
mi &lt;- function(a, b, k = 6) { jt &lt;- table(cut(a, k), cut(b, k)) / length(a)
  pr &lt;- outer(rowSums(jt), colSums(jt)); m &lt;- jt &gt; 0 &amp; pr &gt; 0
  sum(jt[m] * log2(jt[m] / pr[m])) }
shapes &lt;- list(circle = list(cos(ph)+rnorm(n,0,.06), sin(ph)+rnorm(n,0,.06)),
  parabola = list(u, u^2-0.75+rnorm(n,0,.08)),
  xcross = list(u, sample(c(-1,1),n,TRUE)*u+rnorm(n,0,.08)),
  line = { z &lt;- rnorm(n); list(z, 0.9*z+rnorm(n,0,.25)) })
for (nm in names(shapes)) { s &lt;- shapes[[nm]]
  cat(sprintf("%-9s r=% .3f  MI=%.3f bits\n", nm, cor(s[[1]], s[[2]]), mi(s[[1]], s[[2]]))) }</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cov-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng, n = np.random.default_rng(42), 360
ph, u, z = rng.uniform(0, 2*np.pi, n), rng.uniform(-1.5, 1.5, n), rng.standard_normal(n)
def mi(a, b, k=6):
    jt = np.histogram2d(a, b, bins=k)[0] / len(a); pr = np.outer(jt.sum(1), jt.sum(0))
    m = (jt &gt; 0) &amp; (pr &gt; 0); return float(np.sum(jt[m] * np.log2(jt[m] / pr[m])))
shapes = {"circle": (np.cos(ph)+rng.normal(0,.06,n), np.sin(ph)+rng.normal(0,.06,n)),
  "parabola": (u, u**2-0.75+rng.normal(0,.08,n)),
  "xcross": (u, rng.choice([-1,1],n)*u+rng.normal(0,.08,n)), "line": (z, 0.9*z+rng.normal(0,.25,n))}
for nm, (a, b) in shapes.items():
    print(f"{nm:9s} r={np.corrcoef(a,b)[0,1]: .3f}  MI={mi(a,b):.3f} bits")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="cov-q1" data-answer="b">
    <p class="quiz-q">
      1. You convert every measurement of $X$ from meters to larger units by multiplying
      $X \mapsto 2.5\,X$ while keeping $Y$ unchanged. What happens to
      $\widehat{\mathrm{Cov}}(X, Y)$, Pearson $r$, and the OLS regression slope $\beta_1$
      of $Y$ on $X$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        $\widehat{\mathrm{Cov}}$, $r$, and $\beta_1$ all multiply by $2.5$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $\widehat{\mathrm{Cov}}$ multiplies by $2.5$, $\beta_1$ divides by $2.5$, and $r = \cos\theta$ stays completely unchanged.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $\widehat{\mathrm{Cov}}$ stays unchanged because $Y$ did not move, while $r$ divides by $2.5$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="cov-q2" data-answer="a">
    <p class="quiz-q">
      2. Twenty-four uncorrelated points sit near $(0, 0)$ with $\widehat{\mathrm{Cov}} \approx 0.14$
      and $r \approx 0.11$. Why does moving a single 25th point far out into Quadrant I at
      $(3.4, 3.0)$ dramatically inflate both covariance and correlation?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Its signed corner rectangle $(x_i - \bar{x})(y_i - \bar{y})$ grows quadratically with distance from the centroid, dominating the sum of all other rectangles and rotating the centered data vector angle $\theta$ sharply toward $0^\circ$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because Pearson $r$ ignores the centroid $(\bar{x}, \bar{y})$ and counts how many points lie in Quadrant I.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Adding any extra observation to a sample always increases $|r|$ by roughly $1/\sqrt{n}$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="cov-q3" data-answer="c">
    <p class="quiz-q">
      3. Suppose points lie tightly around the unit circle $X^2 + Y^2 = 1$ with small noise
      $\sigma = 0.06$. What do Pearson $r$ and discrete Mutual Information $I(X; Y)$ report?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Both $r \approx 0$ and $I(X; Y) \approx 0$ bits, confirming that $X$ and $Y$ are statistically independent.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $r \approx 1$ because every point obeys an exact geometric equation, while $I(X; Y) \approx 0$ bits.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $r \approx 0$ because positive and negative corner rectangles cancel across symmetry, while $I(X; Y) \gg 0$ bits because the binned joint distribution $p_{ij}$ differs starkly from the independence product $p_{i\cdot}\,p_{\cdot j}$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
