<section class="prose">
  <h2><span class="sec-num">2.1</span>Probability Mass on a Beam: Expectation as the Balance Point</h2>
  <p>
    If events are painted areas inside a unit square (as in
    <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>),
    a <strong>random variable</strong> $X$ turns those areas into concrete numbers along a
    ruler—and stacks each outcome&rsquo;s probability $p_i = \mathbb{P}(X = x_i)$ like a
    weighted block on a stiff, weightless seesaw.
  </p>
  <p>
    Where must you slide the triangular fulcrum $c$ so the beam stays perfectly flat?
    Each block pulls with a <strong>torque</strong> equal to
    <code>mass &times; lever arm</code>, or $p_i(x_i - c)$. Drag the fulcrum slider—or grab
    any weight block directly on the beam—and hunt for the point where left and right
    torques cancel to zero:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Probability Balance Beam &mdash; Drag Weights or Slide the Fulcrum</span>
      <div class="viz-presets" role="group" aria-label="Distribution presets">
        <button type="button" class="pill beam-preset" data-beam="die" aria-pressed="true">Fair Die 1&ndash;6</button>
        <button type="button" class="pill beam-preset" data-beam="skewed" aria-pressed="false">Skewed Outlier</button>
        <button type="button" class="pill beam-preset" data-beam="bimodal" aria-pressed="false">Twin Peaks</button>
        <button type="button" class="pill beam-preset" data-beam="bet" aria-pressed="false">Asymmetric Bet</button>
        <button type="button" class="pill beam-preset" data-beam="heavy" aria-pressed="false">Heavy Tail</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-beam" class="viz-canvas" style="height: 315px; touch-action: none;"
        aria-label="Interactive seesaw balance beam showing weighted probability blocks, torque arrows, the expectation fulcrum mu, and an optional median marker"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-beam-mass"></span>Probability mass $p_i$ (drag left/right or up/down)</span>
        <span class="legend-item" data-hl="expectation-fulcrum"><span class="swatch" id="sw-beam-mu"></span>Balance point $\mu = \mathbb{E}[X]$</span>
        <span class="legend-item"><span class="swatch" id="sw-beam-med" style="height:2px;border-top:2px dashed;background:none;"></span>Median $m$ (50% mass each side)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="beam-auto-btn" aria-pressed="true">Auto-Balance</button>
        <button type="button" class="btn-secondary" id="beam-median-btn" aria-pressed="true">Show Median</button>
        <button type="button" class="btn-secondary" id="beam-reset-btn">Reset Preset</button>
      </div>
      <div class="viz-readout" id="beam-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Fulcrum position $c$</span>
          <span class="control-val" id="val-fulcrum">3.50</span>
        </div>
        <input id="sl-fulcrum" type="range" min="0" max="10" step="0.05" value="3.50" />
      </div>
    </div>
    <div class="eq-bridge" id="beam-eq"></div>
  </div>

  <p>
    Setting the total torque equal to zero forces the fulcrum straight onto the
    <strong>center of mass</strong>:
  </p>

  $$\sum_i \hl{beam-torque}{crimson}{p_i(x_i - c)} = 0 \iff c = \sum_i x_i p_i = \hl{expectation-fulcrum}{amber}{\mathbb{E}[X]}$$

  <div class="aha-box">
    <span class="aha-label">The Fulcrum Need Not Touch a Block &mdash; &amp; Linearity Is Free</span>
    Click <strong>Fair Die 1&ndash;6</strong> or <strong>Twin Peaks</strong>: the beam
    balances cleanly at 3.5 or right over the empty gap at 5.0—an outcome that
    literally <em>never happens</em>. Even better, because center of mass adds linearly
    across coordinates, <strong>expectation always obeys linearity</strong>:
    $$\mathbb{E}[aX + b] = a\,\mathbb{E}[X] + b, \qquad \mathbb{E}[X + Y] = \mathbb{E}[X] + \mathbb{E}[Y]$$
    That sum rule holds <strong>even when $X$ and $Y$ are strongly dependent</strong>—no
    independence required!
  </div>

  <div class="aha-box">
    <span class="aha-label">Mean vs. Median &amp; Where the Beam Breaks</span>
    Click <strong>Skewed Outlier</strong> and drag the rightmost block even farther right.
    A tiny 10% pebble sitting far out on a long lever arm exerts huge torque, dragging
    $\mathbb{E}[X]$ far past the median $m$ (which only counts how much mass sits on each
    side, ignoring lever length). In Jaynes&rsquo; decision-theory framing, the mean
    minimizes <em>squared</em> loss while the median minimizes <em>absolute</em> loss. And
    if a tail decays so slowly that $\sum_i |x_i| p_i = \infty$ (like a Cauchy variable),
    both lever arms tug infinitely hard and the balance beam simply breaks—the exact
    failure you can watch live in
    <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a> and
    <a href="#/topic/periodic-table-limit-laws">The Periodic Table of Limit Laws</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify zero torque &amp; mean vs. median in 6 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bb-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bb-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bb-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>x &lt;- c(1, 2, 3, 4, 9)
