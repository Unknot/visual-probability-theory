<section class="prose">
  <h2><span class="sec-num">01</span>Donsker Zoom-Out: Why $\Delta x = \sqrt{\Delta t}$ Is the Only Doorway</h2>
  <p>
    In <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>,
    you watched a single sum of coin flips settle onto a bell curve under the $\sqrt{n}$
    microscope. Now run that movie <em>across time</em>. Imagine a speck of pollen
    bombarded by water molecules on the interval $t \in [0, 1]$: every $\Delta t = 1/N$
    seconds, it kicks left or right by $\Delta x$.
  </p>
  <p>
    Drag <strong>Steps $N$</strong> from 10 up to 1000 (or press <strong>Play</strong>)
    and watch the coarse staircase dissolve into a quivering, continuous fractal. Then
    switch the scaling rule to <strong>$\Delta x = \Delta t$</strong> (too small&mdash;the
    walk flattens to zero by the Law of Large Numbers!) or
    <strong>$\Delta x = \Delta t^{0.3}$</strong> (too large&mdash;the trajectories burst
    off the screen!). Only the exact diffusive scaling $\Delta x = \sqrt{\Delta t}$ keeps
    the $\pm\sqrt{t}$ variance funnel balanced and locks the $t = 1$ cross-section onto
    $\mathcal{N}(0, 1)$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Donsker Zoom-Out &mdash; Diffusing Pollen &amp; Scaling Exponents</span>
      <div class="viz-presets" role="group" aria-label="Step counts, scaling laws, and animation controls">
        <button type="button" class="pill bm1-n" data-n="10" aria-pressed="true">N = 10</button>
        <button type="button" class="pill bm1-n" data-n="40" aria-pressed="false">N = 40</button>
        <button type="button" class="pill bm1-n" data-n="200" aria-pressed="false">N = 200</button>
        <button type="button" class="pill bm1-n" data-n="1000" aria-pressed="false">N = 1000</button>
        <button type="button" class="pill bm1-scale" data-alpha="0.5" aria-pressed="true">&Delta;x = &radic;&Delta;t</button>
        <button type="button" class="pill bm1-scale" data-alpha="1.0" aria-pressed="false">&Delta;x = &Delta;t</button>
        <button type="button" class="pill bm1-scale" data-alpha="0.3" aria-pressed="false">&Delta;x = &Delta;t&#x2070;&#x00B7;&#x00B3;</button>
        <button type="button" class="pill bm1-play" id="btn-bm1-play" aria-pressed="false">Play</button>
        <button type="button" class="pill bm1-reseed" id="btn-bm1-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bm-donsker" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel Donsker invariance principle visualization showing synchronized random walk pollen trajectories over time t from 0 to 1 with dashed plus-or-minus square-root-of-t and two-square-root-of-t envelopes on the left, paired with the empirical endpoint histogram at t equals 1 against the standard normal density curve on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-bm1-hero"></span>Hero pollen path</span>
        <span class="legend-item"><span class="swatch" id="sw-bm1-paths"></span>Ensemble walks</span>
        <span class="legend-item" data-hl="diffusive-scale"><span class="swatch" id="sw-bm1-env1" style="height:2px;border-top:2px dashed;background:none;"></span>$\pm\sqrt{t}$ envelope</span>
        <span class="legend-item"><span class="swatch" id="sw-bm1-env2" style="height:2px;border-top:2px dashed;background:none;"></span>$\pm 2\sqrt{t}$ envelope</span>
        <span class="legend-item" data-hl="gaussian-increment"><span class="swatch" id="sw-bm1-gauss"></span>$\mathcal{N}(0, 1)$ cross-section</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bm1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="diffusive-scale">
        <div class="control-label">
          <span>Step resolution $N$ (shrinks $\Delta t = 1/N$)</span>
          <span class="control-val" id="val-bm1-n">N = 10</span>
        </div>
        <input id="sl-bm1-n" type="range" min="0" max="3" step="1" value="0" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Visible pollen trajectories</span>
          <span class="control-val" id="val-bm1-paths">24 paths</span>
        </div>
        <input id="sl-bm1-paths" type="range" min="8" max="60" step="4" value="24" />
      </div>
    </div>
    <div class="eq-bridge" id="bm1-eq"></div>
  </div>

  $$W^{(N)}_t = \hl{diffusive-scale}{amber}{\frac{1}{\sqrt{N}}}\sum_{k=1}^{\lfloor Nt \rfloor} \xi_k \;\xrightarrow{d}\; W_t, \qquad W_{t+\Delta t} - W_t \sim \hl{gaussian-increment}{purple}{\mathcal{N}(0, \Delta t)}$$

  <div class="aha-box">
    <span class="aha-label">Variance Adds Linearly, So Space Must Shrink as $\sqrt{\Delta t}$</span>
    Independent coin flips $\xi_k \in \{-1, +1\}$ have variance $1$, so after $N$ steps the
    raw sum has variance $N$ and standard deviation $\sqrt{N}$. Dividing by $N$ (the
    $\Delta x = \Delta t$ button) kills the fluctuations completely&mdash;in our simulation
    below, $\mathrm{SD}(W_1)$ plunges from $0.316$ ($N=10$) to $0.159$ ($N=40$), $0.071$
    ($N=200$), and $0.031$ ($N=1000$). Dividing by $\sqrt{N}$ keeps variance pinned at $t$
    at every resolution: $\mathrm{SD}(W_1)$ hovers right at $1.0$
    ($0.999, 1.003, 1.000, 0.975$), and $\mathbb{P}(|W_1| \le 1)$ hovers near the Gaussian
    $0.683$ ($0.661, 0.724, 0.706, 0.678$). By Donsker&rsquo;s invariance principle, this universal limit connects
    the static bell curve of <a href="#/topic/periodic-table-limit-laws">The Periodic Table of Limit Laws</a>
    to continuous-time processes&mdash;making Brownian motion the continuous-time cousin of
    <a href="#/topic/markov-chains-and-mixing">Markov Chains &amp; Mixing</a>.
    <strong>Zero Lies caveat:</strong> this convergence needs finite step variance; replace
    coin flips with heavy-tailed Cauchy jumps and no $\Delta x = \sqrt{\Delta t}$ scaling
    saves you&mdash;you get discontinuous L&eacute;vy flights with sudden teleportation gaps!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Donsker scaling: $\Delta x = 1/\sqrt{N}$ vs. $1/N$ across $N$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bm-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bm-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bm-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); M &lt;- 2000
