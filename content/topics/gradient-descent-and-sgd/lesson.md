<section class="prose">
  <h2><span class="sec-num">01</span>The Narrow Canyon: Learning-Rate Overshoot &amp; Momentum Inertia</h2>
  <p>
    Training almost every modern statistical or machine-learning model means minimizing a
    total surprise loss like the negative log-likelihood from
    <a href="#/topic/likelihood-and-surprise">Turning Probability Backwards: Likelihood, Surprise &amp; Information</a>.
    When the bowl has no closed-form formula, you release a marble that steps strictly
    downhill opposite the gradient: $\theta_{t+1} = \theta_t - \eta \nabla \mathcal{L}(\theta_t)$.
  </p>
  <p>
    In a perfectly round bowl, gradient descent marches straight to the bottom. In a
    <strong>narrow canyon</strong> $\mathcal{L}(\theta_1, \theta_2) = \tfrac{1}{2}(\theta_1^2 + \kappa\,\theta_2^2)$
    with steep walls ($\kappa = 16$), vanilla steps bounce violently across the narrow axis
    while creeping painfully along the valley floor! Click <strong>Play</strong> (or drag
    the starting marble anywhere on the contour map) and compare vanilla GD against
    <strong>heavy-ball momentum</strong>&mdash;then click <strong>Overshoot Blow-Up</strong>
    to cross the exact stability cliff $\eta_{\max} = 2/\kappa$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">2D Contour Valley &mdash; Learning-Rate Stability &amp; Momentum Glide</span>
      <div class="viz-presets" role="group" aria-label="Canyon optimization presets">
        <button type="button" class="pill val-preset" data-preset="canyon">Zig-Zag Canyon</button>
        <button type="button" class="pill val-preset" data-preset="blowup">Overshoot Blow-Up</button>
        <button type="button" class="pill val-preset" data-preset="round">Round Bowl (&kappa;=1)</button>
        <button type="button" class="pill val-preset" data-preset="ring">Momentum Ringing</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-valley" class="viz-canvas" style="height: 330px;"
        aria-label="Dual panel showing elliptical 2D loss contours with a draggable starting marble, vanilla gradient descent zig-zag path, and smooth momentum path on the left, paired with log-loss convergence curves and a stability limit badge on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-val-gd" style="height:2px;border-top:2px dashed;background:none;"></span>Vanilla GD (zig-zag)</span>
        <span class="legend-item" data-hl="momentum-term"><span class="swatch" id="sw-val-mom"></span>Momentum GD (heavy marble)</span>
        <span class="legend-item"><span class="swatch" id="sw-val-opt"></span>Global minimum $\theta^* = (0, 0)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="pill" id="btn-val-step">Step +1</button>
        <button type="button" class="pill" id="btn-val-play" aria-pressed="false">Play</button>
        <button type="button" class="pill" id="btn-val-reset">Reset</button>
      </div>
      <div class="viz-readout" id="val-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Learning rate $\eta$ ($\eta_{\max} = 2/\kappa$)</span>
          <span class="control-val" id="val-val-eta">&eta; = 0.09</span>
        </div>
        <input id="sl-val-eta" type="range" min="0.02" max="0.45" step="0.01" value="0.09" />
      </div>
      <div class="control-item" data-hl="momentum-term">
        <div class="control-label">
          <span>Momentum friction $\mu$ (heavy marble)</span>
          <span class="control-val" id="val-val-mu">&mu; = 0.65</span>
        </div>
        <input id="sl-val-mu" type="range" min="0.00" max="0.95" step="0.05" value="0.65" />
      </div>
      <div class="control-item" data-hl="stability-limit">
        <div class="control-label">
          <span>Canyon squeeze $\kappa$ (condition number)</span>
          <span class="control-val" id="val-val-k">&kappa; = 16</span>
        </div>
        <input id="sl-val-k" type="range" min="1" max="20" step="1" value="16" />
      </div>
    </div>
    <div class="eq-bridge" id="val-eq"></div>
  </div>

  $$\mathbf{v}_{t+1} \;=\; \hl{momentum-term}{teal}{\mu\,\mathbf{v}_t} + \nabla \mathcal{L}(\theta_t), \qquad \theta_{t+1} \;=\; \theta_t - \eta\,\mathbf{v}_{t+1}, \qquad \eta_{\max}^{\mathrm{GD}} \;=\; \hl{stability-limit}{crimson}{\frac{2}{\kappa}}$$

  <div class="aha-box">
    <span class="aha-label">Why Momentum Cancels Zig-Zags &amp; Accelerates Along the Floor</span>
    On the steep canyon wall ($\theta_2$), the gradient flips sign every step: momentum
    adds $+g$ to $-g$ and <strong>cancels out the sideways bounce</strong>. Meanwhile, along
    the gentle valley floor ($\theta_1$), the gradient points the same way every single
    step, so velocity builds up like a heavy bowling ball! At $\kappa = 16$, $\eta = 0.09$,
    and $\mu = 0.65$, 30 steps leave vanilla GD at loss 0.020 while momentum plunges to
    0.00004 (roughly $500\times$ lower!). Yet push $\eta$ past the sharp cliff
    $\eta_{\max} = 2/16 = 0.125$&mdash;say $\eta = 0.14$&mdash;and each bounce lands
    <em>higher</em> up the opposite wall, exploding loss past 3.9 million in 30 steps!
    <strong>Zero Lies caveat:</strong> cranking momentum too high (click
    <strong>Momentum Ringing</strong>) causes underdamped overshooting around the bottom,
    and in real neural networks $\kappa$ changes from place to place, motivating adaptive
    step sizes like Adam and cosine schedules.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Vanilla GD vs. momentum &amp; stability blow-up at $\eta > 2/\kappa$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="gd-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="gd-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="gd-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>k &lt;- 16; eta &lt;- 0.09; mu &lt;- 0.65