p &lt;- c(0.30, 0.25, 0.20, 0.15, 0.10)
mu &lt;- sum(x * p)                           # fulcrum E[X] = 2.90
torque &lt;- sum(p * (x - mu))                # net torque = 0.00
med &lt;- x[which(cumsum(p) &gt;= 0.5)[1]]       # median = 2 (50% mass split)
c(mean = mu, median = med, torque = round(torque, 12))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bb-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
x = np.array([1, 2, 3, 4, 9], dtype=float)
p = np.array([0.30, 0.25, 0.20, 0.15, 0.10])
mu = float(np.sum(x * p))                  # fulcrum E[X] = 2.90
torque = float(np.sum(p * (x - mu)))       # net torque = 0.00
med = float(x[np.searchsorted(np.cumsum(p), 0.5)])  # median = 2
print(f"mean={mu:.2f}, median={med:.1f}, torque={torque:.12f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">2.2</span>Variance as Rotational Inertia &amp; the Parallel-Axis Bowl</h2>
  <p>
    Two beams can balance at the exact same fulcrum $\mu = 5.0$ and still feel completely
    different if you try to spin them. Weights hugged tightly near the pivot resist
    rotation very little; weights pushed far out toward the ends fight every twist with
    <strong>mass &times; distance squared</strong>.
  </p>
  <p>
    That rotational inertia is <strong>variance</strong>,
    $\mathrm{Var}(X) = \mathbb{E}[(X - \mu)^2]$. Below, widen the spread to watch the
    penalty squares balloon as the <em>square</em> of lever distance—and slide the probe
    pivot $c$ off $\mu$ to see the cost of spinning around the wrong point:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Rotational Inertia &amp; Parallel-Axis Theorem &mdash; Variance Floor + Shift&sup2;</span>
      <div class="viz-presets" role="group" aria-label="Inertia presets">
        <button type="button" class="pill inertia-preset" data-inertia="two_weights" aria-pressed="true">Two Weights</button>
        <button type="button" class="pill inertia-preset" data-inertia="bell" aria-pressed="false">Tight Bell</button>
        <button type="button" class="pill inertia-preset" data-inertia="outlier" aria-pressed="false">Outlier Tug</button>
        <button type="button" class="pill inertia-preset" data-inertia="uniform" aria-pressed="false">Flat Bar</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-inertia" class="viz-canvas" style="height: 300px;"
        aria-label="Split visual showing probability weights with squared-distance penalty squares on one side and the quadratic parallel-axis loss curve E[(X-c)^2] = Var(X) + (mu-c)^2 on the other"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="inertia-floor"><span class="swatch" id="sw-in-var"></span>Variance floor $\mathrm{Var}(X)$ (around $\mu$)</span>
        <span class="legend-item" data-hl="shift-penalty"><span class="swatch" id="sw-in-bias"></span>Shift penalty $(\mu - c)^2$</span>
        <span class="legend-item" data-hl="total-inertia"><span class="swatch" id="sw-in-curve"></span>Total inertia $\mathbb{E}[(X - c)^2]$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="inertia-snap-btn">Snap $c = \mu$</button>
      </div>
      <div class="viz-readout" id="inertia-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Spread multiplier $a$</span>
          <span class="control-val" id="val-spread">1.00&times;</span>
        </div>
        <input id="sl-spread" type="range" min="0.25" max="2.00" step="0.05" value="1.00" />
      </div>
      <div class="control-item" data-hl="shift-penalty">
        <div class="control-label">
          <span>Probe pivot $c$</span>
          <span class="control-val" id="val-center">5.00</span>
        </div>
        <input id="sl-center" type="range" min="1.00" max="9.00" step="0.05" value="5.00" />
      </div>
    </div>
    <div class="eq-bridge" id="inertia-eq"></div>
  </div>

  <div class="aha-box">
    <span class="aha-label">Mechanics Meets Machine Learning</span>
    In classical mechanics, spinning a rigid body around an off-center axis $c$ always adds
    $(\mu - c)^2$ to its center-of-mass inertia. In probability, that exact same identity is
    the <strong>Parallel-Axis Theorem</strong>:
    $$\hl{total-inertia}{purple}{\mathbb{E}[(X - c)^2]} = \hl{inertia-floor}{teal}{\mathrm{Var}(X)} + \hl{shift-penalty}{amber}{(\mu - c)^2}$$
    The parabola bottoms out uniquely at $c = \mu$, proving visually why the mean is the
    optimal constant predictor under squared error. Swap the probe $c$ for a fitted model
    $\hat{f}(x)$ and you are staring straight at the algebraic engine behind the
    <a href="#/topic/bias-variance-tradeoff">Bias&ndash;Variance Tradeoff</a> and
    <a href="#/topic/linear-regression-geometry">Linear Regression as Orthogonal Projection</a>.
    Notice the scaling rules too: shifting a beam by $+b$ leaves inertia unchanged, while
    stretching lever arms by $a$ multiplies variance by $a^2$ and standard deviation by $|a|$:
    $$\mathrm{Var}(aX + b) = a^2\,\mathrm{Var}(X), \qquad \mathrm{SD}(aX + b) = |a|\,\mathrm{SD}(X)$$
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Variance &amp; the Parallel-Axis Theorem in 7 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bb-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bb-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bb-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>x &lt;- c(2, 4, 6, 8); p &lt;- c(0.15, 0.35, 0.35, 0.15)
mu &lt;- sum(x * p); c_pt &lt;- 6.5
var_def &lt;- sum(p * (x - mu)^2)             # E[(X - mu)^2]
var_alt &lt;- sum(p * x^2) - mu^2             # E[X^2] - mu^2
mse_c   &lt;- sum(p * (x - c_pt)^2)           # loss around probe c
c(var_def = var_def, var_alt = var_alt,
  mse_c = mse_c, parallel_axis = var_def + (mu - c_pt)^2)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bb-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
x = np.array([2, 4, 6, 8], dtype=float)
p = np.array([0.15, 0.35, 0.35, 0.15])
mu = float(np.sum(x * p)); c_pt = 6.5
var_def = float(np.sum(p * (x - mu) ** 2)) # E[(X - mu)^2]
var_alt = float(np.sum(p * x ** 2) - mu ** 2)  # E[X^2] - mu^2
mse_c   = float(np.sum(p * (x - c_pt) ** 2))   # loss around probe c
print(f"var={var_def:.3f} ({var_alt:.3f}), mse={mse_c:.3f}, parallel={var_def+(mu-c_pt)**2:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">2.3</span>Pythagorean Standard Deviations &amp; the Law of Cosines</h2>
  <p>
    Means add plainly: if $\mathbb{E}[X] = 0$ and $\mathbb{E}[Y] = 0$, then
    $\mathbb{E}[X + Y] = 0$. What about their <strong>standard deviations</strong>
    $\sigma_X = \mathrm{SD}(X)$ and $\sigma_Y = \mathrm{SD}(Y)$?
  </p>
  <p>
    Because independent swings cancel roughly half the time and reinforce half the time,
    you do <em>not</em> add lengths end-to-end ($\sigma_X + \sigma_Y$). Instead,
    <strong>uncorrelated standard deviations stand at $90^\circ$</strong> and combine like
    the hypotenuse of a right triangle—and when correlation $\rho$ tilts the angle away
    from $90^\circ$, Pythagoras generalizes cleanly to the <strong>Law of Cosines</strong>:
  </p>

  $$\hl{resultant-spread}{teal}{\mathrm{Var}(X + Y)} = \sigma_X^2 + \sigma_Y^2 + \hl{cov-cross-term}{amber}{2\rho\,\sigma_X\sigma_Y}, \qquad \cos\theta = \rho$$

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Vector Addition of Spread &mdash; Pythagoras ($\rho = 0$) to Law of Cosines</span>
      <div class="viz-presets" role="group" aria-label="Correlation presets">
        <button type="button" class="pill pythag-preset" data-pythag="indep" aria-pressed="true">Independent (&rho; = 0)</button>
        <button type="button" class="pill pythag-preset" data-pythag="pos" aria-pressed="false">Locked (&rho; = +1)</button>
        <button type="button" class="pill pythag-preset" data-pythag="neg" aria-pressed="false">Hedge (&rho; = &minus;0.8)</button>
        <button type="button" class="pill pythag-preset" data-pythag="steps" aria-pressed="false">Equal Steps (3, 3)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-pythag" class="viz-canvas" style="height: 300px;"
        aria-label="Split canvas showing tip-to-tail vector triangle of standard deviations sigma X and sigma Y on one side and a 2,000-draw Monte Carlo histogram of X + Y matching the resultant SD on the other"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-py-x"></span>Spread $\sigma_X$</span>
        <span class="legend-item"><span class="swatch" id="sw-py-y"></span>Spread $\sigma_Y$ (turned by $\theta = \arccos\rho$)</span>
        <span class="legend-item" data-hl="resultant-spread"><span class="swatch" id="sw-py-sum"></span>Exact $\mathrm{SD}(X + Y)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="pythag-indep-btn">Snap to Independent (&rho; = 0)</button>
        <button type="button" class="btn-secondary" id="pythag-resample-btn">New 2,000 Draws</button>
      </div>
      <div class="viz-readout" id="pythag-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>$\sigma_X = \mathrm{SD}(X)$</span>
          <span class="control-val" id="val-sx">3.0</span>
        </div>
        <input id="sl-sx" type="range" min="0.5" max="6.0" step="0.1" value="3.0" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>$\sigma_Y = \mathrm{SD}(Y)$</span>
          <span class="control-val" id="val-sy">4.0</span>
        </div>
        <input id="sl-sy" type="range" min="0.5" max="6.0" step="0.1" value="4.0" />
      </div>
      <div class="control-item" data-hl="cov-cross-term">
        <div class="control-label">
          <span>Correlation $\rho$</span>
          <span class="control-val" id="val-rho">0.00</span>
        </div>
        <input id="sl-rho" type="range" min="-1.00" max="1.00" step="0.05" value="0.00" />
      </div>
    </div>
    <div class="eq-bridge" id="pythag-eq"></div>
  </div>

  <div class="aha-box">
    <span class="aha-label">Why $\sqrt{n}$ Rules All of Statistics</span>
    Take $n$ independent steps with the exact same spread $\sigma$ and line them up at
    $90^\circ$ to one another in $n$-dimensional space. Their squared lengths add cleanly:
    $$\mathrm{Var}(X_1 + \cdots + X_n) = n\sigma^2 \implies \mathrm{SD}(X_1 + \cdots + X_n) = \sigma\sqrt{n}$$
    Divide that sum by $n$ to form the sample mean $\bar{X}_n$, and you instantly recover
    the standard error $\mathrm{SE} = \sigma\sqrt{n}/n = \sigma/\sqrt{n}$—the exact scaling
    engine powering <a href="#/topic/convolution-and-clt">Convolution &amp; the CLT</a> and
    <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>.
    To explore what happens when $\rho \ne 0$ in real point clouds, continue to
    <a href="#/topic/covariance-and-correlation">Covariance &amp; Correlation as Shadow Geometry</a>.
  </div>

  <div class="aha-box">
    <span class="aha-label">MacKay&rsquo;s High-Dimensional Gaussian Soap Bubble</span>
    Extend that $n$-dimensional Pythagoras straight to $n$ independent
    $\mathcal{N}(0, 1)$ coordinates: the squared radius $R^2 = \sum_{i=1}^n X_i^2$ has
    mean $\mathbb{E}[R^2] = n$ and standard deviation $\mathrm{SD}(R^2) = \sqrt{2n}$,
    which puts the radius itself at $R \approx \sqrt{n} \pm 1/\sqrt{2}$. As David MacKay
    highlights in <em>Information Theory, Inference, and Learning Algorithms</em>
    (Ch.&nbsp;29), almost all probability mass of a high-dimensional Gaussian sits in a
    thin hollow shell at radius $\sqrt{n}$&mdash;far away from the peak density at the
    origin! Explore that geometry in
    <a href="#/topic/multivariate-normal-ellipses">Multivariate Normal &amp; Precision Ellipses</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify Pythagoras &amp; correlated sums in 8 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bb-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bb-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bb-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(7); n &lt;- 20000; sx &lt;- 3; sy &lt;- 4
z1 &lt;- rnorm(n); z2 &lt;- rnorm(n)
for (rho in c(0.0, 0.8)) {
  x &lt;- sx * z1
  y &lt;- sy * (rho * z1 + sqrt(1 - rho^2) * z2)
  exact &lt;- sqrt(sx^2 + sy^2 + 2 * rho * sx * sy)
  cat(sprintf("rho=%.1f  sim_SD=%.3f  exact=%.3f\n", rho, sd(x + y), exact))
}</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bb-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(7); n = 20_000; sx, sy = 3.0, 4.0
z1, z2 = rng.standard_normal(n), rng.standard_normal(n)
for rho in (0.0, 0.8):
    x = sx * z1
    y = sy * (rho * z1 + np.sqrt(1 - rho**2) * z2)
    exact = np.sqrt(sx**2 + sy**2 + 2 * rho * sx * sy)
    print(f"rho={rho:.1f}  sim_SD={(x + y).std():.3f}  exact={exact:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">2.4</span>Check Your Intuition</h2>
  <p>
    Answer from the <em>picture in your head</em>—torques, inertia squares, and right
    triangles—before clicking:
  </p>

  <div class="quiz-card" data-answer="c">
    <p class="quiz-q">
      1. Suppose two equal weights ($p = 0.5$ each) sit at $x = 4$ and $x = 6$, balancing
      at $\mu = 5$. You slide them outward to $x = 2$ and $x = 8$—<strong>tripling</strong>
      each lever arm. What happens to $\mathrm{Var}(X)$ and $\mathrm{SD}(X)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Both $\mathrm{Var}(X)$ and $\mathrm{SD}(X)$ triple ($3\times$).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $\mathrm{Var}(X)$ triples ($3\times$), and $\mathrm{SD}(X)$ grows by $\sqrt{3}\times$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $\mathrm{Var}(X)$ multiplies by $9\times$ ($3^2$), and $\mathrm{SD}(X)$ triples ($3\times$).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      2. Two <strong>independent</strong> random variables have $\mathrm{SD}(X) = 3$ and
      $\mathrm{SD}(Y) = 4$. What is $\mathrm{SD}(X + Y)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        $3 + 4 = 7$ (spreads add end-to-end).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $\sqrt{3^2 + 4^2} = 5$ (the hypotenuse of a 3&ndash;4&ndash;5 right triangle).
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $(3 + 4) / 2 = 3.5$ (the average of the two spreads).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
