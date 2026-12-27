<section class="prose">
  <h2><span class="sec-num">01</span>Beta&ndash;Binomial Updating, Order Invariance &amp; Cromwell&rsquo;s Zero-Trap</h2>
  <p>
    In <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>,
    you snipped away impossible regions of a unit square and re-scaled what survived.
    In <a href="#/topic/likelihood-and-surprise">Turning Probability Backwards: Likelihood, Surprise &amp; Information</a>,
    you slid a fixed outcome down a continuous parameter axis $\theta$ to trace a
    likelihood curve $L(\theta \mid k, m)$. Put those two moves together on a smooth
    density: <strong>multiply prior by likelihood pointwise, then re-normalize so the
    area returns to 1</strong>.
  </p>
  <p>
    Watch a Beta prior bend toward incoming coin flips below. Press <strong>Play</strong>
    to stream the flips one by one, flip between <strong>H-first</strong> and
    <strong>T-first</strong> to watch two completely different mid-stream paths collide
    at the exact same posterior, click <strong>Laplace Sunrise</strong> to see how a flat
    $\mathrm{Beta}(1, 1)$ prior avoids declaring zero-count outcomes impossible, and then
    click <strong>Cromwell Trap</strong> to witness what happens when a dogmatic prior
    sets $p(\theta) = 0$ on $\theta > 0.5$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Beta&ndash;Binomial Update &mdash; Order Invariance &amp; Cromwell&rsquo;s Rule</span>
      <div class="viz-presets" role="group" aria-label="Prior presets and flip arrival order">
        <button type="button" class="pill beta-preset" data-preset="flat">Flat Beta(1,1)</button>
        <button type="button" class="pill beta-preset" data-preset="laplace">Laplace Sunrise (10H, 0T)</button>
        <button type="button" class="pill beta-preset" data-preset="skeptical">Skeptical Beta(6,6)</button>
        <button type="button" class="pill beta-preset" data-preset="cromwell">Cromwell Trap</button>
        <button type="button" class="pill beta-preset" data-preset="escape">Escape (+&epsilon; floor)</button>
        <button type="button" class="pill beta-order" data-order="hfirst" aria-pressed="true">H-first</button>
        <button type="button" class="pill beta-order" data-order="tfirst" aria-pressed="false">T-first</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-beta" class="viz-canvas" style="height: 330px;"
        aria-label="Dual panel showing prior density, unit-area normalized Binomial likelihood, and shaded posterior density with 95% credible interval on the left, paired with sequential posterior mean trajectories comparing H-first and T-first arrival orders on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="prior-density"><span class="swatch" id="sw-beta-prior" style="height:2px;border-top:2px dashed;background:none;"></span>Prior $p(\theta)$</span>
        <span class="legend-item"><span class="swatch" id="sw-beta-lik" style="height:2px;border-top:2px dotted;background:none;"></span>Normalized likelihood</span>
        <span class="legend-item"><span class="swatch" id="sw-beta-post"></span>Posterior &amp; 95% CI</span>
        <span class="legend-item"><span class="swatch" id="sw-beta-alt" style="height:2px;border-top:2px dashed;background:none;"></span>Alternate order path</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="pill" id="btn-beta-step">Step +1</button>
        <button type="button" class="pill" id="btn-beta-play" aria-pressed="false">Play</button>
        <button type="button" class="pill" id="btn-beta-reset">Reset</button>
      </div>
      <div class="viz-readout" id="beta-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="prior-density">
        <div class="control-label">
          <span>Prior pseudo-Heads $\alpha$</span>
          <span class="control-val" id="val-beta-a">&alpha; = 2.0</span>
        </div>
        <input id="sl-beta-a" type="range" min="0.5" max="15.0" step="0.5" value="2.0" />
      </div>
      <div class="control-item" data-hl="prior-density">
        <div class="control-label">
          <span>Prior pseudo-Tails $\beta$</span>
          <span class="control-val" id="val-beta-b">&beta; = 2.0</span>
        </div>
        <input id="sl-beta-b" type="range" min="0.5" max="15.0" step="0.5" value="2.0" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Observed Heads $k$</span>
          <span class="control-val" id="val-beta-k">k = 7</span>
        </div>
        <input id="sl-beta-k" type="range" min="0" max="20" step="1" value="7" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Observed Tails $m$</span>
          <span class="control-val" id="val-beta-m">m = 3</span>
        </div>
        <input id="sl-beta-m" type="range" min="0" max="20" step="1" value="3" />
      </div>
    </div>
    <div class="eq-bridge" id="beta-eq"></div>
  </div>

  $$p(\theta \mid k, m) \;=\; \frac{\hl{prior-density}{blue}{p(\theta)}\,\theta^k(1-\theta)^m}{\hl{marginal-evidence}{teal}{\int_0^1 p(u)\,u^k(1-u)^m\,du}}, \qquad \mathrm{Beta}(\alpha,\beta) \;\xrightarrow{\;k\text{ H},\;m\text{ T}\;}\; \mathrm{Beta}(\alpha + k,\; \beta + m)$$

  <div class="aha-box">
    <span class="aha-label">Pseudo-Counts, Order Invariance &amp; Cromwell&rsquo;s Rule</span>
    A $\mathrm{Beta}(\alpha, \beta)$ prior behaves just like having already observed
    $\alpha$ Heads and $\beta$ Tails before the experiment begins (with flat
    $\mathrm{Beta}(1, 1)$ adding one ghost coin of each side&mdash;click
    <strong>Laplace Sunrise (10H, 0T)</strong> to see 10 straight successes land at
    $\frac{10 + 1}{10 + 2} = \frac{11}{12} \approx 0.917$ instead of naive certainty
    $1.000$). Because multiplication commutes,
    updating one flip at a time in <em>any</em> order&mdash;<strong>H-first</strong>,
    <strong>T-first</strong>, or shuffled&mdash;must land on the exact same final
    posterior (an insight E.&nbsp;T. Jaynes links to <em>exchangeability</em> in
    <em>Probability Theory: The Logic of Science</em>). Now click <strong>Cromwell Trap</strong>:
    setting $p(\theta) = 0$ for $\theta > 0.5$ means $0 \times L(\theta) = 0$ forever!
    Even 18 Heads out of 20 flips cannot budge the posterior past 0.50. Click
    <strong>Escape (+&epsilon; floor)</strong> to restore a tiny positive floor ($\epsilon = 0.02$)
    above 0.50: evidence instantly floods into the high-likelihood region and snaps the
    posterior mean right toward 0.86. <strong>Zero Lies caveat:</strong> this smooth
    path-independence assumes conditionally i.i.d. (exchangeable) flips; if the coin&rsquo;s
    bias drifts over time, arrival order matters deeply and you need a dynamic state-space
    model (see <a href="#/topic/markov-chains-and-mixing">Markov Chains &amp; Mixing</a>).
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Sequential order invariance &amp; Cromwell&rsquo;s zero-trap (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cbu-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cbu-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cbu-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>th &lt;- seq(0.002, 0.998, length.out = 500)
upd &lt;- function(p, seq_h) { for (h in seq_h) { p &lt;- p * ifelse(h == 1, th, 1 - th); p &lt;- p / sum(p) }; p }
p0 &lt;- dbeta(th, 2, 2); p0 &lt;- p0 / sum(p0)
p_hf &lt;- upd(p0, c(rep(1, 7), rep(0, 3)))
p_tf &lt;- upd(p0, c(rep(0, 3), rep(1, 7)))
p_trap &lt;- upd(ifelse(th &lt;= 0.5, 1, 0), c(rep(1, 18), rep(0, 2)))
c(order_gap = max(abs(p_hf - p_tf)), mean_hf = round(sum(th * p_hf), 4),
  exact_beta = round(9 / 14, 4), trap_mass_gt_05 = sum(p_trap[th &gt; 0.5]))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cbu-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
th = np.linspace(0.002, 0.998, 500)
def upd(p, seq):
    for h in seq: p = p * (th if h == 1 else 1 - th); p /= p.sum()
    return p
p0 = th * (1 - th); p0 /= p0.sum()
p_hf, p_tf = upd(p0, [1]*7 + [0]*3), upd(p0, [0]*3 + [1]*7)
p_trap = upd(np.where(th &lt;= 0.5, 1.0, 0.0), [1]*18 + [0]*2)
print(f"gap={np.max(np.abs(p_hf-p_tf)):.1e} mean={th@p_hf:.4f} exact={9/14:.4f} trap_gt05={p_trap[th&gt;0.5].sum():.1f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Normal&ndash;Normal Updating: A Precision Tug-of-War on a Balance Beam</h2>
  <p>
    Switch from coin bias $\theta \in [0, 1]$ to estimating an unknown continuous mean
    $\theta \in \mathbb{R}$ from noisy Normal measurements with known observation SD
    $\sigma = 2.0$. When a Gaussian prior $\mathcal{N}(\mu_0, \sigma_0^2)$ (centered at
    $\mu_0 = 0$) meets a Gaussian sample mean $\bar{x}$, multiplying two downward parabolas
    in the log-scale produces another exact parabola&mdash;so the posterior stays cleanly Normal!
  </p>
  <p>
    The secret variable that makes the algebra effortless is <strong>precision</strong>
    ($\tau = 1 / \sigma^2$, the reciprocal variance). Drag the prior SD $\sigma_0$, sample
    mean $\bar{x}$, and sample size $n$ below to watch the two precisions <em>add directly</em>
    and tug the posterior fulcrum across the balance beam from
    <a href="#/topic/expectation-balance-beam">Random Variables as Mass &amp; Expectation as a Balance Beam</a>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Normal&ndash;Normal Conjugate Update &mdash; Precision Adds Directly</span>
      <div class="viz-presets" role="group" aria-label="Normal-Normal precision presets">
        <button type="button" class="pill norm-preset" data-s0="1.2" data-x="3.0" data-n="4">Balanced (n=4)</button>
        <button type="button" class="pill norm-preset" data-s0="0.5" data-x="3.0" data-n="2">Strong Prior (n=2)</button>
        <button type="button" class="pill norm-preset" data-s0="1.2" data-x="3.0" data-n="40">Data Overwhelms (n=40)</button>
        <button type="button" class="pill norm-preset" data-s0="5.0" data-x="3.0" data-n="4">Vague Prior (&sigma;&#8320;=5)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-normal" class="viz-canvas" style="height: 325px;"
        aria-label="Dual panel showing Normal prior, sampling likelihood centered at x-bar, and narrower posterior with 95% credible interval on the left, paired with an additive precision stacked bar and a precision-weighted balance beam diagram on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="prior-precision"><span class="swatch" id="sw-norm-prior" style="height:2px;border-top:2px dashed;background:none;"></span>Prior $\mathcal{N}(0, \sigma_0^2)$ / $\tau_0$</span>
        <span class="legend-item" data-hl="data-precision"><span class="swatch" id="sw-norm-lik" style="height:2px;border-top:2px dotted;background:none;"></span>Likelihood ($\sigma = 2$) / $\tau_{\mathrm{data}}$</span>
        <span class="legend-item" data-hl="posterior-fulcrum"><span class="swatch" id="sw-norm-post"></span>Posterior $\mathcal{N}(\mu_n, \sigma_n^2)$ &amp; 95% CI</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="norm-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="prior-precision">
        <div class="control-label">
          <span>Prior SD $\sigma_0$ (small = stubborn)</span>
          <span class="control-val" id="val-norm-s0">&sigma;&#8320; = 1.2</span>
        </div>
        <input id="sl-norm-s0" type="range" min="0.4" max="5.0" step="0.1" value="1.2" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Observed sample mean $\bar{x}$</span>
          <span class="control-val" id="val-norm-xbar">x&#772; = 3.0</span>
        </div>
        <input id="sl-norm-xbar" type="range" min="-3.0" max="5.0" step="0.1" value="3.0" />
      </div>
      <div class="control-item" data-hl="data-precision">
        <div class="control-label">
          <span>Sample size $n$ (data weight)</span>
          <span class="control-val" id="val-norm-n">n = 4</span>
        </div>
        <input id="sl-norm-n" type="range" min="1" max="50" step="1" value="4" />
      </div>
    </div>
    <div class="eq-bridge" id="norm-eq"></div>
  </div>

  $$\tau_n \;=\; \hl{prior-precision}{blue}{\underbrace{\frac{1}{\sigma_0^2}}_{\tau_0}} + \hl{data-precision}{amber}{\underbrace{\frac{n}{\sigma^2}}_{\tau_{\mathrm{data}}}}, \qquad \hl{posterior-fulcrum}{teal}{\mu_n} \;=\; \frac{\tau_0\,\mu_0 + \tau_{\mathrm{data}}\,\bar{x}}{\tau_0 + \tau_{\mathrm{data}}}, \qquad \sigma_n \;=\; \frac{1}{\sqrt{\tau_n}}$$

  <div class="aha-box">
    <span class="aha-label">Shrinkage Toward the Prior &amp; The Inevitable Data Takeover</span>
    The posterior mean $\mu_n$ is simply the <strong>center of mass</strong> between your
    prior mean $\mu_0$ (weight $\tau_0$) and the sample mean $\bar{x}$ (weight
    $\tau_{\mathrm{data}} = n/\sigma^2$). Notice the exact same $4\times$ square-root tax
    from <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>:
    quadrupling $n$ adds $4\times$ more precision and shrinks posterior $\mathrm{SD}$ roughly
    in half once data dominates. Even better, because $\tau_n > \max(\tau_0, \tau_{\mathrm{data}})$,
    the posterior curve is always <em>narrower</em> than both the prior and the likelihood
    separately! Watch the link to frequentist inference in
    <a href="#/topic/interval-rainstorms-and-shuffles">Uncertainty in Estimates: Interval Rainstorms &amp; Permutation Shuffles</a>:
    as $\sigma_0 \to \infty$ (vague prior), $\mu_n \to \bar{x}$ and the Bayesian 95% credible
    interval merges onto $\bar{x} \pm 1.96\,\sigma/\sqrt{n}$. <strong>Zero Lies caveat:</strong>
    when both $\mu$ and $\sigma$ are unknown, or when real data has heavy tails (like Cauchy
    outliers), the neat Gaussian posterior gives way to heavier-tailed $t$ posteriors or
    sampling methods such as MCMC.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Normal&ndash;Normal precision addition &amp; 95% credible interval (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cbu-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cbu-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cbu-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>mu0 &lt;- 0.0; s0 &lt;- 1.2; xbar &lt;- 3.0; sigma &lt;- 2.0; n &lt;- 4
tau0 &lt;- 1 / s0^2; tau_d &lt;- n / sigma^2
tau_n &lt;- tau0 + tau_d
mu_n &lt;- (tau0 * mu0 + tau_d * xbar) / tau_n
s_n  &lt;- 1 / sqrt(tau_n)
ci95 &lt;- mu_n + c(-1, 1) * 1.96 * s_n
c(w_data = round(tau_d / tau_n, 3), mu_n = round(mu_n, 3),
  s_n = round(s_n, 3), lo = round(ci95[1], 3), hi = round(ci95[2], 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cbu-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
mu0, s0, xbar, sigma, n = 0.0, 1.2, 3.0, 2.0, 4
tau0, tau_d = 1.0 / s0**2, n / sigma**2
tau_n = tau0 + tau_d
mu_n  = (tau0 * mu0 + tau_d * xbar) / tau_n
s_n   = 1.0 / np.sqrt(tau_n)
lo, hi = mu_n - 1.96 * s_n, mu_n + 1.96 * s_n
print(f"w_data={tau_d/tau_n:.3f} mu_n={mu_n:.3f} s_n={s_n:.3f} CI=[{lo:.3f}, {hi:.3f}]")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Jaynes&rsquo; $1/\sigma$ Scale-Invariance Prior vs. Flat-Prior Warp</h2>
  <p>
    &ldquo;I have no idea what the noise scale $\sigma$ is&mdash;let&rsquo;s just use a
    <em>flat</em> prior!&rdquo; That sounds harmless until you ask: <strong>flat in which
    units?</strong> A flat prior on standard deviation $\sigma$ puts over half of its
    probability mass in the single largest doubling octave $[2, 4]$ and almost none in
    $[0.25, 0.5]$! Worse, if your colleague writes the exact same problem in terms of
    log-scale $\phi = \log \sigma$ or variance $v = \sigma^2$, a flat prior in $\sigma$
    warps wildly into a steep cliff.
  </p>
  <p>
    In <em>Probability Theory: The Logic of Science</em> (Ch.&nbsp;12), E.&nbsp;T. Jaynes
    applies <strong>transformation-group invariance</strong>: if two analysts who measure
    length in meters versus centimeters share the same state of ignorance about $\sigma$,
    their priors must share the same functional form. That uniquely forces the
    <strong>Jeffreys / Jaynes scale prior</strong> $p(\sigma) \propto 1/\sigma$. Toggle the
    coordinate views on the right panel to see flat-in-$\sigma$ warp while $1/\sigma$ stays
    perfectly honest across scales:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Scale Invariance &mdash; Jaynes&rsquo; $1/\sigma$ vs. Flat Prior Warp</span>
      <div class="viz-presets" role="group" aria-label="Reparameterization and rescaling views">
        <button type="button" class="pill inv-mode" data-mode="log" aria-pressed="true">Log-scale $\phi = \log\sigma$</button>
        <button type="button" class="pill inv-mode" data-mode="var" aria-pressed="false">Variance $v = \sigma^2$</button>
        <button type="button" class="pill inv-mode" data-mode="rescale" aria-pressed="false">Unit Rescale $\sigma' = c\sigma$</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-invariance" class="viz-canvas" style="height: 325px;"
        aria-label="Dual panel comparing Jaynes 1/sigma scale-invariant prior against a flat prior over sigma with doubling octaves shaded on the left, and their Jacobian-transformed densities in log-sigma, variance v = sigma squared, or unit-rescaled coordinates on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="scale-prior"><span class="swatch" id="sw-inv-jaynes"></span>Jaynes scale prior $p(\sigma) \propto 1/\sigma$</span>
        <span class="legend-item" data-hl="jacobian-factor"><span class="swatch" id="sw-inv-flat" style="height:2px;border-top:2px dashed;background:none;"></span>Flat prior in $\sigma$ (warps under transform!)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="inv-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Upper cutoff $\sigma_{\max}$ ($\sigma_{\min} = 0.25$)</span>
          <span class="control-val" id="val-inv-max">&sigma;&#8344;&#8336;&#8339; = 4.0</span>
        </div>
        <input id="sl-inv-max" type="range" min="2.0" max="8.0" step="0.5" value="4.0" />
      </div>
      <div class="control-item" id="ctrl-inv-c">
        <div class="control-label">
          <span>Unit scale factor $c$ ($\sigma' = c\,\sigma$)</span>
          <span class="control-val" id="val-inv-c">c = 1.0&times;</span>
        </div>
        <input id="sl-inv-c" type="range" min="0.5" max="3.0" step="0.1" value="1.0" />
      </div>
    </div>
    <div class="eq-bridge" id="inv-eq"></div>
  </div>

  $$p_Y(y) \;=\; p_\Sigma\bigl(\sigma(y)\bigr)\hl{jacobian-factor}{amber}{\left|\frac{d\sigma}{dy}\right|} \quad\Longrightarrow\quad \hl{scale-prior}{teal}{p(\sigma) \propto \frac{1}{\sigma}} \;\longleftrightarrow\; p(\log \sigma) = \text{const} \;\longleftrightarrow\; p(\sigma^2) \propto \frac{1}{\sigma^2}$$

  <div class="aha-box">
    <span class="aha-label">Uniform on One Axis Means Warped on Another</span>
    Because probability mass must stay conserved inside stretched or squashed rubber bands
    (the Jacobian factor $|d\sigma/dy|$ we visualize directly in
    <a href="#/topic/transformations-and-jacobians">Transformations &amp; Jacobians</a>),
    <strong>Flat in $\sigma$</strong> behaves aggressively: on $[0.25, 4.0]$ it drops only
    6.7% of its mass in the bottom octave $[0.25, 0.5]$ and stacks 53.3% in $[2, 4]$&mdash;and
    on the $\phi = \log \sigma$ axis it explodes as $e^\phi$! By contrast, Jaynes&rsquo;
    $1/\sigma$ assigns exactly <strong>25% to every single doubling octave</strong>,
    turns into a perfectly flat rectangle on $\log \sigma$, and keeps the exact same
    reciprocal shape $1/v$ on variance $v = \sigma^2$ (while a flat prior on variance $v$
    would warp back into $p(\sigma) \propto 2\sigma$, favoring huge noise even more!).
    <strong>Zero Lies caveat:</strong> on the unbounded half-line $(0, \infty)$,
    $\int_0^\infty (1/\sigma)\,d\sigma = \infty$, so $1/\sigma$ is an <em>improper</em>
    prior. It yields a completely proper posterior once you have enough data (e.g., $n \ge 2$
    for Normal variance), or you can bound it inside $[\sigma_{\min}, \sigma_{\max}]$ as
    above when comparing models via marginal likelihood.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify octave invariance of $1/\sigma$ vs. flat-in-$\sigma$ warp (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cbu-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cbu-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cbu-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>s_min &lt;- 0.25; s_max &lt;- 4.0; edges &lt;- c(0.25, 0.5, 1.0, 2.0, 4.0)
p_j &lt;- diff(log(edges)) / log(s_max / s_min)          # Jaynes 1/sigma octave mass
p_f &lt;- diff(edges) / (s_max - s_min)                  # Flat-in-sigma octave mass
phi &lt;- seq(log(s_min), log(s_max), length.out = 5)
# Density in phi = log(sigma): 1/sigma is constant; flat warps like exp(phi)
dphi_j &lt;- rep(1 / log(s_max / s_min), length(phi))
dphi_f &lt;- exp(phi) / (s_max - s_min)
list(jaynes_oct = round(p_j, 3), flat_oct = round(p_f, 3),
     dphi_j = round(dphi_j, 3), dphi_f = round(dphi_f, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cbu-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
s_min, s_max = 0.25, 4.0; edges = np.array([0.25, 0.5, 1.0, 2.0, 4.0])
p_j = np.diff(np.log(edges)) / np.log(s_max / s_min)  # Jaynes 1/sigma octave mass
p_f = np.diff(edges) / (s_max - s_min)                # Flat-in-sigma octave mass
phi = np.linspace(np.log(s_min), np.log(s_max), 5)
dphi_j = np.full_like(phi, 1.0 / np.log(s_max / s_min))
dphi_f = np.exp(phi) / (s_max - s_min)
print("jaynes:", np.round(p_j, 3), "flat:", np.round(p_f, 3), "dphi_f:", np.round(dphi_f, 3))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-answer="c">
    <p class="quiz-q">
      1. You start with a prior density that sets $p(\theta) = 0$ for all $\theta > 0.5$,
      and then observe <strong>18 Heads and 2 Tails</strong>. What happens if you update
      with Bayes&rsquo; rule in H-first order versus T-first order?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        H-first order escapes past 0.50 because the early Heads push the posterior upward before any Tails arrive.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Both orders smoothly move the posterior peak to $\hat{\theta} = 0.90$ once all 20 flips are observed.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Both orders yield the exact same trapped posterior with zero probability above 0.50, because multiplying a zero prior by any finite likelihood always gives zero.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      2. Analyst A puts a <strong>flat prior on $\sigma$</strong> over $[0.25, 4.0]$,
      while Analyst B puts <strong>Jaynes&rsquo; scale prior $p(\sigma) \propto 1/\sigma$</strong>
      over the same range. When both transform to log-scale $\phi = \log \sigma$, what do
      their priors look like?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Both stay completely flat on $\phi = \log \sigma$, because taking a logarithm never changes probability density shapes.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Analyst B&rsquo;s $1/\sigma$ becomes completely flat (equal weight per doubling octave), while Analyst A&rsquo;s flat-in-$\sigma$ warps into an exponential cliff $p(\phi) \propto e^\phi$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Analyst A&rsquo;s flat-in-$\sigma$ stays flat on $\phi$, while Analyst B&rsquo;s $1/\sigma$ collapses to a spike near $\sigma = 4.0$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