for (N in c(10, 40, 200, 1000)) {
  x &lt;- replicate(M, sum(sample(c(-1, 1), N, TRUE)))
  cat(sprintf("N=%4d  SD(1/sqrtN)=%.3f  SD(1/N)=%.3f  P(|W1|&lt;=1)=%.3f\n",
              N, sd(x / sqrt(N)), sd(x / N), mean(abs(x / sqrt(N)) &lt;= 1)))
}</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bm-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); M = 2000
for N in (10, 40, 200, 1000):
    x = rng.choice([-1, 1], size=(M, N)).sum(axis=1)
    w, bad = x / np.sqrt(N), x / N
    print(f"N={N:4d}  SD(1/sqrtN)={np.std(w, ddof=1):.3f}  SD(1/N)={np.std(bad, ddof=1):.3f}  P(|W1|&lt;=1)={np.mean(np.abs(w)&lt;=1):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Quadratic Variation $[W]_t = t$ &amp; Nowhere-Differentiability</h2>
  <p>
    Smooth curves obey a quiet bargain: zoom in $16\times$ on a parabola and it looks like a
    straight ruler with one well-defined slope and a finite arc length. Brownian motion
    breaks that bargain violently. Because a typical step moves by
    $|\Delta W_i| \sim \sqrt{\Delta t}$, zooming in $16\times$ in time and $4\times$ in
    space produces a path that looks <em>just as jagged</em> as before.
  </p>
  <p>
    Drag <strong>Zoom</strong> to dive straight into $t_0 = 0.5$ with diffusive auto-scaling
    ($\sqrt{z}$ vertically), and slide <strong>Partition $N$</strong> from 16 up to 4096
    along one fixed Brownian sample path. Watch the amber <strong>Total Variation</strong>
    (the polygonal path length $\sum |\Delta W_i|$) rocket upward like $\sqrt{N}$, while
    the teal <strong>Quadratic Variation</strong> ($\sum (\Delta W_i)^2$) ignores every
    wiggle and locks tightly onto the flat target $t = 1$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Fractal Roughness &mdash; Total Variation vs. Quadratic Variation</span>
      <div class="viz-presets" role="group" aria-label="Partition resolution and zoom level presets">
        <button type="button" class="pill bm2-n" data-idx="0" aria-pressed="false">N=16</button>
        <button type="button" class="pill bm2-n" data-idx="1" aria-pressed="false">N=64</button>
        <button type="button" class="pill bm2-n" data-idx="2" aria-pressed="true">N=256</button>
        <button type="button" class="pill bm2-n" data-idx="3" aria-pressed="false">N=1024</button>
        <button type="button" class="pill bm2-n" data-idx="4" aria-pressed="false">N=4096</button>
        <button type="button" class="pill bm2-zoom" data-zoom="1" aria-pressed="true">1&times;</button>
        <button type="button" class="pill bm2-zoom" data-zoom="4" aria-pressed="false">4&times;</button>
        <button type="button" class="pill bm2-zoom" data-zoom="16" aria-pressed="false">16&times;</button>
        <button type="button" class="pill bm2-zoom" data-zoom="64" aria-pressed="false">64&times;</button>
        <button type="button" class="pill bm2-reseed" id="btn-bm2-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bm-qv" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel roughness visualization showing a zoomable Brownian path segment at partition resolution N with secant slope indicator on the left, paired with exploding Total Variation versus converging Quadratic Variation locked onto 1 on a log-scale plot on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-bm2-secant"></span>Sampled secants ($N$ steps)</span>
        <span class="legend-item"><span class="swatch" id="sw-bm2-fine"></span>Fine path ($M=4096$)</span>
        <span class="legend-item" data-hl="total-variation"><span class="swatch" id="sw-bm2-tv"></span>Total variation $\sum |\Delta W_i|$</span>
        <span class="legend-item" data-hl="quadratic-variation"><span class="swatch" id="sw-bm2-qv"></span>Quadratic variation $\sum (\Delta W_i)^2$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bm2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Partition refinement $N$ (on $[0, 1]$)</span>
          <span class="control-val" id="val-bm2-n">N = 256</span>
        </div>
        <input id="sl-bm2-n" type="range" min="0" max="4" step="1" value="2" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Diffusive zoom at $t_0 = 0.5$ ($\sqrt{z}$ vertical)</span>
          <span class="control-val" id="val-bm2-zoom">1&times;</span>
        </div>
        <input id="sl-bm2-zoom" type="range" min="0" max="3" step="1" value="0" />
      </div>
    </div>
    <div class="eq-bridge" id="bm2-eq"></div>
  </div>

  $$V_1^{(N)} = \hl{total-variation}{amber}{\sum_{i=1}^{N} |\Delta W_i|} \approx \sqrt{\frac{2N}{\pi}} \;\longrightarrow\; \infty, \qquad [W]_t^{(N)} = \hl{quadratic-variation}{teal}{\sum_{i=1}^{N} (\Delta W_i)^2} \;\xrightarrow{\;\mathbb{P}\;}\; t$$

  <div class="aha-box">
    <span class="aha-label">Continuous Everywhere, Differentiable Nowhere &mdash; Hello, It&ocirc; Calculus</span>
    Since each increment has size $|\Delta W_i| \approx \sqrt{2/\pi}\cdot N^{-1/2}$, the
    path <em>is</em> continuous ($|\Delta W_i| \to 0$), yet the secant slope explodes as
    $|\Delta W_i|/\Delta t \sim \sqrt{N} \to \infty$! Adding $N$ of those steps makes the
    total path length grow without bound: in our exact code twin below, $V_1^{(N)}$ climbs
    from $2.96$ ($N=16$) to $5.91$ ($N=64$), $13.08$ ($N=256$), $26.27$ ($N=1024$), and
    $51.09$ ($N=4096$)&mdash;right on the theoretical curve $\sqrt{2N/\pi} = 51.06$!
    Meanwhile, squaring each step cancels the $\sqrt{N}$ factor completely, because
    $\mathbb{E}[(\Delta W_i)^2] = \Delta t$: the quadratic variation snaps to
    $0.822, 0.833, 1.037, 1.057, 1.008$, locking onto $t = 1$. That single non-vanishing sum is the
    heartbeat of <strong>It&ocirc; calculus</strong>: $(dW_t)^2 = dt$ forces every Taylor
    expansion $df(W_t)$ to keep its second-order curvature term
    $\tfrac{1}{2}f''(W_t)\,dt$! <strong>Zero Lies caveat:</strong> real pollen grains
    have mass and momentum, so physical trajectories smooth out at tiny timescales below
    the fluid&rsquo;s mean free time; mathematical Brownian motion is the idealized
    zero-inertia limit, and its quadratic variation depends on refining nested partitions
    rather than computing a classical Riemann integral.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Total variation explodes while quadratic variation locks onto 1 (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bm-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bm-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bm-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); w &lt;- c(0, cumsum(rnorm(4096, 0, 1 / sqrt(4096))))
for (N in c(16, 64, 256, 1024, 4096)) {
  dw &lt;- diff(w[seq(1, 4097, by = 4096 / N)])
  cat(sprintf("N=%4d  TV=%5.2f  sqrt(2N/pi)=%5.2f  QV=%.3f\n",
              N, sum(abs(dw)), sqrt(2 * N / pi), sum(dw^2)))
}</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bm-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42)
w = np.r_[0.0, np.cumsum(rng.normal(0, 1 / np.sqrt(4096), 4096))]
for N in (16, 64, 256, 1024, 4096):
    dw = np.diff(w[::4096 // N])
    print(f"N={N:4d}  TV={np.sum(np.abs(dw)):5.2f}  sqrt(2N/pi)={np.sqrt(2*N/np.pi):5.2f}  QV={np.sum(dw**2):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>The Reflection Principle &amp; the Counterintuitive Arcsine Law</h2>
  <p>
    How likely is a diffusing pollen grain starting at $0$ to touch a ceiling $b > 0$
    before time $t$? You might fear an ugly path integral&mdash;until you notice a
    single mirror trick. Every path that hits barrier $b$ at first hitting time $\tau_b$
    and finishes <em>below</em> $b$ has an equally likely twin obtained by flipping the
    rest of the path upside down across the horizontal line $y = b$, sending it
    <em>above</em> $b$!
  </p>
  <p>
    Drag <strong>Barrier $b$</strong> and <strong>Horizon $t$</strong> on the left to
    see that exact 2-for-1 mirror bijection turn a global maximum probability into twice a
    single Gaussian tail. Then look at the right panel for the famous shock: the fraction
    of time $L$ a Brownian walk spends above zero does <em>not</em> peak at 50/50! It forms
    a dramatic U-shaped <strong>Arcsine Law</strong>&mdash;most walks camp on one side
    almost the entire time:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Reflection Principle &amp; the U-Shaped Arcsine Law</span>
      <div class="viz-presets" role="group" aria-label="Barrier presets, mirror toggle, and reseed">
        <button type="button" class="pill bm3-b" data-b="0.4" aria-pressed="false">b = 0.4</button>
        <button type="button" class="pill bm3-b" data-b="0.8" aria-pressed="true">b = 0.8</button>
        <button type="button" class="pill bm3-b" data-b="1.4" aria-pressed="false">b = 1.4</button>
        <button type="button" class="pill bm3-mirror" id="btn-bm3-mirror" aria-pressed="true">Show Mirror</button>
        <button type="button" class="pill bm3-reseed" id="btn-bm3-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bm-reflect" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel symmetry visualization showing a Brownian path hitting horizontal barrier b and its dashed mirror reflection across b on the left, paired with the U-shaped Arcsine distribution histogram of the fraction of time spent positive on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-bm3-hero"></span>Original hitting path</span>
        <span class="legend-item" data-hl="mirror-doubling"><span class="swatch" id="sw-bm3-mirror" style="height:2px;border-top:2px dashed;background:none;"></span>Reflected twin ($2b - W_s$)</span>
        <span class="legend-item" data-hl="barrier-zscore"><span class="swatch" id="sw-bm3-hit"></span>Tail region $W_t \ge b$</span>
        <span class="legend-item" data-hl="arcsine-density"><span class="swatch" id="sw-bm3-arc"></span>Arcsine density $f_L(u)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bm3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="barrier-zscore">
        <div class="control-label">
          <span>Barrier height $b$</span>
          <span class="control-val" id="val-bm3-b">b = 0.8</span>
        </div>
        <input id="sl-bm3-b" type="range" min="0.2" max="2.0" step="0.1" value="0.8" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Time horizon $t$ (watch Arcsine stay invariant!)</span>
          <span class="control-val" id="val-bm3-t">t = 1.00</span>
        </div>
        <input id="sl-bm3-t" type="range" min="0.25" max="1.00" step="0.05" value="1.00" />
      </div>
    </div>
    <div class="eq-bridge" id="bm3-eq"></div>
  </div>

  $$\mathbb{P}\!\left(\max_{0 \le s \le t} W_s \ge b\right) = \hl{mirror-doubling}{amber}{2\,\mathbb{P}(W_t \ge b)} = 2\!\left(1 - \Phi\!\left(\hl{barrier-zscore}{crimson}{\frac{b}{\sqrt{t}}}\right)\right), \qquad f_L(u) = \hl{arcsine-density}{purple}{\frac{1}{\pi\sqrt{u(1 - u)}}}$$

  <div class="aha-box">
    <span class="aha-label">Symmetry Kills Intuition &mdash; The Least Likely Split Is 50/50</span>
    At $b = 0.8$ and $t = 1$, a single pollen grain ends above $0.8$ only $21.2\%$ of the
    time, yet by mirror symmetry it <em>touches</em> $0.8$ along the way twice as often:
    exact $\mathbb{P}(\tau_b \le 1) = 0.424$ (simulated $0.413$ in 2,000 discrete walks
    below). That same reflection-symmetry machinery proves L&eacute;vy&rsquo;s
    <strong>Arcsine Law</strong>: the fraction of time $L$ spent above $0$ follows
    $\mathrm{Beta}(1/2, 1/2)$, whose density shoots to infinity at $u = 0$ and $u = 1$
    and dips to its <em>minimum</em> at $u = 0.5$! Exact theory says a massive
    <strong>$41.0\%$</strong> of walks spend either less than $10\%$ or more than $90\%$
    of the entire trip positive (simulated $0.432$), while only <strong>$12.8\%$</strong>
    land in the middle band $[0.4, 0.6]$ (simulated $0.116$). Drag the horizon slider $t$
    and notice that while hitting odds change sharply, the Arcsine U-shape stays frozen in
    place&mdash;it is completely scale-invariant! <strong>Zero Lies caveat:</strong>
    discrete step simulations ($N = 500$) slightly <em>undercount</em> barrier hits
    ($0.413$ vs. exact $0.424$) because a continuous path can poke above $b$ and duck back
    down between two grid timestamps. Likewise, the exact
    $\mathbb{P}(\tau_b \le t) = 2\mathbb{P}(W_t \ge b)$ formula assumes <em>zero drift</em> and constant volatility;
    add drift $\mu \ne 0$ and the mirror breaks unless you apply a Girsanov exponential
    reweighting.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Reflection hitting probability &amp; Arcsine U-shape check (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bm-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bm-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bm-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); M &lt;- 2000; N &lt;- 500; b &lt;- 0.8
W &lt;- replicate(M, c(0, cumsum(rnorm(N, 0, 1 / sqrt(N)))))
hit &lt;- apply(W, 2, function(p) max(p) &gt;= b); L &lt;- colMeans(W[-1, ] &gt; 0)
cat(sprintf("hit=%.3f (exact %.3f)  tail=%.3f (exact %.3f)  mid=%.3f (exact %.3f)\n",
            mean(hit), 2 * pnorm(-b), mean(L &lt; 0.1 | L &gt; 0.9),
            2 * pbeta(0.1, 0.5, 0.5), mean(L &gt;= 0.4 &amp; L &lt;= 0.6),
            pbeta(0.6, 0.5, 0.5) - pbeta(0.4, 0.5, 0.5)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bm-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
rng = np.random.default_rng(42); M, N, b = 2000, 500, 0.8
W = np.cumsum(rng.normal(0, 1 / np.sqrt(N), size=(M, N)), axis=1)
hit, L = np.max(W, axis=1) &gt;= b, np.mean(W &gt; 0, axis=1)
ex_hit = math.erfc(b / math.sqrt(2))
ex_tail = (4 / math.pi) * math.asin(math.sqrt(0.1))
ex_mid = (2 / math.pi) * (math.asin(math.sqrt(0.6)) - math.asin(math.sqrt(0.4)))
print(f"hit={hit.mean():.3f} (exact {ex_hit:.3f})  tail={np.mean((L&lt;0.1)|(L&gt;0.9)):.3f} (exact {ex_tail:.3f})  mid={np.mean((L&gt;=0.4)&amp;(L&lt;=0.6)):.3f} (exact {ex_mid:.3f})")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="bm-q1" data-answer="b">
    <p class="quiz-q">
      1. If you double the time step resolution $N$ of a symmetric $\pm 1$ coin-flip walk
      on $[0, 1]$ from $N$ to $4N$, how must you shrink the spatial step size $\Delta x$ so
      the endpoint variance stays fixed at $\mathrm{Var}(W_1) = 1$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Shrink $\Delta x$ by a factor of $4$ ($\Delta x = 1/N$).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Shrink $\Delta x$ by a factor of $2$ ($\Delta x = 1/\sqrt{N}$), because $4N$ independent flips have $4\times$ the variance and $2\times$ the standard deviation.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Keep $\Delta x$ constant and subtract the sample mean.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="bm-q2" data-answer="c">
    <p class="quiz-q">
      2. As you refine the partition $N \to \infty$ along a single Brownian path on
      $[0, 1]$, what happens to Total Variation $\sum |\Delta W_i|$ and Quadratic Variation
      $\sum (\Delta W_i)^2$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Both converge to finite constants, just like any smooth curve.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Total Variation converges to $1$, while Quadratic Variation vanishes to $0$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Total Variation explodes like $\sqrt{2N/\pi} \to \infty$, while Quadratic Variation locks onto $1$ (and onto $t$ on $[0, t]$).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="bm-q3" data-answer="a">
    <p class="quiz-q">
      3. You observe a driftless standard Brownian motion on $[0, 1]$ and record the
      fraction of time $L$ it spends above $0$. Which outcome is <strong>most</strong>
      likely according to L&eacute;vy&rsquo;s Arcsine Law?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Spending nearly all its time on one side ($L < 0.1$ or $L > 0.9$, about $41\%$ combined probability).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Splitting its time close to 50/50 ($0.4 \le L \le 0.6$).
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Every $10\%$ bin between $0$ and $1$ is equally likely (uniform distribution).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