L &lt;- function(t) 0.5 * (t[1]^2 + k * t[2]^2); g &lt;- function(t) c(t[1], k * t[2])
t_gd &lt;- c(-3.4, 1.1); t_m &lt;- t_gd; v &lt;- c(0, 0); t_bad &lt;- t_gd
for (s in 1:30) {
  t_gd  &lt;- t_gd  - eta * g(t_gd); t_bad &lt;- t_bad - 0.14 * g(t_bad)
  v &lt;- mu * v + g(t_m); t_m &lt;- t_m - eta * v
}
c(L_gd = round(L(t_gd), 5), L_mom = round(L(t_m), 6), L_blowup = round(L(t_bad)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="gd-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
k, eta, mu = 16.0, 0.09, 0.65
L = lambda t: 0.5 * (t[0]**2 + k * t[1]**2); g = lambda t: np.array([t[0], k * t[1]])
t_gd = np.array([-3.4, 1.1]); t_m = t_gd.copy(); t_bad = t_gd.copy(); v = np.zeros(2)
for _ in range(30):
    t_gd  = t_gd  - eta * g(t_gd); t_bad = t_bad - 0.14 * g(t_bad)
    v = mu * v + g(t_m); t_m = t_m - eta * v
print(f"L_gd={L(t_gd):.5f}  L_mom={L(t_m):.6f}  L_blowup={L(t_bad):.0f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Vibrating Valleys: Mini-Batch SGD &amp; The $1/\sqrt{B}$ Noise Cloud</h2>
  <p>
    Real datasets contain millions of examples, so computing the exact gradient across every
    point just to take a single tiny step is far too slow. <strong>Stochastic gradient
    descent (SGD)</strong> grabs a random mini-batch of $B$ examples and steps along their
    average gradient $\nabla \hat{\mathcal{L}}_{\mathcal{B}}(\theta)$&mdash;an unbiased
    estimate that shakes like a vibrating floor around the true valley!
  </p>
  <p>
    Slide batch size $B$ from 1 up to full batch $N = 64$ below and watch the terminal cloud
    contract according to the exact same $1/\sqrt{B}$ law from
    <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>.
    Then toggle <strong>Decay $\eta/\sqrt{t}$</strong> to see how gently cooling the step
    size turns a buzzing cloud into an exact convergence:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Mini-Batch SGD &mdash; Noise Cloud &amp; Exact $1/\sqrt{B}$ Standard Error</span>
      <div class="viz-presets" role="group" aria-label="Batch size presets and step schedule">
        <button type="button" class="pill sgd-preset" data-b="1">Pure SGD (B=1)</button>
        <button type="button" class="pill sgd-preset" data-b="4">Mini-Batch (B=4)</button>
        <button type="button" class="pill sgd-preset" data-b="16">Medium (B=16)</button>
        <button type="button" class="pill sgd-preset" data-b="64">Full Batch (B=64)</button>
        <button type="button" class="pill sgd-sched" data-sched="const" aria-pressed="true">Constant &eta;</button>
        <button type="button" class="pill sgd-sched" data-sched="decay" aria-pressed="false">Decay &eta;/&radic;t</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-sgd" class="viz-canvas" style="height: 335px;"
        aria-label="Dual panel showing a 2D quadratic bowl with full-batch GD path, noisy mini-batch SGD trajectory, and late-step noise cloud dots on the left, paired with a 1 over square-root B gradient standard error curve and distance-to-optimum trace on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="unbiased-gradient"><span class="swatch" id="sw-sgd-full" style="height:2px;border-top:2px dashed;background:none;"></span>Full-batch GD ($B = 64$)</span>
        <span class="legend-item"><span class="swatch" id="sw-sgd-mini"></span>Mini-batch SGD path</span>
        <span class="legend-item" data-hl="noise-cloud-se"><span class="swatch" id="sw-sgd-cloud"></span>Late-step noise cloud ($t = 30\text{–}60$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="pill" id="btn-sgd-seed">New Seed</button>
      </div>
      <div class="viz-readout" id="sgd-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="sqrt-batch-law">
        <div class="control-label">
          <span>Mini-batch size $B$ ($N = 64$ total)</span>
          <span class="control-val" id="val-sgd-b">B = 4</span>
        </div>
        <input id="sl-sgd-b" type="range" min="1" max="64" step="1" value="4" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Base learning rate $\eta$</span>
          <span class="control-val" id="val-sgd-eta">&eta; = 0.14</span>
        </div>
        <input id="sl-sgd-eta" type="range" min="0.04" max="0.24" step="0.01" value="0.14" />
      </div>
    </div>
    <div class="eq-bridge" id="sgd-eq"></div>
  </div>

  $$\hl{noise-cloud-se}{teal}{\mathrm{SE}\!\bigl(\nabla \hat{\mathcal{L}}_{\mathcal{B}}\bigr)} \;=\; \sigma_{\mathrm{grad}}\,\hl{sqrt-batch-law}{purple}{\sqrt{\frac{N - B}{(N - 1)\,B}}} \;\propto\; \frac{1}{\sqrt{B}}, \qquad \hl{unbiased-gradient}{blue}{\mathbb{E}\bigl[\nabla \hat{\mathcal{L}}_{\mathcal{B}}(\theta)\bigr]} \;=\; \nabla \mathcal{L}(\theta)$$

  <div class="aha-box">
    <span class="aha-label">The Square-Root Tax &amp; Why Constant-$\eta$ SGD Never Sits Still</span>
    Quadrupling the batch size from $B = 4$ to $B = 16$ cuts the gradient noise in half
    (slightly better here because we sample without replacement from a finite set of
    $N = 64$ points, driving noise cleanly to zero at $B = 64$!). With a <strong>constant</strong>
    step size $\eta$, even once SGD reaches the bottom of the valley where the true gradient
    is zero, individual mini-batch pulls keep jostling the marble into a stationary
    &ldquo;thermal ball&rdquo; around $\theta^*$. Flip to <strong>Decay $\eta/\sqrt{t}$</strong>
    to see Robbins&ndash;Monro cooling shrink that ball straight into the minimum&mdash;the
    workhorse loop training <a href="#/topic/cross-entropy-softmax">Softmax &amp; Cross-Entropy in Classifiers</a>.
    <strong>Zero Lies caveat:</strong> bigger batches are smoother, not always better for
    generalization; the next section shows why a healthy jiggle is sometimes your secret
    weapon!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact $1/\sqrt{B}$ gradient SE &amp; late-step SGD radius (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="gd-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="gd-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="gd-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); N &lt;- 64
C &lt;- scale(matrix(rnorm(N * 2, 0, 1.6), ncol = 2), scale = FALSE)
sig_g &lt;- sqrt(sum(apply(C, 2, var)))
run_b &lt;- function(B) {
  th &lt;- c(-3.0, 1.4); ds &lt;- numeric(60)
  for (s in 1:60) {
    cb &lt;- colMeans(C[sample(N, B), , drop = FALSE]); th &lt;- th - 0.14 * (c(th[1], 4 * th[2]) - cb)
    ds[s] &lt;- sqrt(sum(th^2))
  }
  c(B = B, SE = round(sig_g * sqrt((N - B) / ((N - 1) * B)), 2), rms_late = round(mean(ds[31:60]), 2))
}
t(sapply(c(1, 4, 16, 64), run_b))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="gd-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); N = 64
C = rng.normal(0, 1.6, size=(N, 2)); C -= C.mean(axis=0)
sig_g = np.sqrt(C.var(axis=0, ddof=1).sum())
for B in (1, 4, 16, 64):
    th, ds = np.array([-3.0, 1.4]), []
    for _ in range(60):
        cb = C[rng.choice(N, B, replace=False)].mean(axis=0); th = th - 0.14 * (np.array([th[0], 4 * th[1]]) - cb)
        ds.append(np.linalg.norm(th))
    print(f"B={B:&lt;2} SE={sig_g*np.sqrt((N-B)/((N-1)*B)):.2f} rms_late={np.mean(ds[30:]):.2f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Beyond Convex Bowls: Saddle Plateaus &amp; Sharp vs. Flat Basins</h2>
  <p>
    Deep-learning loss surfaces are never clean quadratic bowls. Setting the gradient to
    zero ($\nabla \mathcal{L}(\theta) = \mathbf{0}$) catches local minima, sure&mdash;but
    in high dimensions it overwhelmingly catches <strong>saddle points</strong> (flat in
    every direction, curving up along one axis and plunging downhill along another) and
    narrow, brittle traps.
  </p>
  <p>
    Compare a deterministic marble (zero noise, dashed blue) against noisy SGD (solid teal)
    across both non-convex landscapes below. On <strong>Saddle Plateau</strong>, zero noise
    crawls straight onto the ridge and freezes near $\mathcal{L} \approx 0$ while a gentle
    kick rolls straight into the deep valley ($\mathcal{L} = -0.844$). Switch to
    <strong>Sharp vs. Flat Basin</strong> to watch noise hop out of a narrow left pit into a
    wide, deeper right valley:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Non-Convex Landscapes &mdash; Why Noise Escapes Saddles &amp; Sharp Traps</span>
      <div class="viz-presets" role="group" aria-label="Non-convex landscape and noise presets">
        <button type="button" class="pill nc-land" data-land="saddle" aria-pressed="true">Saddle Plateau</button>
        <button type="button" class="pill nc-land" data-land="well" aria-pressed="false">Sharp vs. Flat Basin</button>
        <button type="button" class="pill nc-preset" data-sig="0.00">Zero Noise (Stuck)</button>
        <button type="button" class="pill nc-preset" data-sig="0.18">Sweet-Spot Noise</button>
        <button type="button" class="pill nc-preset" data-sig="0.58">Chaotic Noise</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-nonconvex" class="viz-canvas" style="height: 335px;"
        aria-label="Dual panel showing a 2D non-convex contour heatmap (saddle plateau or sharp versus flat double-well) with deterministic GD trail stalled versus noisy SGD trail escaping on the left, paired with loss versus step curves and an escape status badge on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-nc-gd" style="height:2px;border-top:2px dashed;background:none;"></span>Deterministic GD ($\sigma = 0$)</span>
        <span class="legend-item"><span class="swatch" id="sw-nc-sgd"></span>Noisy SGD (exploratory kicks)</span>
        <span class="legend-item" data-hl="zero-gradient-trap"><span class="swatch" id="sw-nc-stat"></span>Saddle / target basin</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="nc-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Gradient noise $\sigma_{\mathrm{noise}}$ (escape energy)</span>
          <span class="control-val" id="val-nc-sig">&sigma; = 0.18</span>
        </div>
        <input id="sl-nc-sig" type="range" min="0.00" max="0.65" step="0.02" value="0.18" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Learning rate $\eta$</span>
          <span class="control-val" id="val-nc-eta">&eta; = 0.10</span>
        </div>
        <input id="sl-nc-eta" type="range" min="0.03" max="0.20" step="0.01" value="0.10" />
      </div>
    </div>
    <div class="eq-bridge" id="nc-eq"></div>
  </div>

  $$\begin{aligned}
    \hl{zero-gradient-trap}{crimson}{\nabla \mathcal{L}(\theta^*)} &= \mathbf{0} \quad \text{(does not guarantee a minimum!)} \\
    f_{\mathrm{saddle}}(x, y) &= \hl{saddle-curvature}{teal}{0.45(x^2 - y^2)} + 0.06(x^4 + y^4)
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">Noise as a Feature &mdash; &amp; Why Too Much Noise Ruins Precision</span>
    On the saddle surface, starting near the ridge at $(-2.0, 0.0005)$ pushes deterministic
    GD almost straight into $(0, 0)$ where the downhill slope along $y$ is microscopic; after
    65 steps it is still stuck at $f = -0.008$. Adding $\sigma_{\mathrm{noise}} = 0.18$
    immediately nudges the marble off the knife-edge so gravity takes over, plunging straight
    down toward the true minima at $(0, \pm 1.94)$ ($f = -0.844$). On <strong>Sharp vs. Flat Basin</strong>, the narrow left pit traps
    zero-noise GD at $f = -0.328$, while moderate noise pops over the barrier ($f = +0.168$)
    into the wide, deeper flat right basin ($f = -0.831$). <strong>Zero Lies caveat:</strong>
    click <strong>Chaotic Noise</strong> ($\sigma = 0.58$) to see the flip side: if noise is
    too loud, SGD escapes the trap&mdash;and then blasts right past the good valley too!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Deterministic GD stalls at saddle vs. noisy SGD escape (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="gd-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="gd-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="gd-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42)
f &lt;- function(t) 0.45 * (t[1]^2 - t[2]^2) + 0.06 * (t[1]^4 + t[2]^4)
g &lt;- function(t) c(0.9 * t[1] + 0.24 * t[1]^3, -0.9 * t[2] + 0.24 * t[2]^3)
gd &lt;- c(-2.0, 0.0005); sgd &lt;- gd
for (s in 1:65) {
  gd  &lt;- gd  - 0.10 * g(gd)
  sgd &lt;- sgd - 0.10 * (g(sgd) + rnorm(2, 0, 0.18))
}
c(gd_loss = round(f(gd), 4), sgd_loss = round(f(sgd), 3), true_min = round(f(c(0, sqrt(0.45 / 0.12))), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="gd-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42)
f = lambda t: 0.45 * (t[0]**2 - t[1]**2) + 0.06 * (t[0]**4 + t[1]**4)
g = lambda t: np.array([0.9 * t[0] + 0.24 * t[0]**3, -0.9 * t[1] + 0.24 * t[1]**3])
gd, sgd = np.array([-2.0, 0.0005]), np.array([-2.0, 0.0005])
for _ in range(65):
    gd  = gd  - 0.10 * g(gd)
    sgd = sgd - 0.10 * (g(sgd) + rng.normal(0, 0.18, 2))
print(f"gd_loss={f(gd):.4f}  sgd_loss={f(sgd):.3f}  true_min={f([0, np.sqrt(0.45/0.12)]):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-answer="a">
    <p class="quiz-q">
      1. In a narrow quadratic canyon $\mathcal{L}(\theta_1, \theta_2) = \frac{1}{2}(\theta_1^2 + 16\,\theta_2^2)$,
      why does adding moderate momentum ($\mu = 0.65$) dramatically outperform vanilla
      gradient descent at $\eta = 0.09$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Alternating cross-canyon gradients cancel inside the velocity buffer while consistent valley-floor gradients reinforce, damping zig-zags and accelerating progress toward $(0, 0)$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Momentum turns a non-convex loss into a flat plane so any learning rate $\eta > 2/\kappa$ converges without oscillating.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because vanilla gradient descent cannot move along the $\theta_1$ axis once $\kappa > 1$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="c">
    <p class="quiz-q">
      2. If you quadruple the mini-batch size $B$ in SGD (far below total dataset size $N$)
      and keep the step size $\eta$ constant, what happens to the gradient noise and
      saddle-point behavior?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Gradient standard error drops by $4\times$, and zero noise makes escaping flat saddle plateaus faster.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Gradient standard error doubles, causing SGD to diverge whenever $\eta < 2/\kappa$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Gradient standard error roughly halves ($\mathrm{SE} \propto 1/\sqrt{B}$), tightening the terminal noise cloud&mdash;though moderate SGD noise is still helpful for knocking marbles off flat saddle ridges.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
