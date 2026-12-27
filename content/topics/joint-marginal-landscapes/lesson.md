<section class="prose">
  <h2><span class="sec-num">01</span>The Probability Hill: Flashlight Shadows &amp; Knife Slices</h2>
  <p>
    In <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>,
    probability lived on a flat unit square: events were rectangles, marginals were row and
    column sums, and conditioning meant snipping away irrelevant paper and rescaling the rest
    to area&nbsp;1. Now lift that flat square into a continuous <strong>terrain hill</strong>
    whose height at $(x, y)$ is the joint density $f_{X,Y}(x, y)$&mdash;where total
    <em>volume</em> under the hill equals&nbsp;1.
  </p>
  <p>
    Two physical operations decode any 2D landscape immediately. First, shine a flashlight
    parallel to the $y$-axis (collapsing all depth into one profile): the shadow cast along
    the top edge is the marginal density $f_X(x)$, and shining parallel to the $x$-axis casts
    $f_Y(y)$ on the right. Second, slice straight through the hill at $y = y_0$ with a knife:
    the raw cross-section has area $f_Y(y_0)$, so inflating it by $1 / f_Y(y_0)$ gives the
    unit-area conditional curve $f_{X\mid Y}(x \mid y_0)$. Drag directly on the contour map
    (or slide $y_0$) across all four landscapes to watch shadow and slice respond in real time:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">2D Probability Hill &mdash; Marginal Shadows &amp; Live Knife Slice</span>
      <div class="viz-presets" role="group" aria-label="Joint landscape presets">
        <button type="button" class="pill jm1-preset" data-preset="gaussian" aria-pressed="true">Correlated Gaussian</button>
        <button type="button" class="pill jm1-preset" data-preset="bimodal" aria-pressed="false">Twin-Peak Bimodal</button>
        <button type="button" class="pill jm1-preset" data-preset="banana" aria-pressed="false">Banana Crescent</button>
        <button type="button" class="pill jm1-preset" data-preset="independent" aria-pressed="false">Independent Product</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-jm-landscape" class="viz-canvas" style="height: 390px;"
        aria-label="Interactive 2D contour heatmap of joint density f_{X,Y}(x,y) with top marginal shadow f_X(x), right marginal shadow f_Y(y), a draggable horizontal slice line y = y_0, and a live conditional density panel comparing the raw cross-section against the normalized unit-area curve f_{X|Y}(x|y_0)"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="marginal-shadow"><span class="swatch" id="sw-jm1-mx"></span>Marginal shadow $f_X(x)$</span>
        <span class="legend-item" data-hl="slice-normalizer"><span class="swatch" id="sw-jm1-my"></span>Marginal shadow $f_Y(y)$</span>
        <span class="legend-item" data-hl="cond-slice"><span class="swatch" id="sw-jm1-cond"></span>Normalized slice $f_{X\mid Y}(x \mid y_0)$</span>
        <span class="legend-item"><span class="swatch" id="sw-jm1-raw" style="height:2px;border-top:2px dashed;background:none;"></span>Raw slice $f_{X,Y}(x, y_0)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="jm1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="cond-slice">
        <div class="control-label">
          <span>Knife slice position $y_0$ (or drag directly on heatmap)</span>
          <span class="control-val" id="val-jm1-y0">y₀ = 1.20</span>
        </div>
        <input id="sl-jm1-y0" type="range" min="-2.60" max="2.60" step="0.04" value="1.20" />
      </div>
    </div>
    <div class="eq-bridge" id="jm1-eq"></div>
  </div>

  $$f_X(x) = \hl{marginal-shadow}{blue}{\int_{-\infty}^{\infty} f_{X,Y}(x, y)\,dy}, \qquad \hl{cond-slice}{amber}{f_{X\mid Y}(x \mid y_0)} = \frac{f_{X,Y}(x, y_0)}{\hl{slice-normalizer}{teal}{f_Y(y_0)}} = \frac{f_{X,Y}(x, y_0)}{\int_{-\infty}^{\infty} f_{X,Y}(u, y_0)\,du}$$

  <div class="aha-box">
    <span class="aha-label">Shadow Collapses, Knife Normalizes</span>
    On <strong>Correlated Gaussian</strong> ($\rho = 0.78$), slicing at $y_0 = 1.20$ cuts
    through a shoulder of height $f_Y(1.20) = 0.194$&mdash;meaning the raw cross-section
    (dashed curve) has area only 0.194. Dividing by 0.194 re-inflates it by
    $5.15\times$ into the unit-area bell $\mathcal{N}(0.936, 0.626^2)$, recovering the exact
    <a href="#/topic/multivariate-normal-ellipses">Multivariate Normal &amp; Precision Ellipses</a>
    rule $\mu_{X\mid Y} = \rho y_0$ and $\mathrm{SD}(X\mid Y) = \sqrt{1 - \rho^2}$. That same
    normalize-a-slice geometry powers
    <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating</a>, where data pins
    down $Y = y_0$ and Bayes&rsquo; rule rescales the surviving slice of the prior-likelihood
    hill to area&nbsp;1. <strong>Zero Lies caveat:</strong> $f_{X,Y}(x, y)$ is a
    <em>density</em> (probability per unit area), not a probability&mdash;its peak can easily
    exceed&nbsp;1 on sharp ridges! And at extreme $y_0$ where $f_Y(y_0) \to 0$, dividing a
    tiny slice by a tiny number amplifies numerical noise (and in pure measure theory, a
    single line $Y = y_0$ has probability zero, so $f_{X\mid Y}$ is defined as the limit of a
    thin ribbon).
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Marginal shadow &amp; normalized slice at $y_0 = 1.20$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="jm-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="jm-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="jm-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>g &lt;- seq(-3.6, 3.6, length.out = 181); dx &lt;- g[2] - g[1]; rho &lt;- 0.78; y0 &lt;- 1.2
X &lt;- outer(g, g, function(x, y) x); Y &lt;- outer(g, g, function(x, y) y)
Z &lt;- exp(-0.5 * (X^2 - 2*rho*X*Y + Y^2) / (1 - rho^2)) / (2 * pi * sqrt(1 - rho^2))
fy &lt;- colSums(Z) * dx; j0 &lt;- which.min(abs(g - y0))
cond &lt;- Z[, j0] / fy[j0]; mu &lt;- sum(g * cond) * dx; s &lt;- sqrt(sum((g - mu)^2 * cond) * dx)
c(area = round(sum(cond) * dx, 4), mean = round(mu, 3), sd = round(s, 3),
  exact_mu = round(rho * y0, 3), exact_sd = round(sqrt(1 - rho^2), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="jm-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
g = np.linspace(-3.6, 3.6, 181); dx = g[1] - g[0]; rho, y0 = 0.78, 1.2
X, Y = np.meshgrid(g, g, indexing="ij")
Z = np.exp(-0.5 * (X**2 - 2*rho*X*Y + Y**2) / (1 - rho**2)) / (2 * np.pi * np.sqrt(1 - rho**2))
fy = Z.sum(axis=0) * dx; j0 = np.argmin(np.abs(g - y0))
cond = Z[:, j0] / fy[j0]; mu = np.sum(g * cond) * dx; s = np.sqrt(np.sum((g - mu)**2 * cond) * dx)
print(f"area={cond.sum()*dx:.4f} mean={mu:.3f} sd={s:.3f} exact=({rho*y0:.3f}, {np.sqrt(1-rho**2):.3f})")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>The Shadow Test for Independence: $f_{X,Y}$ vs. $f_X f_Y$</h2>
  <p>
    Two random variables are independent ($X \perp\!\!\!\perp Y$) if and only if every knife
    slice has the exact same shape&mdash;meaning the whole 2D hill can be reconstructed purely
    by multiplying its two flashlight shadows: $f_{X,Y}(x, y) = f_X(x)\,f_Y(y)$. In matrix
    language, an independent joint grid is a <strong>rank-1 product</strong>.
  </p>
  <p>
    Below, compare the <strong>true joint hill</strong> (left), the <strong>rank-1 product
    built from its exact same marginals</strong> (middle), and the <strong>signed residual</strong>
    $f_{X,Y} - f_X f_Y$ (right), where crimson marks excess probability mass and blue marks
    missing mass. Slide $\rho$ through&nbsp;0 on the Gaussian preset to watch the residual
    vanish&mdash;then click <strong>Banana Crescent</strong> to catch a stark illusion:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Independence Test &mdash; True Joint, Marginal Product &amp; Residual</span>
      <div class="viz-presets" role="group" aria-label="Independence comparison presets">
        <button type="button" class="pill jm2-preset" data-preset="gaussian" data-rho="0.75" aria-pressed="true">Gaussian (&rho;=0.75)</button>
        <button type="button" class="pill jm2-preset" data-preset="gaussian" data-rho="0.00" aria-pressed="false">Independent (&rho;=0)</button>
        <button type="button" class="pill jm2-preset" data-preset="banana" aria-pressed="false">Banana (&rho;=0!)</button>
        <button type="button" class="pill jm2-preset" data-preset="bimodal" aria-pressed="false">Twin-Peak</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-jm-indep" class="viz-canvas" style="height: 295px;"
        aria-label="Three-panel independence test comparing true joint density f_{X,Y}(x,y), rank-1 marginal product f_X(x) f_Y(y), and signed residual heatmap f_{X,Y} minus f_X f_Y showing crimson excess and blue deficit regions"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-jm2-pos"></span>Excess mass ($f_{X,Y} > f_X f_Y$)</span>
        <span class="legend-item"><span class="swatch" id="sw-jm2-zero"></span>Exact match ($0$)</span>
        <span class="legend-item"><span class="swatch" id="sw-jm2-neg"></span>Missing mass ($f_{X,Y} < f_X f_Y$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="jm2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Gaussian correlation $\rho$ (switches to Gaussian)</span>
          <span class="control-val" id="val-jm2-rho">0.75</span>
        </div>
        <input id="sl-jm2-rho" type="range" min="-0.92" max="0.92" step="0.01" value="0.75" />
      </div>
    </div>
    <div class="eq-bridge" id="jm2-eq"></div>
  </div>

  $$\mathrm{TV} = \tfrac{1}{2}\iint \hl{tv-residual}{crimson}{\bigl|f_{X,Y}(x,y) - f_X(x)f_Y(y)\bigr|}\,dx\,dy, \qquad \hl{mutual-info}{teal}{I(X;Y) = D_{\mathrm{KL}}\!\bigl(f_{X,Y} \parallel f_X f_Y\bigr)} = \iint f_{X,Y}\log\frac{f_{X,Y}}{f_X f_Y}\,dx\,dy$$

  <div class="aha-box">
    <span class="aha-label">Zero Correlation Does Not Mean Independent Shadows</span>
    Two completely different landscapes can share identical flat marginal shadows yet hide
    strong structure inside the residual map. On <strong>Banana Crescent</strong>, the left
    and right arms cancel symmetrically so Pearson linear correlation is identically
    $\rho = 0.000$&mdash;a trap highlighted in
    <a href="#/topic/covariance-and-correlation">Covariance &amp; Correlation as Shadow Geometry</a>.
    Yet the residual heatmap blazes crimson along the curved U-ridge and blue in the hollow
    above it: total variation distance is $\mathrm{TV} = 0.306$ and mutual information reaches
    $I(X; Y) = 0.428\text{ nats}$ ($0.617\text{ bits}$)&mdash;even <em>higher</em> than the
    correlated Gaussian at $\rho = 0.75$ ($0.411\text{ nats}$)! <strong>Zero Lies caveat:</strong>
    for a <em>jointly Gaussian</em> pair, $\rho = 0$ genuinely guarantees independence because
    the cross-term vanishes. Outside Gaussian hills, $\rho$ only sees straight-line tilt;
    always inspect the full residual surface or mutual information $I(X; Y) = D_{\mathrm{KL}}(f_{X,Y} \parallel f_X f_Y)$.
    (And when you warp $(x, y)$ with curved coordinates in
    <a href="#/topic/transformations-and-jacobians">Transformations &amp; Jacobians</a>,
    remember the Jacobian factor stretches or compresses that residual hill!)
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Pearson $\rho$ vs. TV &amp; Mutual Information (9 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="jm-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="jm-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="jm-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>g &lt;- seq(-3.6, 3.6, length.out = 181); dx &lt;- g[2] - g[1]
X &lt;- outer(g, g, function(x, y) x); Y &lt;- outer(g, g, function(x, y) y)
metrics &lt;- function(Z) {
  Z &lt;- Z / (sum(Z) * dx^2); fx &lt;- rowSums(Z) * dx; fy &lt;- colSums(Z) * dx; P &lt;- outer(fx, fy)
  mx &lt;- sum(g * fx) * dx; my &lt;- sum(g * fy) * dx; vx &lt;- sum((g - mx)^2 * fx) * dx; vy &lt;- sum((g - my)^2 * fy) * dx
  m &lt;- (Z &gt; 1e-12) &amp; (P &gt; 1e-12)
  c(rho = round(sum((X - mx) * (Y - my) * Z) * dx^2 / sqrt(vx * vy), 3),
    TV = round(0.5 * sum(abs(Z - P)) * dx^2, 3), MI = round(sum(Z[m] * log(Z[m] / P[m])) * dx^2, 3)) }
rbind(Gauss_0.75 = metrics(exp(-0.5 * (X^2 - 1.5*X*Y + Y^2) / (1 - 0.75^2))),
      Banana     = metrics(dnorm(Y, 0, 0.90) * dnorm(X, 0.45 * (Y^2 - 0.81), 0.36)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="jm-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
g = np.linspace(-3.6, 3.6, 181); dx = g[1] - g[0]; X, Y = np.meshgrid(g, g, indexing="ij")
nd = lambda x, m, s: np.exp(-0.5 * ((x - m) / s)**2) / (s * np.sqrt(2 * np.pi))
def metrics(Z):
    Z = Z / (Z.sum() * dx**2); fx, fy = Z.sum(1) * dx, Z.sum(0) * dx; P = np.outer(fx, fy)
    mx, my = (g * fx).sum() * dx, (g * fy).sum() * dx
    vx, vy = ((g - mx)**2 * fx).sum() * dx, ((g - my)**2 * fy).sum() * dx; m = (Z &gt; 1e-12) &amp; (P &gt; 1e-12)
    return round(((X-mx)*(Y-my)*Z).sum()*dx**2/np.sqrt(vx*vy), 3), round(0.5*np.abs(Z-P).sum()*dx**2, 3), round((Z[m]*np.log(Z[m]/P[m])).sum()*dx**2, 3)
print("Gauss_0.75:", metrics(np.exp(-0.5 * (X**2 - 1.5*X*Y + Y**2) / (1 - 0.75**2))))
print("Banana:    ", metrics(nd(Y, 0, 0.90) * nd(X, 0.45 * (Y**2 - 0.81), 0.36)))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Slice Summaries: $\mathbb{E}[X \mid Y = y]$, $\mathrm{Var}(X \mid Y = y)$ &amp; the Split-Ridge Paradox</h2>
  <p>
    Every horizontal knife slice defines its own 1D distribution, so we can trace two curves
    up the mountain: the <strong>conditional mean</strong> $\mathbb{E}[X \mid Y = y]$ (the
    center of mass of each slice, plotted in gold) and the <strong>conditional spread</strong>
    $\pm 1\,\mathrm{SD}(X \mid Y = y)$ (the shaded ribbon flanking it). In regression,
    $\mathbb{E}[X \mid Y = y]$ is the exact Bayes-optimal curve minimizing squared error.
  </p>
  <p>
    It is tempting to assume that learning $Y = y$ always shrinks our uncertainty about $X$.
    On a correlated Gaussian, that is true&mdash;variance drops from 1.00 to
    $1 - \rho^2 = 0.392$ at <em>every</em> slice. Now switch to <strong>Split Ridge</strong>
    and drag $y_0$ from the narrow stem ($y_0 = -1.04$) up into the twin-branched fork
    ($y_0 = +1.00$) to watch the crimson danger zone light up:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Conditional Mean Curve &amp; Variance Profile Across Slices</span>
      <div class="viz-presets" role="group" aria-label="Conditional moment presets">
        <button type="button" class="pill jm3-preset" data-preset="fork" aria-pressed="true">Split Ridge (Y-Fork)</button>
        <button type="button" class="pill jm3-preset" data-preset="bimodal" aria-pressed="false">Twin-Peak Bimodal</button>
        <button type="button" class="pill jm3-preset" data-preset="gaussian" aria-pressed="false">Gaussian (&rho;=0.78)</button>
        <button type="button" class="pill jm3-preset" data-preset="banana" aria-pressed="false">Banana Crescent</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-jm-moments" class="viz-canvas" style="height: 370px;"
        aria-label="Two-panel conditional moments explorer: left panel shows the 2D density contour landscape with the conditional mean curve E[X|Y=y], plus-or-minus 1 SD ribbon, and draggable horizontal slice y = y_0; right panel plots conditional variance Var(X|Y=y) across y versus unconditional Var(X) with crimson shading wherever conditioning increases variance, plus a Law of Total Variance stacked bar"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="between-slice-var"><span class="swatch" id="sw-jm3-mean"></span>Conditional mean $\mathbb{E}[X \mid Y = y]$</span>
        <span class="legend-item" data-hl="within-slice-var"><span class="swatch" id="sw-jm3-sd"></span>Within-slice $\mathrm{Var}(X \mid Y = y)$</span>
        <span class="legend-item"><span class="swatch" id="sw-jm3-over"></span>Exceeds unconditional $\mathrm{Var}(X)$</span>
        <span class="legend-item"><span class="swatch" id="sw-jm3-uncond" style="height:2px;border-top:2px dashed;background:none;"></span>Unconditional $\mathrm{Var}(X)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="jm3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Inspect slice $y_0$ (or drag on either panel)</span>
          <span class="control-val" id="val-jm3-y0">y₀ = 1.00</span>
        </div>
        <input id="sl-jm3-y0" type="range" min="-2.40" max="2.40" step="0.04" value="1.00" />
      </div>
    </div>
    <div class="eq-bridge" id="jm3-eq"></div>
  </div>

  $$\mathrm{Var}(X) = \underbrace{\hl{within-slice-var}{teal}{\mathbb{E}\bigl[\mathrm{Var}(X \mid Y)\bigr]}}_{\text{average within-slice}} + \underbrace{\hl{between-slice-var}{gold}{\mathrm{Var}\bigl(\mathbb{E}[X \mid Y]\bigr)}}_{\text{between-slice drift}}$$

  <div class="aha-box">
    <span class="aha-label">Conditioning Lowers Variance on Average&mdash;Not on Every Slice</span>
    Because both terms in the <strong>Law of Total Variance</strong> are non-negative,
    <em>averaging</em> $\mathrm{Var}(X \mid Y)$ over all slices $Y$ can never exceed
    $\mathrm{Var}(X)$: $\mathbb{E}[\mathrm{Var}(X \mid Y)] \le \mathrm{Var}(X)$. That is
    why knowing $Y$ helps <em>on average</em>. <strong>Zero Lies caveat:</strong> individual
    slices can violently contradict that average! On <strong>Split Ridge</strong>, the stem at
    $y_0 = -1.04$ is a tight single peak with $\mathrm{Var}(X \mid Y = -1.04) = 0.179$
    ($\mathrm{SD} = 0.423$), yet conditioning on the fork at $y_0 = +1.00$ splits probability
    mass into two distant ridges with $\mathrm{Var}(X \mid Y = +1.00) = 1.966$
    ($\mathrm{SD} = 1.402$)&mdash;<strong>11&times; wider than the stem and 49% larger than
    the unconditional variance $\mathrm{Var}(X) = 1.322$!</strong> Worse still, the mean
    curve $\mathbb{E}[X \mid Y = y] = 0$ sits straight down the empty valley where almost no
    probability lives. This exact geometry underlies heteroscedasticity, bimodal posteriors,
    and why conditioning on the wrong variable in
    <a href="#/topic/causal-dags-confounding">Causal DAGs, Backdoors &amp; do-Calculus</a>
    can amplify uncertainty or open spurious paths.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Law of Total Variance &amp; Split-Ridge spike (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="jm-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="jm-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="jm-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>g &lt;- seq(-3.6, 3.6, length.out = 181); dx &lt;- g[2] - g[1]
X &lt;- outer(g, g, function(x, y) x); Y &lt;- outer(g, g, function(x, y) y)
bn &lt;- function(mx, my, sx, sy) dnorm(X, mx, sx) * dnorm(Y, my, sy)
Z &lt;- 0.36*bn(0,-1.05,0.42,0.56) + 0.32*bn(-1.35,1.0,0.38,0.54) + 0.32*bn(1.35,1.0,0.38,0.54)
Z &lt;- Z / (sum(Z) * dx^2); fx &lt;- rowSums(Z) * dx; fy &lt;- colSums(Z) * dx
cvar &lt;- sapply(seq_along(g), function(j) if (fy[j] &gt; 1e-6) sum(g^2 * (Z[,j]/fy[j])) * dx else 0)
c(Var_X = round(sum(g^2 * fx) * dx, 3), E_Var_cond = round(sum(fy * cvar) * dx, 3),
  Var_stem = round(cvar[which.min(abs(g + 1.04))], 3), Var_fork = round(cvar[which.min(abs(g - 1.00))], 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="jm-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
g = np.linspace(-3.6, 3.6, 181); dx = g[1] - g[0]; X, Y = np.meshgrid(g, g, indexing="ij")
nd = lambda x, m, s: np.exp(-0.5 * ((x - m) / s)**2) / (s * np.sqrt(2 * np.pi))
bn = lambda mx, my, sx, sy: nd(X, mx, sx) * nd(Y, my, sy)
Z = 0.36*bn(0,-1.05,0.42,0.56) + 0.32*bn(-1.35,1.0,0.38,0.54) + 0.32*bn(1.35,1.0,0.38,0.54)
Z /= Z.sum() * dx**2; fx, fy = Z.sum(1) * dx, Z.sum(0) * dx
cvar = np.where(fy &gt; 1e-6, ((g[:, None]**2 * Z).sum(0) * dx) / np.maximum(fy, 1e-6), 0.0)
print(f"Var_X={(g**2*fx).sum()*dx:.3f} E_Var_cond={(fy*cvar).sum()*dx:.3f} stem={cvar[np.argmin(np.abs(g+1.04))]:.3f} fork={cvar[np.argmin(np.abs(g-1.00))]:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="jm-q1" data-answer="b">
    <p class="quiz-q">
      1. You slice a 2D joint probability hill $f_{X,Y}(x, y)$ at $y_0 = 1.20$, where the
      marginal shadow height is $f_Y(1.20) = 0.194$. What is the area under the <em>raw</em>
      cross-section $f_{X,Y}(x, 1.20)$, and how do you turn it into the conditional density
      $f_{X\mid Y}(x \mid 1.20)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The raw slice already has area 1.000; you only shift its mean to zero to make it conditional.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        The raw slice has area 0.194 (equal to $f_Y(1.20)$); dividing by 0.194 inflates it by $5.15\times$ so its area equals 1.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The raw slice has area $1 - 0.194 = 0.806$; subtracting $f_Y(1.20)$ normalizes the slice to unit area.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="jm-q2" data-answer="a">
    <p class="quiz-q">
      2. On the <strong>Banana Crescent</strong> landscape, Pearson correlation is exactly
      $\rho = 0.000$, yet mutual information is $I(X; Y) = 0.428\text{ nats}$ (higher than a
      $\rho = 0.75$ Gaussian). What does the signed residual heatmap
      $f_{X,Y}(x, y) - f_X(x) f_Y(y)$ show?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Strong crimson excess along the curved U-ridge and blue deficit in the hollow above it, proving $X$ and $Y$ are strongly dependent despite $\rho = 0$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        A completely flat zero map everywhere, because $\rho = 0$ forces $f_{X,Y} = f_X f_Y$ for all continuous distributions.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Purely positive residuals everywhere, because a curved ridge contains more total probability than 1.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="jm-q3" data-answer="c">
    <p class="quiz-q">
      3. On the <strong>Split Ridge (Y-Fork)</strong> landscape, unconditional variance is
      $\mathrm{Var}(X) = 1.322$, while slicing at $y_0 = +1.00$ yields
      $\mathrm{Var}(X \mid Y = +1.00) = 1.966$. Why doesn&rsquo;t that violate the Law of
      Total Variance?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because the Law of Total Variance only applies when $X$ and $Y$ are independent.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because the marginal variance $\mathrm{Var}(X)$ always equals the <em>maximum</em> of $\mathrm{Var}(X \mid Y = y)$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The law bounds the <em>average</em> conditional variance $\mathbb{E}[\mathrm{Var}(X \mid Y)] \le \mathrm{Var}(X)$; a wide twin-peaked fork ($1.966$) is offset by the narrow stem ($0.179$).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
