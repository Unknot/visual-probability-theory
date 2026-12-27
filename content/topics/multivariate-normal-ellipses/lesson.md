<section class="prose">
  <h2><span class="sec-num">01</span>Sliced Gaussian Hill: Marginal Shadow vs. Conditional Ribbon</h2>
  <p>
    In <a href="#/topic/distribution-stories">The Zoo Isn&rsquo;t Random: Stories Behind the Classic Distributions</a>,
    a single Gaussian bell sits on a line. Lift it to two variables $(X_1, X_2)$ and you
    get a smooth hill whose level sets are nested ellipses. Now ask two very different
    questions about $X_2$: what do you see if you shine a flashlight straight across the
    hill to cast its <strong>marginal shadow</strong>, versus slicing straight through the
    hill with a vertical knife at $X_1 = x_1^*$ to read its <strong>conditional ribbon</strong>?
  </p>
  <p>
    Drag the vertical knife directly across the left contour plot (or move the sliders
    below) to compare the wide marginal bell of $X_2$ against the shifted, narrower
    conditional slice&mdash;and notice that the center of every vertical slice traces a
    perfect straight line:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Bivariate Gaussian Contours &mdash; Marginal Shadow vs. Knife Slice</span>
      <div class="viz-presets" role="group" aria-label="Bivariate Gaussian correlation and slice presets">
        <button type="button" class="pill mvn-preset" data-preset="uncorr" aria-pressed="false">Uncorrelated (&rho;=0)</button>
        <button type="button" class="pill mvn-preset" data-preset="strong" aria-pressed="true">Strong (&rho;=+0.80)</button>
        <button type="button" class="pill mvn-preset" data-preset="inverse" aria-pressed="false">Inverse (&rho;=&minus;0.75)</button>
        <button type="button" class="pill mvn-preset" data-preset="extreme" aria-pressed="false">Far Slice (x&#x2081;=2.0)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mvn-slice" class="viz-canvas" style="height: 335px;"
        aria-label="Interactive two-panel visualization showing bivariate Gaussian covariance ellipses with a draggable vertical knife slice at x1 and regression line on the left, paired with the wide marginal bell p(x2) and narrower shifted conditional slice p(x2 | x1) on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-mvn-marg"></span>Marginal shadow $p(x_2)$ &amp; $\Sigma$ ellipses</span>
        <span class="legend-item" data-hl="cond-variance"><span class="swatch" id="sw-mvn-cond"></span>Conditional slice $p(x_2 \mid x_1^*)$ (drag knife!)</span>
        <span class="legend-item" data-hl="cond-mean-shift"><span class="swatch" id="sw-mvn-line" style="height:2px;border-top:2px dashed;background:none;"></span>Conditional mean line $\mathbb{E}[X_2 \mid x_1]$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="mvn-slice-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Correlation $\rho$ (tilt &amp; squeeze)</span>
          <span class="control-val" id="val-mvn-rho">+0.80</span>
        </div>
        <input id="sl-mvn-rho" type="range" min="-0.92" max="0.92" step="0.02" value="0.80" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Vertical spread $\sigma_2$</span>
          <span class="control-val" id="val-mvn-s2">1.00</span>
        </div>
        <input id="sl-mvn-s2" type="range" min="0.50" max="1.80" step="0.05" value="1.00" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Knife slice $x_1^*$ (drag canvas!)</span>
          <span class="control-val" id="val-mvn-x1">1.50</span>
        </div>
        <input id="sl-mvn-x1" type="range" min="-2.60" max="2.60" step="0.05" value="1.50" />
      </div>
    </div>
    <div class="eq-bridge" id="mvn-slice-eq"></div>
  </div>

  $$X_2 \mid (X_1 = x_1) \;\sim\; \mathcal{N}\!\left(\hl{cond-mean-shift}{amber}{\mu_2 + \rho\frac{\sigma_2}{\sigma_1}(x_1 - \mu_1)},\;\; \hl{cond-variance}{teal}{\sigma_2^2(1 - \rho^2)}\right)$$

  <div class="aha-box">
    <span class="aha-label">Regression Is a Knife Slice Through a Gaussian Hill</span>
    Two classic insights fall out of the picture immediately. First, as we connect geometrically in
    <a href="#/topic/linear-regression-geometry">Linear Regression as Orthogonal Projection</a>,
    the conditional mean $\mathbb{E}[X_2 \mid X_1 = x_1]$ is automatically a straight line of
    slope $\rho\,\sigma_2/\sigma_1$&mdash;and when $\sigma_1 = \sigma_2 = 1$ with $\rho = 0.80$,
    standing two standard deviations out ($x_1 = 2.0$) places the average $X_2$ at only
    1.60, not 2.0 (<strong>regression to the mean</strong>). Second, the conditional bell&rsquo;s
    width does <em>not</em> depend on where you slice: every vertical slice shrinks variance by
    the exact factor $1 - \rho^2$ (at $\rho = 0.80$, variance drops to 36% and SD drops to
    0.60). <strong>Zero Lies caveat:</strong> do not confuse 1D and 2D contour masses! While
    the 1D marginal interval $[-\sigma_1, +\sigma_1]$ traps $68.3\%$ of samples, the 2D
    unit-Mahalanobis ellipse $\mathbf{x}^\top \Sigma^{-1}\mathbf{x} \le 1$ captures only
    $1 - e^{-1/2} \approx 39.3\%$; capturing $68.3\%$ in 2D requires radius $c \approx 1.515$,
    and $95\%$ requires $c \approx 2.448$ (previewing the volume shift in Section&nbsp;03).
    For a deeper look at tilted clouds and nonlinear dependence, foreshadow
    <a href="#/topic/covariance-and-correlation">Covariance &amp; Correlation as Shadow Geometry</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify bivariate slice mean, SD &amp; 2D contour mass (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mvn-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mvn-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mvn-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); rho &lt;- 0.80; x1_star &lt;- 2.0
z1 &lt;- rnorm(40000); z2 &lt;- rnorm(40000)
x1 &lt;- z1; x2 &lt;- rho * z1 + sqrt(1 - rho^2) * z2     # Cholesky draw
slice &lt;- x2[abs(x1 - x1_star) &lt; 0.08]               # thin knife ribbon
mahal2 &lt;- (x1^2 - 2 * rho * x1 * x2 + x2^2) / (1 - rho^2)
c(emp_mean = round(mean(slice), 3), theory_mean = rho * x1_star,
  emp_sd = round(sd(slice), 3), theory_sd = round(sqrt(1 - rho^2), 3),
  mass_c1 = round(mean(mahal2 &lt;= 1), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mvn-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); rho, x1_star = 0.80, 2.0
z1, z2 = rng.standard_normal(40000), rng.standard_normal(40000)
x1, x2 = z1, rho * z1 + np.sqrt(1 - rho**2) * z2    # Cholesky draw
sl = x2[np.abs(x1 - x1_star) &lt; 0.08]                # thin knife ribbon
mahal2 = (x1**2 - 2 * rho * x1 * x2 + x2**2) / (1 - rho**2)
print(f"mean={sl.mean():.3f} (th {rho*x1_star:.2f}) sd={sl.std():.3f} (th {np.sqrt(1-rho**2):.3f}) P(c&lt;=1)={np.mean(mahal2&lt;=1):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Covariance $\Sigma$ vs. Precision $\Lambda = \Sigma^{-1}$: Rubber Springs</h2>
  <p>
    Covariance $\Sigma$ tells you how pairs of variables move together when everything else is
    left free to wobble. Its inverse&mdash;the <strong>precision matrix</strong>
    $\Lambda = \Sigma^{-1}$&mdash;speaks a completely different physical language. Picture
    three nodes $(X_1, X_2, X_3)$ tethered to anchors by springs of stiffness $a$ and joined
    to each other by rubber springs of stiffness $\kappa_{ij}$. The negative log-density
    $\tfrac{1}{2}\mathbf{x}^\top \Lambda \mathbf{x}$ is literally the elastic energy stored
    in that spring web!
  </p>
  <p>
    Start in the <strong>Chain ($X_1 - X_2 - X_3$)</strong> preset where $\kappa_{13} = 0$:
    no spring connects $X_1$ directly to $X_3$. Yet watch the dashed marginal ellipse tilt
    positively ($\Sigma_{13} = 0.45$, $\rho_{13} = 0.474$). Now click
    <strong>Pin $X_2 = 0$</strong> (conditioning on the middle node): the indirect tug dies
    instantly, leaving a perfectly axis-aligned conditional ellipse because
    $\Lambda_{13} = 0$. Turn up direct spring $\kappa_{13}$ to tilt it back:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Rubber-Spring Network &mdash; Marginal $\Sigma$ vs. Precision $\Lambda = \Sigma^{-1}$</span>
      <div class="viz-presets" role="group" aria-label="Precision spring network presets and conditioning toggle">
        <button type="button" class="pill pr-preset" data-preset="chain" aria-pressed="true">Chain (&kappa;&#x2081;&#x2083;=0)</button>
        <button type="button" class="pill pr-preset" data-preset="direct" aria-pressed="false">Direct (&kappa;&#x2081;&#x2083;=1.0)</button>
        <button type="button" class="pill pr-preset" data-preset="tight" aria-pressed="false">Stiff Bridge (&kappa;=3.0)</button>
        <button type="button" class="pill pr-pin" id="btn-pr-pin" aria-pressed="false">Pin X&#x2082; = 0</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mvn-precision" class="viz-canvas" style="height: 345px;"
        aria-label="Two-panel visualization showing a 3-node rubber-spring graph with live Covariance Sigma and Precision Lambda matrices on the left, paired with overlapping marginal (X1, X3) covariance ellipse and conditional (X1, X3 | X2) precision ellipse on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-pr-marg"></span>Marginal ellipse from $\Sigma_{13}$ (free $X_2$)</span>
        <span class="legend-item" data-hl="partial-corr"><span class="swatch" id="sw-pr-cond"></span>Conditional ellipse from $\Lambda_{13}$ ($X_2$ pinned)</span>
        <span class="legend-item"><span class="swatch" id="sw-pr-zero"></span>Zero entry ($\Lambda_{13} = 0$: no direct spring)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="pr-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Bridge springs $\kappa_{12} = \kappa_{23}$</span>
          <span class="control-val" id="val-pr-k12">1.50</span>
        </div>
        <input id="sl-pr-k12" type="range" min="0.00" max="4.00" step="0.10" value="1.50" />
      </div>
      <div class="control-item" data-hl="spring-coupling">
        <div class="control-label">
          <span>Direct spring $\kappa_{13} = -\Lambda_{13}$</span>
          <span class="control-val" id="val-pr-k13">0.00</span>
        </div>
        <input id="sl-pr-k13" type="range" min="0.00" max="3.00" step="0.10" value="0.00" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Anchor stiffness $a$ (grounds each node)</span>
          <span class="control-val" id="val-pr-a">0.50</span>
        </div>
        <input id="sl-pr-a" type="range" min="0.20" max="2.00" step="0.05" value="0.50" />
      </div>
    </div>
    <div class="eq-bridge" id="pr-eq"></div>
  </div>

  $$E(\mathbf{x}) \;=\; \frac{1}{2}\mathbf{x}^\top \Lambda \mathbf{x} \;=\; \frac{1}{2}\sum_i a\,x_i^2 + \frac{1}{2}\sum_{i < j} \hl{spring-coupling}{amber}{\kappa_{ij}(x_i - x_j)^2}, \qquad \rho_{13 \mid 2} \;=\; \hl{partial-corr}{teal}{-\frac{\Lambda_{13}}{\sqrt{\Lambda_{11}\Lambda_{33}}}}$$

  <div class="aha-box">
    <span class="aha-label">Zeros in Precision Mean Conditional Independence</span>
    Notice the clean division of labor: <strong>zero in $\Sigma$</strong> means two variables are
    <em>marginally</em> independent; <strong>zero in $\Lambda = \Sigma^{-1}$</strong> means
    there is no direct rubber spring between them, so they are <em>conditionally</em>
    independent given the rest! That is why precision matrices are typically sparse while
    their inverses $\Sigma$ are completely dense: indirect vibrations ripple along every chain
    in the graph. Notice also the direct bridge to
    <a href="#/topic/causal-dags-confounding">Causal DAGs &amp; Confounding</a>: pinning $X_2$
    blocks the chain $X_1 - X_2 - X_3$, turning $\rho_{13} = 0.474$ into
    $\rho_{13 \mid 2} = 0$. (And in a <em>natural</em> parameterization, Gaussian Bayes
    updating simply adds precision matrices: $\Lambda_{\mathrm{post}} = \Lambda_0 + \Lambda_{\mathrm{data}}$!)
    <strong>Zero Lies caveat:</strong> for non-Gaussian distributions, a zero partial
    correlation does <em>not</em> guarantee conditional independence&mdash;only the quadratic
    energy of the Gaussian turns &ldquo;no direct spring&rdquo; into exact independence.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Spring precision $\Lambda$ vs. dense covariance $\Sigma$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mvn-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mvn-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mvn-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>a &lt;- 0.5; k12 &lt;- 1.5; k23 &lt;- 1.5; k13 &lt;- 0.0        # chain: no 1-3 spring
L &lt;- matrix(c(a + k12 + k13, -k12, -k13,
              -k12, a + k12 + k23, -k23,
              -k13, -k23, a + k23 + k13), 3, 3, byrow = TRUE)
S &lt;- solve(L)                                        # dense covariance
r_marg &lt;- S[1, 3] / sqrt(S[1, 1] * S[3, 3])
r_cond &lt;- -L[1, 3] / sqrt(L[1, 1] * L[3, 3])
c(S13 = S[1, 3], L13 = L[1, 3], r_marg = round(r_marg, 3), r_cond = round(r_cond, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mvn-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
a, k12, k23, k13 = 0.5, 1.5, 1.5, 0.0               # chain: no 1-3 spring
L = np.array([[a + k12 + k13, -k12, -k13],
              [-k12, a + k12 + k23, -k23],
              [-k13, -k23, a + k23 + k13]])
S = np.linalg.inv(L)                                 # dense covariance
r_marg = S[0, 2] / np.sqrt(S[0, 0] * S[2, 2])
r_cond = -L[0, 2] / np.sqrt(L[0, 0] * L[2, 2])
print(f"S13={S[0,2]:.3f} L13={L[0,2]:.3f} r_marg={r_marg:.3f} r_cond={r_cond:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>MacKay&rsquo;s High-D Gaussian Soap Bubble: Life at Radius $\sqrt{D}$</h2>
  <p>
    Here is one of the sharpest intuition traps in all of statistics and machine learning.
    For a standard $D$-dimensional Gaussian $\mathbf{x} \sim \mathcal{N}(\mathbf{0}, I_D)$,
    the pointwise density $p(\mathbf{x}) = (2\pi)^{-D/2} e^{-r^2/2}$ <em>always</em> peaks at
    the origin $r = 0$. So where do random draws land when $D = 50$ or $D = 100$?
  </p>
  <p>
    Not near the origin! As David MacKay highlights in
    <em>Information Theory, Inference, and Learning Algorithms</em> (Ch.&nbsp;4 &amp; 29),
    there is almost no <em>volume</em> near $r = 0$: the surface area of a thin spherical shell
    grows like $r^{D-1}$. Multiplying a plummeting density by an exploding shell volume carves
    out a hollow <strong>soap bubble</strong> at radius $r \approx \sqrt{D}$ with nearly constant
    thickness ($\mathrm{SD}(R) \approx 1/\sqrt{2} \approx 0.707$). Slide dimension $D$ upward and
    watch the inner cloud evacuate the center completely:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">MacKay&rsquo;s High-D Soap Bubble &mdash; Density Peak vs. Shell Volume $r^{D-1}$</span>
      <div class="viz-presets" role="group" aria-label="Dimension presets for Gaussian soap bubble">
        <button type="button" class="pill sb-preset" data-d="2" aria-pressed="false">D = 2 (Disk)</button>
        <button type="button" class="pill sb-preset" data-d="10" aria-pressed="false">D = 10</button>
        <button type="button" class="pill sb-preset" data-d="50" aria-pressed="true">D = 50 (Bubble)</button>
        <button type="button" class="pill sb-preset" data-d="100" aria-pressed="false">D = 100</button>
        <button type="button" class="pill sb-preset" data-d="200" aria-pressed="false">D = 200</button>
        <button type="button" class="pill sb-reseed" id="btn-sb-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mvn-bubble" class="viz-canvas" style="height: 340px;"
        aria-label="Two-panel high-dimensional Gaussian soap-bubble visualization showing 360 polar-projected Monte Carlo radii evacuating the origin toward the sqrt(D) ring on the left, paired with normalized pointwise density, volume factor r^(D-1), and resulting thin radial mass peak p_R(r) on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="shell-thickness"><span class="swatch" id="sw-sb-mass"></span>Radial mass $p_R(r)$ &amp; $\pm 1$ shell band</span>
        <span class="legend-item" data-hl="point-density"><span class="swatch" id="sw-sb-pdf" style="height:2px;border-top:2px dashed;background:none;"></span>Pointwise density $p(\mathbf{x}) \propto e^{-r^2/2}$ (peaks at 0!)</span>
        <span class="legend-item" data-hl="shell-volume"><span class="swatch" id="sw-sb-vol"></span>Shell volume $r^{D-1}$ / $\sqrt{D}$ ring</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="sb-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Dimension $D$ (watch the center empty!)</span>
          <span class="control-val" id="val-sb-d">D = 50</span>
        </div>
        <input id="sl-sb-d" type="range" min="1" max="200" step="1" value="50" />
      </div>
    </div>
    <div class="eq-bridge" id="sb-eq"></div>
  </div>

  $$p_R(r) \;\propto\; \hl{shell-volume}{amber}{\underbrace{r^{D-1}}_{\text{shell volume}}}\;\cdot\;\hl{point-density}{blue}{\underbrace{\exp\!\left(-\tfrac{1}{2}r^2\right)}_{\text{point density}}}, \qquad r_{\mathrm{mode}} = \sqrt{D - 1}, \qquad \hl{shell-thickness}{teal}{\mathrm{SD}(R) \approx \frac{1}{\sqrt{2}} \approx 0.707}$$

  <div class="aha-box">
    <span class="aha-label">The Continuous Typical Set Lives Far From the Peak</span>
    At $D = 50$, the density on the soap bubble ($r = \sqrt{50} \approx 7.07$) is
    $e^{-25} \approx 1.4 \times 10^{-11}$ times <em>smaller</em> than at the peak $r = 0$.
    Yet $84.3\%$ of all samples fall inside the narrow shell $|\,r - \sqrt{50}\,| \le 1$, and
    only about $1.3 \times 10^{-8}$ land inside half that radius ($r < \sqrt{50}/2$)! Push to
    $D = 100$ and the inner half-radius probability plummets to $1.1 \times 10^{-15}$, while the
    shell width stays stuck at $\approx 0.706$&mdash;so its <em>relative</em> thickness drops to
    $7.1\%$. This is the exact continuous cousin of the discrete typical set in
    <a href="#/topic/entropy-kl-divergence">Entropy, Cross-Entropy &amp; KL Divergence</a>:
    typical draws do not sit at the maximum-density mode; they sit where density and volume
    strike a truce. <strong>Zero Lies caveat:</strong> the left plot is a <em>polar radial
    view</em> (each dot keeps its true $D$-dimensional length $R_i = \|\mathbf{x}_i\|$ but
    takes a random angle on screen). If you instead took a flat 2D coordinate shadow
    $(X_1, X_2)$, you would just see a boring $\mathcal{N}(\mathbf{0}, I_2)$ disk&mdash;the
    extra length hides in the other $D - 2$ orthogonal directions!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; High-D Gaussian soap bubble at radius $\sqrt{D}$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mvn-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mvn-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mvn-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(7); n &lt;- 5000
for (D in c(2, 10, 50, 100)) {
  X &lt;- matrix(rnorm(n * D), nrow = n, ncol = D)
  r &lt;- sqrt(rowSums(X^2))                           # exact Euclidean radius
  cat(sprintf("D=%3d  mean=%.2f  sd=%.3f  in_half=%.4f  in_band=%.3f\n",
      D, mean(r), sd(r), mean(r &lt; sqrt(D) / 2), mean(abs(r - sqrt(D)) &lt;= 1)))
}</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mvn-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(7); n = 5000
for D in (2, 10, 50, 100):
    X = rng.standard_normal((n, D))
    r = np.linalg.norm(X, axis=1)                   # exact Euclidean radius
    print(f"D={D:3d}  mean={r.mean():.2f}  sd={r.std():.3f}  in_half={np.mean(r &lt; np.sqrt(D)/2):.4f}  in_band={np.mean(np.abs(r - np.sqrt(D)) &lt;= 1):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="mvn-q1" data-answer="b">
    <p class="quiz-q">
      1. Three jointly Gaussian variables $(X_1, X_2, X_3)$ form a spring chain with
      precision entry $\Lambda_{13} = 0$, yet their covariance entry is $\Sigma_{13} = 0.45$.
      What happens when you condition on $X_2$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Nothing changes: $X_1$ and $X_3$ keep their correlation $\rho_{13} = 0.474$ because $\Sigma_{13}$ is nonzero.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $X_1$ and $X_3$ become independent ($\rho_{13 \mid 2} = 0$) and their conditional ellipse aligns with the coordinate axes, because pinning $X_2$ cuts the only spring path connecting them.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $X_1$ and $X_3$ become negatively correlated because $X_2$ steals all the variance.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="mvn-q2" data-answer="c">
    <p class="quiz-q">
      2. A standard Gaussian $\mathbf{x} \sim \mathcal{N}(\mathbf{0}, I_{100})$ in
      $D = 100$ dimensions has its maximum density at the origin $\mathbf{x} = \mathbf{0}$.
      Where do almost all random samples actually land?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Inside the ball $r < 1$, tightly packed around the origin where $p(\mathbf{x})$ is largest.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Uniformly spread from $r = 0$ out to $r = 10$, with thickness growing proportionally to $\sqrt{D}$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Inside a thin hollow shell around radius $\sqrt{100} = 10$ (with roughly $84\%$ between $r = 9$ and $r = 11$), because shell volume $r^{99}$ overpowers the decaying peak density.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
