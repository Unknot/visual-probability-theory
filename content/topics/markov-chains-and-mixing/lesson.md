<section class="prose">
  <h2><span class="sec-num">01</span>Pouring Probability Sand: $\pi = \pi P$ &amp; Ergodic Traps</h2>
  <p>
    In <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>,
    each conditional rule told you the probability of an event given what just happened. Now
    line up three rooms&mdash;<strong>A</strong>, <strong>B</strong>, and <strong>C</strong>&mdash;and
    fill each room with glowing probability sand totaling 1 unit. On every tick, each room
    pours a fixed fraction $P_{ij} = \mathbb{P}(X_{t+1} = j \mid X_t = i)$ of its sand into
    neighboring rooms according to transition matrix $P$ (notice our notation keeps
    $\mathbb{P}$ strictly for probabilities so $P$ always means the matrix!).
  </p>
  <p>
    Click any room directly on the left graph (or press <strong>Start A / B / C</strong>)
    to dump all sand there, then hit <strong>Play</strong> or <strong>Step +1</strong>.
    Watch <strong>Ergodic Weather</strong> forget its starting room and settle onto the
    unique equilibrium $\pi = \pi P$&mdash;then switch to <strong>Periodic Cycle</strong> or
    <strong>Absorbing Trap</strong> to see the two classic ways equilibrium breaks:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">3-State Markov Sand Graph &mdash; Equilibrium vs. Traps</span>
      <div class="viz-presets" role="group" aria-label="Markov chain presets, starting rooms, and playback controls">
        <button type="button" class="pill mc1-preset" data-preset="ergodic" aria-pressed="true">Ergodic Weather</button>
        <button type="button" class="pill mc1-preset" data-preset="bottleneck" aria-pressed="false">Bottleneck</button>
        <button type="button" class="pill mc1-preset" data-preset="periodic" aria-pressed="false">Periodic Cycle</button>
        <button type="button" class="pill mc1-preset" data-preset="absorbing" aria-pressed="false">Absorbing Trap</button>
        <button type="button" class="pill mc1-start" data-start="0" aria-pressed="true">Start A</button>
        <button type="button" class="pill mc1-start" data-start="1" aria-pressed="false">Start B</button>
        <button type="button" class="pill mc1-start" data-start="2" aria-pressed="false">Start C</button>
        <button type="button" class="pill mc1-act" data-act="step">Step +1</button>
        <button type="button" class="pill mc1-act" data-act="run10">Run 10</button>
        <button type="button" class="pill mc1-play" id="btn-mc1-play" aria-pressed="false">Play</button>
        <button type="button" class="pill mc1-act" data-act="reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mc-sand" class="viz-canvas" style="height: 345px;"
        aria-label="Two-panel Markov chain visualization showing three glass-jar state rooms A, B, and C filled with probability sand and connected by directed flux arrows on the left, paired with state mass trajectories converging toward dashed stationary targets on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-mc1-a"></span>Room A ($v_A$)</span>
        <span class="legend-item"><span class="swatch" id="sw-mc1-b"></span>Room B ($v_B$)</span>
        <span class="legend-item"><span class="swatch" id="sw-mc1-c"></span>Room C ($v_C$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="mc1-readout"></div>
    </div>
    <div class="eq-bridge" id="mc1-eq"></div>
  </div>

  $$v_{t+1} = v_t P, \qquad \hl{stationary-eq}{teal}{\pi = \pi P}, \qquad \mathrm{TV}(v_t, \pi) = \hl{tv-distance}{crimson}{\tfrac{1}{2}\sum_i \bigl|v_t(i) - \pi(i)\bigr|}$$

  <div class="aha-box">
    <span class="aha-label">Ergodicity: Irreducible + Aperiodic = Memory Forgotten</span>
    On <strong>Ergodic Weather</strong>, starting entirely in Room A gives
    $\pi = (0.374, 0.368, 0.258)$, and total variation distance $\mathrm{TV}(v_t, \pi)$
    plunges from 0.626 at $t = 0$ to 0.326 ($t = 1$), 0.050 ($t = 4$), and 0.001
    ($t = 10$). Once a finite chain is <em>irreducible</em> (every room reaches every other)
    and <em>aperiodic</em> (no rigid clockwork loop), it forgets its start and satisfies the
    Markov cousin of
    <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>
    (previewed in <a href="#/topic/periodic-table-limit-laws">The Periodic Table of Limit Laws</a>):
    long-run time averages along one trajectory match $\pi$. <strong>Zero Lies caveat:</strong>
    switch to <strong>Periodic Cycle</strong> ($A \to B \to C \to A$): $\pi = (1/3, 1/3, 1/3)$
    satisfies $\pi = \pi P$, yet $v_t$ orbits endlessly with $\mathrm{TV} = 0.667$! Switch to
    <strong>Absorbing Trap</strong>: both A and C trap sand permanently, producing
    infinitely many stationary distributions depending on where you begin.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Power iteration to stationary equilibrium $\pi = \pi P$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mc-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mc-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mc-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>P &lt;- matrix(c(0.70,0.25,0.05, 0.20,0.50,0.30, 0.15,0.35,0.50), 3, 3, byrow = TRUE)
eig &lt;- eigen(t(P)); pi_s &lt;- Re(eig$vectors[, 1]); pi_s &lt;- pi_s / sum(pi_s)
v &lt;- c(1, 0, 0); tvs &lt;- numeric(10)
for (t in 1:10) { v &lt;- as.vector(v %*% P); tvs[t] &lt;- 0.5 * sum(abs(v - pi_s)) }
c(pi = round(pi_s, 3), lam2 = round(Mod(eig$values[2]), 3),
  TV_t4 = round(tvs[4], 3), TV_t10 = round(tvs[10], 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mc-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
P = np.array([[0.70,0.25,0.05], [0.20,0.50,0.30], [0.15,0.35,0.50]])
vals, vecs = np.linalg.eig(P.T); idx = np.argmax(np.real(vals))
pi_s = np.real(vecs[:, idx]); pi_s /= pi_s.sum()
v, tvs = np.array([1.0, 0.0, 0.0]), []
for _ in range(10): v = v @ P; tvs.append(0.5 * np.sum(np.abs(v - pi_s)))
lam2 = np.sort(np.abs(vals))[::-1][1]
print(f"pi={np.round(pi_s,3)} lam2={lam2:.3f} TV_t4={tvs[3]:.3f} TV_t10={tvs[9]:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Spectral Gap &amp; Mixing Speed: Why $|\lambda_2|$ Sets the Clock</h2>
  <p>
    How fast does a Markov chain forget its starting room? Every stochastic matrix $P$ has
    top eigenvalue $\lambda_1 = 1$ (preserving total sand mass), and its <em>second</em>
    largest magnitude $|\lambda_2|$ controls how fast every imbalance shrinks! The distance
    $\gamma = 1 - |\lambda_2|$ is the <strong>spectral gap</strong>.
  </p>
  <p>
    Consider two pairs of well-connected rooms&mdash;Island $\{1, 2\}$ and Island
    $\{3, 4\}$&mdash;linked by thin bridges of crossing probability $\varepsilon$. Drag
    $\varepsilon$ from <strong>Wide ($\varepsilon = 0.25$)</strong> down to
    <strong>Near-Split ($\varepsilon = 0.01$)</strong> and watch $\lambda_2 = 1 - 2\varepsilon$
    creep toward the edge of the unit circle while mixing time $t_{\mathrm{mix}}$ explodes:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Eigenvalue Mixing Meter &mdash; 4-Room Two-Island Bridge</span>
      <div class="viz-presets" role="group" aria-label="Bridge bottleneck presets">
        <button type="button" class="pill mc2-preset" data-eps="0.25" aria-pressed="false">Wide (&epsilon;=0.25)</button>
        <button type="button" class="pill mc2-preset" data-eps="0.10" aria-pressed="false">Moderate (&epsilon;=0.10)</button>
        <button type="button" class="pill mc2-preset" data-eps="0.02" aria-pressed="true">Bottleneck (&epsilon;=0.02)</button>
        <button type="button" class="pill mc2-preset" data-eps="0.01" aria-pressed="false">Near-Split (&epsilon;=0.01)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mc-mix" class="viz-canvas" style="height: 345px;"
        aria-label="Two-panel spectral gap visualization showing the complex unit circle with eigenvalue lambda_2 and the 4-room two-island bridge filled with sand on the left, paired with exact total variation distance decay versus the exponential lambda_2 envelope and mixing time threshold on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-mc2-tv"></span>Exact $\mathrm{TV}(v_t, \pi)$</span>
        <span class="legend-item"><span class="swatch" id="sw-mc2-env" style="height:2px;border-top:2px dashed;background:none;"></span>Spectral decay $\tfrac{1}{2}|\lambda_2|^t$</span>
        <span class="legend-item" data-hl="spectral-gap"><span class="swatch" id="sw-mc2-gap"></span>Spectral gap $\gamma = 1 - |\lambda_2|$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="mc2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="bridge-eps">
        <div class="control-label">
          <span>Bridge probability $\varepsilon$ (shrink to trap!)</span>
          <span class="control-val" id="val-mc2-eps">0.02</span>
        </div>
        <input id="sl-mc2-eps" type="range" min="0.01" max="0.35" step="0.01" value="0.02" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Inspect step $t$ (sand across 4 rooms)</span>
          <span class="control-val" id="val-mc2-t">t = 20</span>
        </div>
        <input id="sl-mc2-t" type="range" min="0" max="80" step="1" value="20" />
      </div>
    </div>
    <div class="eq-bridge" id="mc2-eq"></div>
  </div>

  $$\lambda_2 = 1 - \hl{bridge-eps}{amber}{2\varepsilon}, \qquad \hl{spectral-gap}{crimson}{\gamma = 1 - |\lambda_2|} = 2\varepsilon, \qquad t_{\mathrm{mix}}(0.05) \;\approx\; \hl{mixing-time}{crimson}{\frac{\log(10)}{1 - |\lambda_2|}}$$

  <div class="aha-box">
    <span class="aha-label">Halve the Gap, Double the Wait</span>
    Because sand mixes inside each island in one step, the slow mode is simply the mass
    imbalance between Left $\{1, 2\}$ and Right $\{3, 4\}$, decaying strictly as
    $(1 - 2\varepsilon)^t$. At $\varepsilon = 0.25$ ($\gamma = 0.50$), the chain mixes to
    $\mathrm{TV} \le 0.05$ in just 4 steps; at $\varepsilon = 0.10$ it takes 11; at
    $\varepsilon = 0.02$ it takes 57; and halving $\varepsilon$ again to 0.01 doubles the wait
    to 114 steps! This exact inverse-gap scaling ($t_{\mathrm{mix}} \propto 1/\gamma$) is
    why multimodal posteriors with narrow probability valleys trap Markov chains for ages.
    <strong>Zero Lies caveat:</strong> $|\lambda_2|$ controls the <em>asymptotic</em>
    exponential slope&mdash;some high-dimensional chains (like riffle-shuffling a 52-card
    deck) exhibit a sharp <em>cutoff phenomenon</em>, staying nearly unmixed for several
    steps before plunging abruptly toward zero.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Spectral gap &amp; mixing time of the 4-room bridge (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mc-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mc-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mc-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>for (eps in c(0.25, 0.10, 0.02, 0.01)) {
  P &lt;- matrix(c(0.5-eps,0.5,eps,0, 0.5,0.5-eps,0,eps, eps,0,0.5-eps,0.5, 0,eps,0.5,0.5-eps), 4, 4, byrow=TRUE)
  lam2 &lt;- sort(Mod(eigen(P)$values), decreasing = TRUE)[2]
  v &lt;- c(1, 0, 0, 0); tmix &lt;- 0
  while (0.5 * sum(abs(v - 0.25)) &gt; 0.05) { v &lt;- as.vector(v %*% P); tmix &lt;- tmix + 1 }
  cat(sprintf("eps=%.2f  lam2=%.3f  gap=%.3f  t_mix=%d\n", eps, lam2, 1 - lam2, tmix))
}</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mc-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
for eps in (0.25, 0.10, 0.02, 0.01):
    P = np.array([[0.5-eps,0.5,eps,0],[0.5,0.5-eps,0,eps],[eps,0,0.5-eps,0.5],[0,eps,0.5,0.5-eps]])
    lam2 = np.sort(np.abs(np.linalg.eigvals(P)))[::-1][1]
    v, tmix = np.array([1.0, 0.0, 0.0, 0.0]), 0
    while 0.5 * np.sum(np.abs(v - 0.25)) &gt; 0.05: v = v @ P; tmix += 1
    print(f"eps={eps:.2f}  lam2={lam2:.3f}  gap={1-lam2:.3f}  t_mix={tmix}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>MacKay&rsquo;s Random-Walk Slowdown vs. Hamiltonian Monte Carlo</h2>
  <p>
    In real Bayesian inference&mdash;extending
    <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating</a> and
    <a href="#/topic/expectation-maximization">Expectation&ndash;Maximization</a> to
    complex posteriors&mdash;we cannot compute normalizing constants directly, so we build a
    Markov chain whose stationary distribution <em>is</em> the target posterior.
  </p>
  <p>
    Here is David MacKay&rsquo;s famous warning from
    <em>Information Theory, Inference, and Learning Algorithms</em> (Ch.&nbsp;29 &amp; 30).
    Suppose our target is a narrow correlated Gaussian ridge ($\rho = 0.96$) from
    <a href="#/topic/multivariate-normal-ellipses">Multivariate Normal &amp; Precision Ellipses</a>,
    seven times longer than it is wide. <strong>Random-Walk Metropolis (RWM)</strong> must
    keep its step size $\eta$ tiny so proposals stay inside the narrow canyon walls, then
    drunk-walks sluggishly ($\sqrt{T}$ distance in $T$ steps!) along the ridge.
    <strong>Hamiltonian Monte Carlo (HMC)</strong> gives the particle random momentum
    $\mathbf{p}$ and follows the exact gradient $\nabla U$ like a frictionless marble
    gliding smoothly along the canyon floor:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Narrow Ridge MCMC &mdash; RWM Diffusion vs. HMC Momentum</span>
      <div class="viz-presets" role="group" aria-label="MCMC sampler comparison and ridge presets">
        <button type="button" class="pill mc3-mode" data-mode="both" aria-pressed="true">Compare Both</button>
        <button type="button" class="pill mc3-mode" data-mode="rwm" aria-pressed="false">RWM Only</button>
        <button type="button" class="pill mc3-mode" data-mode="hmc" aria-pressed="false">HMC Only</button>
        <button type="button" class="pill mc3-preset" data-rho="0.96" aria-pressed="true">Ridge (&rho;=0.96)</button>
        <button type="button" class="pill mc3-preset" data-rho="0.98" aria-pressed="false">Canyon (&rho;=0.98)</button>
        <button type="button" class="pill mc3-preset" data-rho="0.00" aria-pressed="false">Isotropic (&rho;=0)</button>
        <button type="button" class="pill mc3-reseed" id="btn-mc3-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mc-hmc" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel MCMC comparison on a correlated 2D Gaussian ridge showing 80 tangled amber Random-Walk Metropolis steps versus bold teal Hamiltonian Monte Carlo leaps on the left, paired with major-axis trace plots and Effective Sample Size comparison bars on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-mc3-rwm"></span>Random-Walk Metropolis (RWM)</span>
        <span class="legend-item"><span class="swatch" id="sw-mc3-hmc"></span>Hamiltonian Monte Carlo (HMC)</span>
        <span class="legend-item" data-hl="potential-u"><span class="swatch" id="sw-mc3-cnt"></span>Target 68% / 95% contours</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="mc3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="potential-u">
        <div class="control-label">
          <span>Ridge correlation $\rho$ (aspect ratio)</span>
          <span class="control-val" id="val-mc3-rho">0.96</span>
        </div>
        <input id="sl-mc3-rho" type="range" min="0.00" max="0.98" step="0.02" value="0.96" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>RWM proposal step $\eta$ (try 0.80!)</span>
          <span class="control-val" id="val-mc3-eta">0.22</span>
        </div>
        <input id="sl-mc3-eta" type="range" min="0.08" max="1.20" step="0.02" value="0.22" />
      </div>
    </div>
    <div class="eq-bridge" id="mc3-eq"></div>
  </div>

  $$H(\mathbf{x}, \mathbf{p}) = \hl{potential-u}{blue}{\underbrace{\tfrac{1}{2}\mathbf{x}^\top\Sigma^{-1}\mathbf{x}}_{U(\mathbf{x})}} + \hl{kinetic-k}{teal}{\underbrace{\tfrac{1}{2}\|\mathbf{p}\|^2}_{K(\mathbf{p})}}, \qquad \frac{d\mathbf{x}}{d\tau} = \mathbf{p}, \qquad \frac{d\mathbf{p}}{d\tau} = -\nabla U(\mathbf{x})$$

  <div class="aha-box">
    <span class="aha-label">Momentum Beats Random Walks by an Order of Magnitude</span>
    On the default $\rho = 0.96$ ridge (aspect ratio $\sqrt{1.96/0.04} = 7.0$), RWM with
    $\eta = 0.22$ enjoys a pleasant 65.7% acceptance rate yet suffers brutal lag-1
    autocorrelation (0.978)&mdash;yielding only about <strong>14 effective samples</strong>
    out of 800 transitions! Try cranking $\eta$ up to 0.80: proposals smack straight into the
    canyon walls and get rejected. By contrast, HMC glides across the full ridge via 12
    leapfrog steps, slashing lag-1 autocorrelation to 0.352 and delivering roughly
    <strong>246 effective samples</strong> (nearly 18&times; more information per transition!).
    Foreshadowing <a href="#/topic/random-walks-brownian-motion">Random Walks to Brownian Motion</a>,
    RWM takes $O(L^2)$ steps to cross distance $L$, whereas HMC traverses it in $O(L)$.
    <strong>Zero Lies caveat:</strong> HMC costs $L$ gradient evaluations per move, requires
    smooth continuous coordinates (no discrete states), and if a trajectory wraps too far
    around a contour it can <em>U-turn</em> right back to its start&mdash;which is why modern
    engines like Stan use No-U-Turn Sampling (NUTS) to adapt $L$ automatically.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; RWM vs. HMC effective sample size on a $\rho = 0.96$ ridge (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mc-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mc-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mc-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); N &lt;- 800; rho &lt;- 0.96; Lmat &lt;- solve(matrix(c(1,rho,rho,1), 2, 2))
U &lt;- function(x) 0.5 * sum(x * as.vector(Lmat %*% x)); gU &lt;- function(x) as.vector(Lmat %*% x)
xr &lt;- c(-1.8,-1.8); xh &lt;- c(-1.8,-1.8); ur &lt;- numeric(N); uh &lt;- numeric(N)
for (t in 1:N) { xp &lt;- xr + rnorm(2,0,0.22); if (log(runif(1)) &lt; U(xr)-U(xp)) xr &lt;- xp; ur[t] &lt;- sum(xr)/sqrt(2)
  q &lt;- xh; p &lt;- rnorm(2); H0 &lt;- U(q)+0.5*sum(p^2); p &lt;- p-0.07*gU(q)
  for (s in 1:12) { q &lt;- q+0.14*p; if (s&lt;12) p &lt;- p-0.14*gU(q) }; p &lt;- p-0.07*gU(q)
  if (log(runif(1)) &lt; H0-(U(q)+0.5*sum(p^2))) xh &lt;- q; uh[t] &lt;- sum(xh)/sqrt(2) }
ess &lt;- function(z) { z &lt;- z-mean(z); v &lt;- sum(z^2)/N; ac &lt;- sapply(1:40, function(k) sum(z[1:(N-k)]*z[(k+1):N])/(N*v)); N/max(1, 1+2*sum(ac[ac&gt;0.02])) }
c(RWM_ESS = round(ess(ur), 1), HMC_ESS = round(ess(uh), 1))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mc-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng, N, rho = np.random.default_rng(42), 800, 0.96; Lm = np.linalg.inv([[1,rho],[rho,1]])
U, gU = lambda x: 0.5*(x @ Lm @ x), lambda x: Lm @ x
xr, xh, ur, uh = np.array([-1.8,-1.8]), np.array([-1.8,-1.8]), np.zeros(N), np.zeros(N)
for t in range(N):
    xp = xr + rng.normal(0, 0.22, 2); xr = xp if np.log(rng.random()) &lt; U(xr)-U(xp) else xr; ur[t] = xr.sum()/np.sqrt(2)
    q, p = xh.copy(), rng.standard_normal(2); H0 = U(q)+0.5*(p@p); p -= 0.07*gU(q)
    for s in range(12): q += 0.14*p; p -= (0.14 if s&lt;11 else 0.07)*gU(q)
    xh = q if np.log(rng.random()) &lt; H0-(U(q)+0.5*(p@p)) else xh; uh[t] = xh.sum()/np.sqrt(2)
ess = lambda z: N / max(1, 1 + 2*sum(a for k in range(1,41) if (a := ((z-z.mean())[:-k]@(z-z.mean())[k:])/(N*np.var(z))) &gt; 0.02))
print(f"RWM_ESS={ess(ur):.1f}  HMC_ESS={ess(uh):.1f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="mc-q1" data-answer="a">
    <p class="quiz-q">
      1. In the 4-room two-island bridge chain $P_\varepsilon$, cutting the bridge crossing
      probability $\varepsilon$ in half from 0.02 to 0.01 shrinks the spectral gap
      $1 - |\lambda_2|$ from 0.04 to 0.02. What happens to the mixing time
      $t_{\mathrm{mix}}(0.05)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It doubles from 57 steps to 114 steps, because mixing time scales inversely with the spectral gap $1 - |\lambda_2|$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It stays unchanged at 57 steps because the stationary distribution $\pi = (0.25, 0.25, 0.25, 0.25)$ did not change.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It drops in half because smaller bridge crossings make the chain sparser.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="mc-q2" data-answer="c">
    <p class="quiz-q">
      2. On a narrow correlated Gaussian ridge ($\rho = 0.96$, aspect ratio 7:1), why does
      Hamiltonian Monte Carlo (HMC) achieve vastly higher Effective Sample Size than
      isotropic Random-Walk Metropolis (RWM)?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because HMC ignores the correlation $\rho$ and draws independent samples directly from $\mathcal{N}(\mathbf{0}, I_2)$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because RWM cannot converge to a correlated Gaussian target distribution in the limit of infinite steps.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        RWM must shrink its step size to the narrow canyon width and then diffuses sluggishly ($\sqrt{T}$) along the ridge, whereas HMC uses momentum and gradients to glide end-to-end along the contour in one proposal.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
