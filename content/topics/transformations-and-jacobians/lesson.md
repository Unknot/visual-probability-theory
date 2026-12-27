<section class="prose">
  <h2><span class="sec-num">01</span>Stretching the Rubber Sheet: Area Must Stay Equal to 1</h2>
  <p>
    Picture a continuous probability density $f_X(x)$ painted onto an elastic rubber sheet.
    The ink represents probability mass, so the total amount of ink on the sheet equals 1.
    Now grab the sheet and warp its horizontal coordinate with a smooth, strictly increasing
    (or decreasing) rule $Y = g(X)$. Whenever the sheet <em>stretches</em> wide, the same ink
    must spread thinner&mdash;density height drops. Whenever the sheet <em>compresses</em>,
    the ink piles up taller.
  </p>
  <p>
    Drag the probe directly across the input sheet (or move the $x_0$ slider) and flip between
    sources and warps&mdash;connecting directly to the story-based curves in
    <a href="#/topic/distribution-stories">The Zoo Isn&rsquo;t Random: Stories Behind Classic Distributions</a>
    and previewing how 2D density hills behave in
    <a href="#/topic/joint-marginal-landscapes">Joint, Marginal &amp; Conditional 2D Landscapes</a>.
    Notice how every equal-width input ribbon maps to a deformed output ribbon whose
    <em>exact shaded area never changes</em>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Elastic Sheet Warper &mdash; $Y = g(X)$ &amp; Local Stretch $|g'(x)|$</span>
      <div class="viz-presets" role="group" aria-label="Source distribution and transformation presets">
        <button type="button" class="pill j1-src" data-src="uniform" aria-pressed="true">Uniform(0,1)</button>
        <button type="button" class="pill j1-src" data-src="normal" aria-pressed="false">Normal(0,1)</button>
        <button type="button" class="pill j1-src" data-src="beta" aria-pressed="false">Beta(2,2)</button>
        <button type="button" class="pill j1-warp" data-warp="pow" aria-pressed="true">x^p</button>
        <button type="button" class="pill j1-warp" data-warp="exp" aria-pressed="false">exp(ax)</button>
        <button type="button" class="pill j1-warp" data-warp="sigmoid" aria-pressed="false">Sigmoid</button>
        <button type="button" class="pill j1-warp" data-warp="explog" aria-pressed="false">&minus;log(1&minus;u)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-jac-warp" class="viz-canvas" style="height: 345px;"
        aria-label="Three-panel Jacobian warper showing the input density f_X(x) with equal-width ribbons on the left, the monotone transformation curve y = g(x) with tangent slope in the center, and the warped output density f_Y(y) conserving total area 1 on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="inverse-pullback"><span class="swatch" id="sw-j1-in"></span>Input density $f_X(x)$</span>
        <span class="legend-item"><span class="swatch" id="sw-j1-out"></span>Output density $f_Y(y)$</span>
        <span class="legend-item" data-hl="area-ink"><span class="swatch" id="sw-j1-probe"></span>Conserved probe ribbon</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="j1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="area-ink">
        <div class="control-label">
          <span>Probe position $x_0$ (or drag on sheet)</span>
          <span class="control-val" id="val-j1-x0">0.25</span>
        </div>
        <input id="sl-j1-x0" type="range" min="0.06" max="0.94" step="0.01" value="0.25" />
      </div>
      <div class="control-item" data-hl="local-stretch">
        <div class="control-label">
          <span id="lbl-j1-param">Exponent $p$</span>
          <span class="control-val" id="val-j1-param">2.00</span>
        </div>
        <input id="sl-j1-param" type="range" min="0.40" max="3.00" step="0.05" value="2.00" />
      </div>
    </div>
    <div class="eq-bridge" id="j1-eq"></div>
  </div>

  $$\hl{area-ink}{amber}{f_Y(y)\,|dy|} = \hl{area-ink}{amber}{f_X(x)\,|dx|} \qquad\Longrightarrow\qquad f_Y(y) = \hl{inverse-pullback}{blue}{f_X\!\bigl(g^{-1}(y)\bigr)}\left|\frac{dx}{dy}\right| = \frac{f_X(x)}{\hl{local-stretch}{crimson}{\bigl|g'(x)\bigr|}}$$

  <div class="aha-box">
    <span class="aha-label">The Jacobian Is Just a Unit-Conversion Factor for Ink</span>
    On <strong>Uniform(0,1)</strong> with $Y = X^2$ ($p = 2$), at $x_0 = 0.25$ the curve is
    flat with slope $|g'(0.25)| = 0.50$: the ribbon compresses to <em>half</em> its width, so
    density doubles to $f_Y(0.0625) = 2.000$. Slide to $x_0 = 0.75$: the slope triples to
    $|g'(0.75)| = 1.50$, stretching the ribbon and dropping density to $f_Y(0.5625) = 0.667$.
    Try <strong>Uniform(0,1)</strong> + <strong>&minus;log(1&minus;u)</strong>: the exact
    inverse-CDF warp turns a flat box into $\mathrm{Exp}(1)$ with mean $1.00$ and
    $\mathbb{P}(Y > 1) = e^{-1} \approx 0.368$. Switch to <strong>Normal(0,1)</strong> +
    <strong>exp(ax)</strong> ($a = 1$): $\exp$ bends additive bell symmetry into the
    right-skewed Log-Normal of
    <a href="#/topic/periodic-table-limit-laws">The Periodic Table of Limit Laws</a>
    (median $1.00$, mean $e^{1/2} \approx 1.649$, $f_Y(1) = 0.3989$). <strong>Zero Lies
    caveat:</strong> the clean one-term formula above requires $g$ to be strictly monotone
    and differentiable; when $g'(x) = 0$ (such as $x^2$ at $x = 0$), the inverse Jacobian
    diverges and the density can spike to $\infty$. And on <strong>Normal(0,1)</strong> with
    <strong>&minus;log(1&minus;u)</strong>, we compose with the probability integral
    transform $u = \Phi(x)$ first so the logarithm always sees inputs inside $(0, 1)$.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact Jacobian densities: Uniform &rarr; Exp(1) &amp; Normal &rarr; Log-Normal (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="jac-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="jac-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="jac-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 100000
u &lt;- runif(n); y_exp &lt;- -log(1 - u)
x &lt;- rnorm(n); y_ln &lt;- exp(x)
f_ln_1 &lt;- dnorm(log(1)) / 1
emp_ln_1 &lt;- mean(abs(y_ln - 1) &lt; 0.05) / 0.10
c(exp_mean = round(mean(y_exp), 3), exp_p_gt1 = round(mean(y_exp &gt; 1), 3),
  ln_med = round(median(y_ln), 3), ln_mean = round(mean(y_ln), 3),
  fY1_exact = round(f_ln_1, 4), fY1_emp = round(emp_ln_1, 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="jac-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); n = 100000
u = rng.random(n); y_exp = -np.log(1 - u)
x = rng.standard_normal(n); y_ln = np.exp(x)
f_ln_1 = (1 / np.sqrt(2 * np.pi)) * np.exp(-0.5 * np.log(1)**2) / 1
emp_ln_1 = np.mean(np.abs(y_ln - 1) &lt; 0.05) / 0.10
print(f"exp_mean={y_exp.mean():.3f} p_gt1={(y_exp&gt;1).mean():.3f} "
      f"ln_med={np.median(y_ln):.3f} ln_mean={y_ln.mean():.3f} "
      f"fY1={f_ln_1:.4f} emp={emp_ln_1:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Folding the Sheet ($Y = X^2$) &amp; 2D Polar Stretch ($r\,dr\,d\theta$)</h2>
  <p>
    What happens when the warp stops being one-to-one? Fold a standard Normal rubber sheet
    across the origin with $Y = X^2$. Every positive output $y > 0$ now receives ink from
    <em>two</em> separate pre-image strips&mdash;one at $+x = +\sqrt{y}$ and one at
    $-x = -\sqrt{y}$&mdash;so the output density simply stacks both Jacobian-scaled branches
    together. As $y \to 0^+$, the parabola flattens ($g'(x) = 2\sqrt{y} \to 0$), crushing
    finite mass into an ever-narrower strip and producing the dramatic $1/(2\sqrt{y})$ spike.
  </p>
  <p>
    Now toggle to <strong>2D Polar Jacobian</strong> to see the exact same area rule in two
    dimensions. When you throw darts uniformly by <em>area</em> onto a unit disk, an equal-width
    ring $[r - \Delta r/2, r + \Delta r/2]$ has circumference $2\pi r$ and area
    $2\pi r\,\Delta r$. Because outer rings sweep out linearly more paper than inner rings, the
    radial density grows linearly as $f_R(r) = 2r$&mdash;not flat $f(r) = 1$!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Non-Monotonic Folding &amp; 2D Polar Area Element</span>
      <div class="viz-presets" role="group" aria-label="Folding versus polar Jacobian toggle">
        <button type="button" class="pill j2-mode" data-mode="fold" aria-pressed="true">Fold: Y = X&sup2;</button>
        <button type="button" class="pill j2-mode" data-mode="polar" aria-pressed="false">2D Polar: r dr d&theta;</button>
        <button type="button" class="pill" id="btn-j2-reseed">Reseed Darts</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-jac-fold" class="viz-canvas" style="height: 345px;"
        aria-label="Interactive toggle between non-monotonic folding Y = X squared summing the positive and negative branches into a chi-squared density with a 1/(2 sqrt y) spike, and a 2D polar dartboard showing outer annuli growing linearly as r dr dtheta with radial density f_R(r) = 2r"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-j2-a"></span><span id="lbl-j2-swa">$+x$ branch / probe ring</span></span>
        <span class="legend-item"><span class="swatch" id="sw-j2-b"></span><span id="lbl-j2-swb">$-x$ branch / inner reference</span></span>
        <span class="legend-item" data-hl="branch-sum"><span class="swatch" id="sw-j2-sum"></span><span id="lbl-j2-swsum">Total $f_Y(y)$ / exact $2r$</span></span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="j2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span id="lbl-j2-probe">Output probe $y_0$ (shrink toward 0!)</span>
          <span class="control-val" id="val-j2-probe">0.36</span>
        </div>
        <input id="sl-j2-probe" type="range" min="0.02" max="2.60" step="0.02" value="0.36" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span id="lbl-j2-param">Input spread $\sigma$</span>
          <span class="control-val" id="val-j2-param">1.00</span>
        </div>
        <input id="sl-j2-param" type="range" min="0.50" max="1.60" step="0.05" value="1.00" />
      </div>
    </div>
    <div class="eq-bridge" id="j2-eq"></div>
  </div>

  $$f_Y(y) = \hl{fold-jacobian}{crimson}{\frac{1}{2\sqrt{y}}}\!\hl{branch-sum}{purple}{\Bigl[f_X(\sqrt{y}) + f_X(-\sqrt{y})\Bigr]}, \qquad dx\,dy = \bigl|\det J\bigr|\,dr\,d\theta = \hl{polar-jacobian}{teal}{r\,dr\,d\theta}, \qquad f_R(r) = \hl{polar-jacobian}{teal}{2r}$$

  <div class="aha-box">
    <span class="aha-label">PDF Height Can Exceed 1&mdash;Even Reach $\infty$!</span>
    Slide $y_0$ down to $0.01$ on $Y = X^2$ with $X \sim \mathcal{N}(0, 1)$: the $\chi^2_1$
    density shoots up to $f_Y(0.01) \approx 3.970$, yet the probability of landing below $0.1$
    is a perfectly ordinary $\mathbb{P}(Y < 0.1) \approx 0.248$. A density is <em>mass per
    unit length</em>, never a raw probability, so an integrable singularity like $1/(2\sqrt{y})$
    is completely valid. Switch to <strong>2D Polar</strong>: only
    $\mathbb{P}(R \le 0.5) = 0.5^2 = 0.250$ of uniform-area darts land inside the inner half of
    the radius, and the average radius is $\mathbb{E}[R] = 2/3 \approx 0.667$. <strong>Zero
    Lies caveat:</strong> reversing that recipe is a classic simulation bug. Picking
    $R \sim \mathrm{Uniform}(0,1)$ and $\Theta \sim \mathrm{Uniform}(0,2\pi)$ does
    <em>not</em> drop darts uniformly on a disk&mdash;dividing by the missing Jacobian $r$
    yields areal density $1/(2\pi r)$, crowding 50% of the darts into the central 25% of area!
    Always sample $R = \sqrt{U}$ when you want uniform area.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Folded $Y = X^2$ spike &amp; uniform-area polar dartboard (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="jac-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="jac-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="jac-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 100000
z &lt;- rnorm(n); y2 &lt;- z^2
f_001 &lt;- (dnorm(sqrt(0.01)) + dnorm(-sqrt(0.01))) / (2 * sqrt(0.01))
px &lt;- runif(n, -1, 1); py &lt;- runif(n, -1, 1)
r_area &lt;- sqrt(px^2 + py^2); r_area &lt;- r_area[r_area &lt;= 1]
c(y2_mean = round(mean(y2), 3), p_y2_lt01 = round(mean(y2 &lt; 0.1), 3),
  f_y001 = round(f_001, 3), p_r_le05 = round(mean(r_area &lt;= 0.5), 3),
  mean_r = round(mean(r_area), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="jac-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); n = 100000
z = rng.standard_normal(n); y2 = z**2
f_001 = (2 / np.sqrt(2 * np.pi) * np.exp(-0.5 * 0.01)) / (2 * np.sqrt(0.01))
pts = rng.uniform(-1, 1, size=(n, 2))
r = np.hypot(pts[:, 0], pts[:, 1]); r_area = r[r &lt;= 1]
print(f"y2_mean={y2.mean():.3f} p_lt01={(y2&lt;0.1).mean():.3f} f_001={f_001:.3f} "
      f"p_r_le05={(r_area&lt;=0.5).mean():.3f} mean_r={r_area.mean():.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Jaynes&rsquo; Bertrand Paradox: Resolving &ldquo;Random&rdquo; by Invariance</h2>
  <p>
    Different coordinates assign different default flat densities&mdash;and as we just saw in
    polar coordinates, &ldquo;uniform&rdquo; depends strictly on which variables you hold
    uniform. In 1889, Joseph Bertrand exposed how dangerous vague wording can be:
    <em>pick a random chord of a unit circle. What is the probability it is longer than the
    side $\sqrt{3}$ of an inscribed equilateral triangle?</em>
  </p>
  <p>
    A chord beats length $\sqrt{3}$ exactly when its midpoint lies inside the concentric
    inner circle of radius $1/2$. Yet three classic recipes give <strong>$1/3$</strong>,
    <strong>$1/2$</strong>, and <strong>$1/4$</strong>. In 1973, E.&nbsp;T.&nbsp;Jaynes
    cut through the stalemate with <strong>transformation invariance</strong>: if you toss
    straws randomly onto a circle drawn on the floor, shifting, zooming, or rotating the
    target circle cannot change the answer. Flip between the three constructions below and
    watch the <strong>Shift &amp; Zoom Inner Circle</strong> test on the right&mdash;only the
    chords generated inside the big circle that also hit the smaller shifted circle are
    kept:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Bertrand Paradox &mdash; Jaynes&rsquo; Shift &amp; Zoom Invariance Test</span>
      <div class="viz-presets" role="group" aria-label="Bertrand chord construction methods and invariance animation">
        <button type="button" class="pill j3-method" data-method="endpoints" aria-pressed="true">1: Endpoints (1/3)</button>
        <button type="button" class="pill j3-method" data-method="radius" aria-pressed="false">2: Radius (1/2)</button>
        <button type="button" class="pill j3-method" data-method="midpoint" aria-pressed="false">3: Midpoint Area (1/4)</button>
        <button type="button" class="pill" id="btn-j3-anim" aria-pressed="false">Animate Shift &amp; Zoom</button>
        <button type="button" class="pill" id="btn-j3-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-jac-bertrand" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel Bertrand Paradox visualization showing a unit circle with inscribed equilateral triangle and sampled random chords on the left, paired with a shifted and scaled inner circle testing whether the chord distribution stays invariant on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-j3-long"></span>Long chord ($\ell > \sqrt{3}\,R$)</span>
        <span class="legend-item"><span class="swatch" id="sw-j3-short"></span>Short chord ($\ell \le \sqrt{3}\,R$)</span>
        <span class="legend-item" data-hl="invariant-measure"><span class="swatch" id="sw-j3-sub"></span>Shifted inner test circle</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="j3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="invariant-measure">
        <div class="control-label">
          <span>Inner circle offset (translation)</span>
          <span class="control-val" id="val-j3-shift">0.38</span>
        </div>
        <input id="sl-j3-shift" type="range" min="0.00" max="0.50" step="0.01" value="0.38" />
      </div>
      <div class="control-item" data-hl="invariant-measure">
        <div class="control-label">
          <span>Inner circle radius $s$ (scale)</span>
          <span class="control-val" id="val-j3-scale">0.45</span>
        </div>
        <input id="sl-j3-scale" type="range" min="0.25" max="0.60" step="0.01" value="0.45" />
      </div>
    </div>
    <div class="eq-bridge" id="j3-eq"></div>
  </div>

  $$\hl{invariant-measure}{purple}{p_{\text{inv}}(r, \theta)\,dr\,d\theta} = \text{const} \quad\Longrightarrow\quad \mathbb{P}(\ell > \sqrt{3}\,R) = \frac{1}{2}$$

  <div class="aha-box">
    <span class="aha-label">Only One Measure Survives Translation, Scale &amp; Rotation</span>
    With a smaller circle of radius $s = 0.45$ shifted to $(0.35, 0.15)$ inside the unit disk,
    <strong>Method 1 (Endpoints)</strong> jumps from $\approx 0.332$ in the big circle to
    $\approx 0.485$ in the shifted circle (a drift of $+0.153$!). <strong>Method 3 (Midpoint
    Area)</strong> jumps even harder, from $\approx 0.250$ to $\approx 0.420$ (drift
    $+0.171$!). Only <strong>Method 2 (Random Radius)</strong> stays glued to the exact same
    law: $\approx 0.502$ vs. $\approx 0.498$ (drift $-0.005$, pure Monte Carlo noise). Because
    its flat density $dr\,d\theta$ is the unique measure invariant under rigid shifts, rotations,
    and zooming, it is the only solution to the <em>well-posed</em> straw-tossing problem.
    This same invariance principle later drives Jeffreys&rsquo; reparameterization-invariant
    prior in
    <a href="#/topic/fisher-information-cramer-rao">Fisher Information &amp; the Cram&eacute;r&ndash;Rao Speed Limit</a>,
    where $\sqrt{\mathcal{I}(\theta)}$ automatically carries the Jacobian factor
    $|d\theta/d\phi|$. <strong>Zero Lies caveat:</strong> Methods 1 and 3 are not broken
    mathematics&mdash;if a physical apparatus truly samples two independent points on the rim,
    the answer really is $1/3$; if it truly drops a point uniformly by area inside the disk,
    the answer really is $1/4$. Invariance selects $1/2$ strictly when the observer lacks
    information about the circle&rsquo;s exact position, size, and orientation.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Bertrand&rsquo;s 3 chord rules &amp; Shift-and-Zoom invariance drift (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="jac-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="jac-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="jac-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); m &lt;- 60000; sx &lt;- 0.35; sy &lt;- 0.15; sr &lt;- 0.45
inv_test &lt;- function(name, nx, ny, p) {
  d &lt;- abs(nx * sx + ny * sy - p); hit &lt;- d &lt; sr
  cat(sprintf("%-9s big=%.3f  small=%.3f  drift=%+.3f\n",
              name, mean(p &lt; 0.5), mean(d[hit] &lt; 0.5 * sr),
              mean(d[hit] &lt; 0.5 * sr) - mean(p &lt; 0.5))) }
a1 &lt;- runif(m,0,2*pi); a2 &lt;- runif(m,0,2*pi); mx &lt;- 0.5*(cos(a1)+cos(a2)); my &lt;- 0.5*(sin(a1)+sin(a2))
inv_test("Endpoints", cos(atan2(my,mx)), sin(atan2(my,mx)), sqrt(mx^2+my^2))
t2 &lt;- runif(m,0,2*pi); inv_test("Radius", cos(t2), sin(t2), runif(m))
t3 &lt;- runif(m,0,2*pi); inv_test("Midpoint", cos(t3), sin(t3), sqrt(runif(m)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="jac-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); m, sx, sy, sr = 60000, 0.35, 0.15, 0.45
def inv_test(name, nx, ny, p):
    d = np.abs(nx * sx + ny * sy - p); hit = d &lt; sr
    b, s = (p &lt; 0.5).mean(), (d[hit] &lt; 0.5 * sr).mean()
    print(f"{name:9s} big={b:.3f}  small={s:.3f}  drift={s-b:+.3f}")
a1, a2 = rng.uniform(0,2*np.pi,m), rng.uniform(0,2*np.pi,m)
mx, my = 0.5*(np.cos(a1)+np.cos(a2)), 0.5*(np.sin(a1)+np.sin(a2))
inv_test("Endpoints", np.cos(np.arctan2(my,mx)), np.sin(np.arctan2(my,mx)), np.hypot(mx,my))
t2 = rng.uniform(0,2*np.pi,m); inv_test("Radius", np.cos(t2), np.sin(t2), rng.random(m))
t3 = rng.uniform(0,2*np.pi,m); inv_test("Midpoint", np.cos(t3), np.sin(t3), np.sqrt(rng.random(m)))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="jac-q1" data-answer="b">
    <p class="quiz-q">
      1. A smooth, strictly increasing map $Y = g(X)$ stretches the rubber probability sheet
      around $x_0$ so that $|g'(x_0)| = 4$. How does the transformed density height
      $f_Y(g(x_0))$ compare to the original height $f_X(x_0)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It is 4 times taller, because the Jacobian multiplies $f_X(x_0)$ by $|g'(x_0)|$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It is one-quarter as tall, because stretching a strip to 4 times its width forces height to divide by 4 to conserve area.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It stays identical because $g$ is strictly increasing and preserves order.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="jac-q2" data-answer="a">
    <p class="quiz-q">
      2. If you drop a dart uniformly by <em>area</em> inside the unit disk, why is the radial
      density $f_R(r) = 2r$ instead of constant $f_R(r) = 1$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because the polar Jacobian $r\,dr\,d\theta$ makes each thin outer ring of width $dr$ have circumference $2\pi r$, so outer rings hold linearly more area (and darts) than inner rings.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because darts bounce away from the center when using Cartesian coordinates.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because the disk area is $2\pi$ rather than $\pi$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="jac-q3" data-answer="c">
    <p class="quiz-q">
      3. In Bertrand&rsquo;s Paradox, which random-chord construction remains invariant when
      you shift, rotate, and shrink a smaller test circle inside the unit disk&mdash;preserving
      the same probability that a chord beats the inscribed triangle&rsquo;s side length?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Method 1: Random Endpoints ($\mathbb{P} = 1/3$).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Method 3: Random Midpoint uniform by area ($\mathbb{P} = 1/4$).
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Method 2: Random Radius uniform in $(r, \theta)$ ($\mathbb{P} = 1/2$), because its flat measure $dr\,d\theta$ is invariant under translation, scaling, and rotation.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
