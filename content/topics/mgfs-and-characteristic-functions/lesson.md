<section class="prose">
  <h2><span class="sec-num">01</span>Spinning Phasor Compasses on the Unit Circle</h2>
  <p>
    In <a href="#/topic/convolution-and-clt">What Really Is a Convolution? (Dice to CLT)</a>,
    adding independent random variables forced us to flip, slide, and integrate overlapping
    densities. What if there were a lens that converted that sliding integral into plain
    multiplication&mdash;without ever blowing up to infinity?
  </p>
  <p>
    Wrap the number line around the unit circle in the complex plane using Euler&rsquo;s
    compass needle, $e^{itx} = \cos(tx) + i\sin(tx)$. Every outcome $x$ gets an arrow of
    length 1 pointing at angle $tx$ radians, where the frequency slider $t$ controls how
    tightly you wind the line around the circle. The <strong>characteristic function</strong>
    $\varphi_X(t) = \mathbb{E}[e^{itX}]$ is simply the <em>center of mass</em> of those
    weighted compass arrows inside the unit disk!
  </p>
  <p>
    Pick a distribution and drag frequency $t$ (or press <strong>Play</strong>). Start with
    the <strong>Fair Die</strong> at $t = 1.20$: its six arrows fan evenly into a pinwheel,
    pulling the crimson centroid near the origin. Switch to <strong>Uniform $[-1, 1]$</strong>
    and drag $t$ past $\pi \approx 3.14$ to watch symmetry pin the centroid strictly to the
    real axis&mdash;even crossing zero and going negative! Then try <strong>Symmetric Cauchy</strong>
    to spot the sharp V-shaped cusp at $t = 0$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Spinning Phasor Compasses &mdash; $\varphi_X(t) = \mathbb{E}[e^{itX}]$</span>
      <div class="viz-presets" role="group" aria-label="Distribution presets and frequency animation">
        <button type="button" class="pill cf1-preset" data-dist="die" aria-pressed="true">Fair Die</button>
        <button type="button" class="pill cf1-preset" data-dist="bernoulli" aria-pressed="false">Bernoulli(0.3)</button>
        <button type="button" class="pill cf1-preset" data-dist="normal" aria-pressed="false">Standard Normal</button>
        <button type="button" class="pill cf1-preset" data-dist="uniform" aria-pressed="false">Uniform[&minus;1, 1]</button>
        <button type="button" class="pill cf1-preset" data-dist="cauchy" aria-pressed="false">Cauchy(0, 1)</button>
        <button type="button" class="pill cf1-play" id="btn-cf1-play" aria-pressed="false">Play</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-cf-phasor" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel characteristic function visualization showing weighted phasor arrows around the complex unit circle and their crimson vector average phi_X(t) on the left, paired with the real part, imaginary part, and osculating curvature parabola at t equals 0 on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-cf1-phi"></span>Centroid $\varphi_X(t)$</span>
        <span class="legend-item" data-hl="cf-re-part"><span class="swatch" id="sw-cf1-re"></span>$\mathrm{Re}\,\varphi_X(t)$</span>
        <span class="legend-item" data-hl="cf-im-part"><span class="swatch" id="sw-cf1-im"></span>$\mathrm{Im}\,\varphi_X(t)$</span>
        <span class="legend-item"><span class="swatch" id="sw-cf1-curv" style="height:2px;border-top:2px dashed;background:none;"></span>Parabola $1 - \tfrac{1}{2}\mathbb{E}[X^2]t^2$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="cf1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Winding frequency $t$ (radians per unit $x$)</span>
          <span class="control-val" id="val-cf1-t">1.20</span>
        </div>
        <input id="sl-cf1-t" type="range" min="-6.00" max="6.00" step="0.05" value="1.20" />
      </div>
    </div>
    <div class="eq-bridge" id="cf1-eq"></div>
  </div>

  $$\varphi_X(t) = \mathbb{E}\!\left[e^{itX}\right] = \hl{cf-re-part}{teal}{\mathbb{E}[\cos(tX)]} + \hl{cf-im-part}{amber}{i\,\mathbb{E}[\sin(tX)]}, \qquad \varphi_X(0) = 1, \qquad |\varphi_X(t)| \le 1$$

  <div class="aha-box">
    <span class="aha-label">Symmetry Kills the Imaginary Part; Curvature Reads Variance</span>
    Whenever a distribution is symmetric around zero, every arrow at $+x$ pairs with a mirror
    arrow at $-x$ whose vertical sine components cancel identically, pinning $\varphi_X(t)$
    strictly along the horizontal real axis (try <strong>Standard Normal</strong>,
    <strong>Uniform $[-1, 1]$</strong>, and <strong>Cauchy(0, 1)</strong>). By contrast,
    <strong>Bernoulli(0.3)</strong> sits at $\{0, 1\}$, so $\varphi_X(t) = 0.7 + 0.3e^{it}$
    traces a perfect circle of radius 0.3 centered at $(0.7, 0)$! At $t = 0$, the local
    bend of the curve reads off the moments directly: $\varphi_X'(0) = i\,\mathbb{E}[X]$
    gives the initial vertical speed, and $\varphi_X''(0) = -\mathbb{E}[X^2]$.
    <strong>Zero Lies caveat:</strong> for an <em>uncentered</em> variable like the Fair Die
    ($\mathbb{E}[X] = 3.5$, $\mathbb{E}[X^2] = 15.17$, $\mathrm{Var}(X) = 2.92$), the
    curvature of $\mathrm{Re}\,\varphi_X$ at $t = 0$ is $-\mathbb{E}[X^2]$, whereas the
    curvature of the <em>modulus</em> $|\varphi_X(t)|$ (or a centered variable) is
    $-\mathrm{Var}(X)$. And for <strong>Cauchy(0, 1)</strong>, $\varphi_X(t) = e^{-|t|}$
    has a razor-sharp corner at $t = 0$&mdash;no parabola fits because $\mathrm{Var}(X) = \infty$!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Winding phasors &amp; characteristic values at $t = 1.2$ (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cf-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cf-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cf-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>t &lt;- 1.2
phi_die  &lt;- mean(exp(1i * t * (1:6)))
phi_bern &lt;- 0.7 + 0.3 * exp(1i * t)
phi_norm &lt;- exp(-0.5 * t^2)
phi_unif &lt;- sin(t) / t
cat(sprintf("die=(%.4f%+.4fi) bern=(%.4f%+.4fi) norm=%.4f unif=%.4f\n",
  Re(phi_die), Im(phi_die), Re(phi_bern), Im(phi_bern), phi_norm, phi_unif))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cf-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
t = 1.2
phi_die  = np.mean(np.exp(1j * t * np.arange(1, 7)))
phi_bern = 0.7 + 0.3 * np.exp(1j * t)
phi_norm = np.exp(-0.5 * t**2)
phi_unif = np.sin(t) / t
print(f"die=({phi_die.real:.4f}{phi_die.imag:+.4f}i) bern=({phi_bern.real:.4f}{phi_bern.imag:+.4f}i) "
      f"norm={phi_norm:.4f} unif={phi_unif:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Convolution Turns Into Multiplication: A Visual CLT Proof</h2>
  <p>
    Here is why probability theorists fall in love with spinning compasses. If $X$ and $Y$
    are independent, the exponential law splits their sum into a product of expectations:
    $\varphi_{X+Y}(t) = \mathbb{E}[e^{it(X+Y)}] = \mathbb{E}[e^{itX}]\,\mathbb{E}[e^{itY}] = \varphi_X(t)\,\varphi_Y(t)$.
    Every messy stamp-and-stack convolution from
    <a href="#/topic/convolution-and-clt">What Really Is a Convolution?</a> becomes a
    one-line pointwise multiplication in frequency space!
  </p>
  <p>
    Now standardize $n$ i.i.d. copies (each shifted and scaled to mean $0$, variance $1$)
    into $Z_n = \frac{1}{\sqrt{n}}\sum_{k=1}^n X_k$. The physical density on the left
    repeatedly convolves itself and smooths out; meanwhile, on the right, we simply raise
    the zoomed-in factor $\varphi_X(t/\sqrt{n})$ to the $n$-th power. Drag $n$ from
    <strong>1 to 16</strong> (or press <strong>Animate 1&rarr;16</strong>) and watch the
    frequency curve snap onto the Gaussian bell $e^{-t^2/2}$!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Convolution &harr; Multiplication &mdash; Visual CLT Proof</span>
      <div class="viz-presets" role="group" aria-label="Base distribution and animation">
        <button type="button" class="pill cf2-preset" data-dist="uniform" aria-pressed="false">Uniform</button>
        <button type="button" class="pill cf2-preset" data-dist="bernoulli" aria-pressed="false">Bernoulli(0.3)</button>
        <button type="button" class="pill cf2-preset" data-dist="exponential" aria-pressed="true">Exponential(1)</button>
        <button type="button" class="pill cf2-play" id="btn-cf2-play" aria-pressed="false">Animate 1&rarr;16</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-cf-conv" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel Central Limit Theorem proof showing the standardized sum density convolving toward a dashed Normal(0,1) bell on the left, paired with its characteristic function [phi(t/sqrt(n))]^n collapsing onto the Gaussian exp(-t^2/2) curve on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-cf2-re"></span>$\mathrm{Re}\,\varphi_{Z_n}(t)$ / density</span>
        <span class="legend-item"><span class="swatch" id="sw-cf2-im" style="height:2px;border-top:2px dashed;background:none;"></span>$\mathrm{Im}\,\varphi_{Z_n}(t)$ (skew)</span>
        <span class="legend-item" data-hl="gaussian-attractor"><span class="swatch" id="sw-cf2-gauss" style="height:2px;border-top:2px dashed;background:none;"></span>Target $\mathcal{N}(0,1)$ / $e^{-t^2/2}$</span>
        <span class="legend-item" data-hl="zoomed-factor"><span class="swatch" id="sw-cf2-single"></span>Single factor $\mathrm{Re}\,\varphi_X(t/\sqrt{n})$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="cf2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Number of summed copies $n$</span>
          <span class="control-val" id="val-cf2-n">n = 3</span>
        </div>
        <input id="sl-cf2-n" type="range" min="1" max="16" step="1" value="3" />
      </div>
    </div>
    <div class="eq-bridge" id="cf2-eq"></div>
  </div>

  $$\begin{aligned}
  \varphi_{Z_n}(t) &= \left[\hl{zoomed-factor}{blue}{\varphi_X\!\left(\frac{t}{\sqrt{n}}\right)}\right]^n
  = \left(1 - \frac{t^2}{2n} + o\!\left(\frac{1}{n}\right)\right)^{\!n} \\
  &\xrightarrow{\;n \to \infty\;} \hl{gaussian-attractor}{crimson}{e^{-t^2/2}} = \varphi_{\mathcal{N}(0,1)}(t)
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">Zooming In Near $t = 0$ Erases Everything Except Variance</span>
    Look closely at the faint curve $\mathrm{Re}\,\varphi_X(t/\sqrt{n})$ on the right: dividing
    by $\sqrt{n}$ stretches the origin so widely that every smooth distribution looks like
    the tiny parabola $1 - t^2/(2n)$! Raising it to the $n$-th power bends that parabola
    directly onto $e^{-t^2/2}$&mdash;which is the exact same $\sqrt{n}\times$ microscope you
    saw in <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>,
    viewed through Fourier glasses. Watch the sup-norm gap
    $\sup_{|t|\le 4}|\varphi_{Z_n}(t) - e^{-t^2/2}|$: for <strong>Uniform</strong> it drops
    from 0.2605 ($n=1$) to 0.0069 ($n=16$); for skewed <strong>Exponential(1)</strong> it
    falls from 0.3791 ($n=1$) to 0.0968 ($n=16$) as the amber imaginary part (skewness!)
    flattens out. Switch to <strong>Bernoulli(0.3)</strong> at $n=1$ to see its discrete
    lattice spike at $t = 2\pi\sigma \approx 2.88$ slide off toward infinity at speed
    $\sqrt{n}$! <strong>Zero Lies caveat:</strong> that Taylor expansion requires
    $\mathrm{Var}(X) < \infty$. For Cauchy, $\varphi(t) = e^{-|t|}$ lacks a quadratic
    term, so $[e^{-|t|/\sqrt{n}}]^n = e^{-\sqrt{n}|t|} \to 0$&mdash;no Gaussian ever forms!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Sup-norm CLT collapse in frequency space (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cf-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cf-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cf-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>ts &lt;- seq(-4, 4, length.out = 801); g &lt;- exp(-0.5 * ts^2)
phi_u &lt;- function(u) ifelse(abs(u) &lt; 1e-10, 1, sin(sqrt(3) * u) / (sqrt(3) * u))
phi_e &lt;- function(u) exp(-1i * u) / (1 - 1i * u)
phi_b &lt;- function(u) { s &lt;- sqrt(0.21); 0.7 * exp(-1i * 0.3 * u / s) + 0.3 * exp(1i * 0.7 * u / s) }
for (n in c(1, 3, 4, 8, 16)) {
  cat(sprintf("n=%2d  Unif=%.4f  Bern=%.4f  Exp=%.4f\n", n,
    max(abs(phi_u(ts / sqrt(n))^n - g)),
    max(abs(phi_b(ts / sqrt(n))^n - g)), max(abs(phi_e(ts / sqrt(n))^n - g))))
}</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cf-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
ts = np.linspace(-4, 4, 801); g = np.exp(-0.5 * ts**2); s = np.sqrt(0.21)
phi_u = lambda u: np.sinc(np.sqrt(3) * u / np.pi)
phi_e = lambda u: np.exp(-1j * u) / (1 - 1j * u)
phi_b = lambda u: 0.7 * np.exp(-1j * 0.3 * u / s) + 0.3 * np.exp(1j * 0.7 * u / s)
for n in (1, 3, 4, 8, 16):
    u = ts / np.sqrt(n)
    print(f"n={n:2d}  Unif={np.max(np.abs(phi_u(u)**n - g)):.4f}  "
          f"Bern={np.max(np.abs(phi_b(u)**n - g)):.4f}  Exp={np.max(np.abs(phi_e(u)**n - g)):.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Where MGFs Explode While $|\varphi_X(t)|$ Always Survives</h2>
  <p>
    Textbooks often introduce the <strong>moment generating function</strong> (MGF),
    $M_X(t) = \mathbb{E}[e^{tX}]$, before characteristic functions because it avoids
    imaginary numbers. That real exponential $e^{tX}$ is extraordinarily useful when it
    exists&mdash;foreshadowing <a href="#/topic/exponential-families">Exponential Families</a>,
    its logarithm $\log M_X(t)$ is literally the cumulant-generating log-partition function
    $A(\eta)$ whose derivatives produce the mean, variance, and Fisher information!
  </p>
  <p>
    Yet $e^{tX}$ lacks a leash: for positive $t$, it amplifies heavy right tails faster
    than many densities decay. Compare the real-axis MGF (left) against the unit-circle
    magnitude $|\varphi_X(t)|$ (right) across four distributions. Watch the crimson
    <strong>DIVERGES ($\infty$)</strong> wall slam down for <strong>Exponential(1)</strong>
    at $t = 1$, swallow the entire positive half-line for <strong>Log-Normal</strong>, and
    wipe out every point except $t = 0$ for <strong>Cauchy(0, 1)</strong>&mdash;while
    $|\varphi_X(t)|$ stays calmly beneath 1 everywhere!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Real-Axis MGF $M_X(t)$ vs. Unit-Circle $|\varphi_X(t)|$</span>
      <div class="viz-presets" role="group" aria-label="Distribution comparison presets">
        <button type="button" class="pill cf3-preset" data-dist="normal" aria-pressed="false">Normal(0, 1)</button>
        <button type="button" class="pill cf3-preset" data-dist="exponential" aria-pressed="true">Exponential(1)</button>
        <button type="button" class="pill cf3-preset" data-dist="lognormal" aria-pressed="false">Log-Normal</button>
        <button type="button" class="pill cf3-preset" data-dist="cauchy" aria-pressed="false">Cauchy(0, 1)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-cf-mgf" class="viz-canvas" style="height: 350px;"
        aria-label="Side-by-side comparison of the real-axis Moment Generating Function M_X(t) showing poles and divergence walls on the left versus the bounded characteristic function magnitude |phi_X(t)| <= 1 on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="mgf-real-exp"><span class="swatch" id="sw-cf3-mgf"></span>Real MGF $M_X(t) = \mathbb{E}[e^{tX}]$</span>
        <span class="legend-item" data-hl="unit-circle-leash"><span class="swatch" id="sw-cf3-cf"></span>Unit-circle $|\varphi_X(t)| \le 1$</span>
        <span class="legend-item" data-hl="mgf-divergence"><span class="swatch" id="sw-cf3-div"></span>MGF diverges ($M_X(t) = +\infty$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="cf3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Probe parameter $t$ (compare both panels!)</span>
          <span class="control-val" id="val-cf3-t">0.70</span>
        </div>
        <input id="sl-cf3-t" type="range" min="-2.00" max="2.50" step="0.05" value="0.70" />
      </div>
    </div>
    <div class="eq-bridge" id="cf3-eq"></div>
  </div>

  $$M_X(t) = \hl{mgf-real-exp}{amber}{\mathbb{E}\!\left[e^{tX}\right]} \quad (\text{may be } \hl{mgf-divergence}{crimson}{+\infty}), \qquad \varphi_X(t) = \mathbb{E}\!\left[e^{itX}\right] \implies \hl{unit-circle-leash}{teal}{|\varphi_X(t)| \le \mathbb{E}\!\left[|e^{itX}|\right] = 1}$$

  <div class="aha-box">
    <span class="aha-label">Zero Lies: Finite Moments Do NOT Guarantee an MGF</span>
    Three failure modes show why modern probability trusts $\varphi_X(t)$ as its universal
    fingerprint:
    (1) <strong>Exponential($\lambda = 1$):</strong> $M_X(t) = (1 - t)^{-1}$ hits a vertical
    pole at $t = 1$ (in general $t = \lambda$) and is $\infty$ beyond it, while
    $|\varphi_X(t)| = (1 + t^2)^{-1/2}$ glides smoothly everywhere.
    (2) <strong>Log-Normal</strong> ($X = e^Z$, $Z \sim \mathcal{N}(0, 1)$):
    <em>every single moment is finite</em> ($\mathbb{E}[X^k] = e^{k^2/2}$&mdash;1.65, 7.39,
    90.02, and $2.68 \times 10^5$ for $k = 1, 2, 3, 5$), yet $M_X(t) = +\infty$ for
    <strong>every $t > 0$</strong>! Worse, a naive simulation at $t = 0.1$ looks harmless
    until the far tail arrives (truncating $Z \le 4$ gives 1.23; $Z \le 6$ explodes to
    $6.28 \times 10^7$; $Z \le 8$ hits $6.66 \times 10^{112}$!). Meanwhile,
    $|\varphi_X(t)|$ is finite everywhere (e.g., 0.7161 at $t = 0.70$, 0.1926 at $t = 4.00$).
    (3) <strong>Cauchy(0, 1):</strong> $M_X(t)$ exists <em>only</em> at $t = 0$, yet
    $\varphi_X(t) = e^{-|t|}$ exists everywhere&mdash;launching the entire family
    $\exp(-|t|^\alpha)$ of $\alpha$-stable attractors in
    <a href="#/topic/periodic-table-limit-laws">The Periodic Table of Limit Laws</a>!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Log-Normal tail explosion vs. bounded $|\varphi_X(t)|$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cf-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cf-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cf-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>dz &lt;- 0.005; zs &lt;- seq(-5.5, 5.5, by = dz); w &lt;- dnorm(zs) * dz; xs &lt;- exp(zs)
ln_cf &lt;- function(t) Mod(sum(w * exp(1i * t * xs)))
mgf_trunc &lt;- function(Z) { z &lt;- seq(-5, Z, by = 0.002); sum(dnorm(z) * 0.002 * exp(0.1 * exp(z))) }
cat(sprintf("MGF(t=0.1) trunc Z=4: %.3f  Z=6: %.2e  Z=8: %.2e\n",
  mgf_trunc(4), mgf_trunc(6), mgf_trunc(8)))
cat(sprintf("LN |phi(0.7)|=%.4f  |phi(4.0)|=%.4f  Exp M(0.7)=%.3f  Exp |phi(0.7)|=%.3f\n",
  ln_cf(0.7), ln_cf(4.0), 1/(1-0.7), 1/sqrt(1+0.7^2)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cf-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
dz = 0.005; zs = np.arange(-5.5, 5.5 + dz, dz)
w = np.exp(-0.5 * zs**2) / np.sqrt(2 * np.pi) * dz; xs = np.exp(zs)
ln_cf = lambda t: float(np.abs(np.sum(w * np.exp(1j * t * xs))))
def mgf_t(Z): z = np.arange(-5, Z + 0.002, 0.002); return np.sum(np.exp(-0.5*z**2)/np.sqrt(2*np.pi)*0.002*np.exp(0.1*np.exp(z)))
print(f"MGF(t=0.1) trunc Z=4: {mgf_t(4):.3f}  Z=6: {mgf_t(6):.2e}  Z=8: {mgf_t(8):.2e}")
print(f"LN |phi(0.7)|={ln_cf(0.7):.4f}  |phi(4.0)|={ln_cf(4.0):.4f}  "
      f"Exp M(0.7)={1/(1-0.7):.3f}  Exp |phi(0.7)|={1/np.sqrt(1+0.7**2):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="cf-q1" data-answer="b">
    <p class="quiz-q">
      1. Which statement accurately describes the characteristic function
      $\varphi_X(t) = \mathbb{E}[e^{itX}]$ for <strong>Uniform $[-1, 1]$</strong> compared
      with the uncentered <strong>Fair Die</strong> $\{1, 2, 3, 4, 5, 6\}$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Both have $\varphi_X(t) \ge 0$ and $\mathrm{Im}\,\varphi_X(t) = 0$ for every real frequency $t$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Uniform $[-1, 1]$ is symmetric about 0 so $\mathrm{Im}\,\varphi_X(t) = 0$ everywhere, and $\varphi_X(t) = \sin(t)/t$ crosses zero at $t = \pi$ and turns negative; the Fair Die sits at mean 3.5 so $\mathrm{Im}\,\varphi_X(t) \ne 0$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The Fair Die has $\mathrm{Im}\,\varphi_X(t) = 0$ because all six faces are equally likely, while Uniform $[-1, 1]$ has a nonzero imaginary part.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="cf-q2" data-answer="a">
    <p class="quiz-q">
      2. For standardized sums $Z_n = \frac{1}{\sqrt{n}}\sum_{k=1}^n X_k$ of i.i.d. variables
      with mean 0 and variance 1, why does $\varphi_{Z_n}(t) \to e^{-t^2/2}$&mdash;and why does
      the <strong>Cauchy(0, 1)</strong> distribution break this proof?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Finite variance guarantees $\varphi_X(t/\sqrt{n}) = 1 - t^2/(2n) + o(1/n)$, whose $n$-th power converges to $e^{-t^2/2}$; Cauchy has $\varphi(t) = e^{-|t|}$ with a cusp at $t = 0$ (no quadratic term), so $[\varphi(t/\sqrt{n})]^n = e^{-\sqrt{n}|t|} \to 0$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Cauchy breaks the proof because its characteristic function fails to exist for $t \ne 0$, whereas finite-variance distributions have bounded characteristic functions.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because for independent random variables $\varphi_{X+Y}(t) = \varphi_X(t) + \varphi_Y(t)$, which only converges when the density is symmetric.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="cf-q3" data-answer="c">
    <p class="quiz-q">
      3. Consider a standard <strong>Log-Normal</strong> random variable $X = e^Z$ where
      $Z \sim \mathcal{N}(0, 1)$. Which statement about its moments, MGF, and characteristic
      function is true?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because every moment $\mathbb{E}[X^k] = e^{k^2/2}$ is finite, its MGF $M_X(t)$ must be finite in some open interval $(-r, r)$ around $t = 0$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Both $M_X(t)$ and $|\varphi_X(t)|$ diverge to $+\infty$ for every $t > 0$ due to the doubly exponential integrand.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        All moments are finite, yet $M_X(t) = +\infty$ for every $t > 0$ (finite only for $t \le 0$); meanwhile $|\varphi_X(t)| \le 1$ exists and is continuous for every $t \in \mathbb{R}$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
