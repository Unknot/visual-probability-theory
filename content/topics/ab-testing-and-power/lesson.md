<section class="prose">
  <h2><span class="sec-num">01</span>Two Overlapping Bells &amp; a Decision Gate: $\alpha$, $\beta$, and the 4&times; MDE Tax</h2>
  <p>
    Every A/B test asks a deceptively simple question: after splitting users into Control
    ($n$ observations, mean $\mu_0$) and Treatment ($n$ observations, mean $\mu_1$, shared
    per-observation spread $\sigma$), does the observed lift
    $\widehat{\Delta} = \bar{X}_1 - \bar{X}_0$ clear a random-noise threshold? By
    <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>,
    the sample difference forms a sharp bell of standard error
    $\mathrm{SE} = \sigma\sqrt{2/n}$&mdash;and just like the classification boundary in
    <a href="#/topic/regression-odds-and-roc">Probability Meets Decisions: Regression, Odds &amp; Classification</a>,
    your decision rule is a vertical <strong>gate</strong> dropped between two overlapping bells.
  </p>
  <p>
    Working in standardized units ($\sigma = 1$, so $\delta = (\mu_1 - \mu_0)/\sigma$ is the
    minimum detectable effect size in standard deviations; for a conversion rate $p$, simply
    plug in $\sigma = \sqrt{p(1 - p)}$), drag the <strong>vertical decision gate $\pm c$
    directly on the left canvas</strong>&mdash;or move the sliders for $\delta$, $n$, and
    $\alpha$&mdash;and watch Type I error ($\alpha$), Type II error ($\beta$), and statistical
    power ($1 - \beta$) breathe together:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Dual $H_0 / H_1$ Sampling Bells &amp; 4&times; MDE Sample-Size Curve</span>
      <div class="viz-presets" role="group" aria-label="A/B power presets">
        <button type="button" class="pill ab1-preset" data-preset="standard" aria-pressed="true">Standard 80% Power</button>
        <button type="button" class="pill ab1-preset" data-preset="underpowered" aria-pressed="false">Underpowered Trap</button>
        <button type="button" class="pill ab1-preset" data-preset="highstakes" aria-pressed="false">High-Stakes (&alpha;=0.01)</button>
        <button type="button" class="pill ab1-preset" data-preset="tiny" aria-pressed="false">Tiny Lift (&delta;=0.10)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ab-power" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel A/B testing power visualization showing overlapping H0 and H1 sampling bells with a draggable vertical decision gate shading alpha, beta, and power on the left, paired with the required sample size curve demonstrating the 4x MDE tax on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-ab1-h0"></span>Null bell $H_0$ ($\delta = 0$)</span>
        <span class="legend-item"><span class="swatch" id="sw-ab1-h1"></span>Alt bell $H_1$ ($\delta > 0$)</span>
        <span class="legend-item" data-hl="decision-gate"><span class="swatch" id="sw-ab1-alpha"></span>Type I error $\alpha$</span>
        <span class="legend-item"><span class="swatch" id="sw-ab1-beta"></span>Type II error $\beta$</span>
        <span class="legend-item" data-hl="stat-power"><span class="swatch" id="sw-ab1-power"></span>Power $1 - \beta$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ab1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="mde-tax">
        <div class="control-label">
          <span>Effect size / MDE $\delta$ (in $\sigma$ units)</span>
          <span class="control-val" id="val-ab1-delta">0.20</span>
        </div>
        <input id="sl-ab1-delta" type="range" min="0.06" max="0.60" step="0.01" value="0.20" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Sample size $n$ per arm</span>
          <span class="control-val" id="val-ab1-n">393</span>
        </div>
        <input id="sl-ab1-n" type="range" min="20" max="2000" step="1" value="393" />
      </div>
      <div class="control-item" data-hl="decision-gate">
        <div class="control-label">
          <span>Significance threshold $\alpha$ (two-sided)</span>
          <span class="control-val" id="val-ab1-alpha">0.050</span>
        </div>
        <input id="sl-ab1-alpha" type="range" min="0.005" max="0.200" step="0.001" value="0.050" />
      </div>
    </div>
    <div class="eq-bridge" id="ab1-eq"></div>
  </div>

  $$\begin{aligned}
    \mathrm{SE} &= \sigma\sqrt{\frac{2}{n}}, \qquad c = \hl{decision-gate}{crimson}{z_{1-\alpha/2}\,\mathrm{SE}}, \\
    \hl{stat-power}{teal}{1 - \beta} &= 1 - \Phi\!\left(z_{1-\alpha/2} - \frac{\delta}{\mathrm{SE}}\right) + \Phi\!\left(-z_{1-\alpha/2} - \frac{\delta}{\mathrm{SE}}\right), \\
    n &\approx \frac{2\sigma^2\left(z_{1-\alpha/2} + z_{1-\beta}\right)^2}{\hl{mde-tax}{blue}{\delta^2}}
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">The 4&times; MDE Tax &amp; Statistical vs. Causal Validity</span>
    Because standard error shrinks only as $1/\sqrt{n}$, the required sample size explodes as
    $1/\delta^2$. At $\alpha = 0.05$ and 80% power, detecting $\delta = 0.20$ needs
    <strong>393 users per arm</strong> (exact power 0.801), whereas halving the lift to
    $\delta = 0.10$ demands <strong>1,570 users per arm</strong>&mdash;a ratio of
    <strong>3.99&times;</strong> (the 4&times; MDE tax!). Cutting $\alpha$ to 0.01
    (<strong>High-Stakes</strong>) widens the decision gate and pushes the 80%-power
    requirement up to <strong>584 per arm</strong>. At the <strong>Underpowered Trap</strong>
    ($n = 64$, $\delta = 0.20$), power collapses to <strong>20.5%</strong>&mdash;meaning
    four out of five real improvements vanish into the $\beta$ corridor.
    <strong>Zero Lies caveat:</strong> power calculations assume clean randomization,
    independent units (no cluster spillovers or network interference), and known variance
    $\sigma$. If assignment is confounded by user behavior or sample-ratio mismatch, no
    amount of power fixes the bias&mdash;that requires the causal structure explored in
    <a href="#/topic/causal-dags-confounding">Causal DAGs, Backdoors &amp; do-Calculus</a>
    (where $\mathrm{do}(X)$ separates intervention from correlation), while smaller $n$ calls
    for exact $t$-tails rather than the Gaussian $z$ approximation.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Two-sided A/B power &amp; the 4&times; MDE sample-size tax (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ab-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ab-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ab-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>z_a &lt;- qnorm(1 - 0.05 / 2); z_b &lt;- qnorm(0.80)
pwr &lt;- function(d, n, zc = z_a) { se &lt;- sqrt(2 / n); 1 - pnorm(zc - d / se) + pnorm(-zc - d / se) }
n80 &lt;- function(d, zc = z_a) ceiling(2 * (zc + z_b)^2 / d^2)
c(n_d20 = n80(0.20), n_d10 = n80(0.10), ratio = round(n80(0.10) / n80(0.20), 2),
  pwr_64 = round(pwr(0.20, 64), 3), pwr_393 = round(pwr(0.20, 393), 3),
  pwr_a01 = round(pwr(0.20, 584, qnorm(0.995)), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ab-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
Phi = lambda x: 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))
z_a, z_b = 1.959964, 0.841621
pwr = lambda d, n, zc=z_a: 1 - Phi(zc - d / math.sqrt(2 / n)) + Phi(-zc - d / math.sqrt(2 / n))
n80 = lambda d, zc=z_a: math.ceil(2 * (zc + z_b)**2 / d**2)
print(dict(n_d20=n80(0.20), n_d10=n80(0.10), ratio=round(n80(0.10) / n80(0.20), 2),
           pwr_64=round(pwr(0.20, 64), 3), pwr_393=round(pwr(0.20, 393), 3),
           pwr_a01=round(pwr(0.20, 584, 2.575829), 3)))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>The Winner&rsquo;s Curse: Type-M (Magnitude) &amp; Type-S (Sign) Exaggeration</h2>
  <p>
    Most product teams think low power is merely wasteful: &ldquo;we might miss a real lift,
    but if we <em>do</em> hit $p < 0.05$, at least we found a big winner!&rdquo; That
    comforting thought hides a brutal conditioning trap&mdash;the same selection distortion
    behind optimistic intervals in
    <a href="#/topic/interval-rainstorms-and-shuffles">Uncertainty in Estimates: Interval Rainstorms &amp; Permutation Shuffles</a>.
  </p>
  <p>
    Think of the decision gate $\pm c$ as a rigid height bar placed far out in the tails of
    an underpowered $H_1$ bell. The <em>only</em> experiments allowed to celebrate and ship
    are the lucky draws whose random noise pushed $|\widehat{\Delta}|$ past the bar!
    Switch between <strong>Tiny Effect (6%)</strong>, <strong>Low Power (12%)</strong>,
    <strong>Underpowered (30%)</strong>, and <strong>Well-Powered (80%)</strong> below to
    watch 1,000 simulated A/B tests slam into the gate:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Winner&rsquo;s Curse &mdash; Monte Carlo Type-M Exaggeration &amp; Type-S Sign Flips</span>
      <div class="viz-presets" role="group" aria-label="Winner's curse power presets">
        <button type="button" class="pill ab2-preset" data-preset="tiny" aria-pressed="true">Tiny Effect (6%)</button>
        <button type="button" class="pill ab2-preset" data-preset="low" aria-pressed="false">Low Power (12%)</button>
        <button type="button" class="pill ab2-preset" data-preset="under" aria-pressed="false">Underpowered (30%)</button>
        <button type="button" class="pill ab2-preset" data-preset="well" aria-pressed="false">Well-Powered (80%)</button>
        <button type="button" class="pill" id="btn-ab2-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ab-winner" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel Winner's Curse simulation showing 1000 A/B test estimates with right-sign significant wins in amber and wrong-sign Type-S flips in crimson on the left, paired with analytic Type-M magnitude exaggeration and Type-S sign-flip curves against statistical power on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-ab2-all"></span>All 1,000 runs (filtered out)</span>
        <span class="legend-item" data-hl="type-m-ratio"><span class="swatch" id="sw-ab2-win"></span>Significant right-sign win</span>
        <span class="legend-item" data-hl="type-s-error"><span class="swatch" id="sw-ab2-flip"></span>Type-S wrong-sign flip</span>
        <span class="legend-item"><span class="swatch" id="sw-ab2-true"></span>True lift $\delta$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ab2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>True lift $\delta$ (in $\sigma$ units)</span>
          <span class="control-val" id="val-ab2-delta">0.08</span>
        </div>
        <input id="sl-ab2-delta" type="range" min="0.04" max="0.50" step="0.01" value="0.08" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Sample size $n$ per arm</span>
          <span class="control-val" id="val-ab2-n">40</span>
        </div>
        <input id="sl-ab2-n" type="range" min="20" max="600" step="5" value="40" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Gate threshold $\alpha$ (two-sided)</span>
          <span class="control-val" id="val-ab2-alpha">0.050</span>
        </div>
        <input id="sl-ab2-alpha" type="range" min="0.005" max="0.100" step="0.005" value="0.050" />
      </div>
    </div>
    <div class="eq-bridge" id="ab2-eq"></div>
  </div>

  $$\mathrm{Type\text{-}M} = \hl{type-m-ratio}{amber}{\frac{\mathbb{E}\!\left[|\widehat{\Delta}| \;\middle|\; |\widehat{\Delta}| \ge c\right]}{|\delta|}}, \qquad \mathrm{Type\text{-}S} = \hl{type-s-error}{crimson}{\mathbb{P}\!\left(\widehat{\Delta} < 0 \;\middle|\; |\widehat{\Delta}| \ge c,\; \delta > 0\right)}$$

  <div class="aha-box">
    <span class="aha-label">Clearing a High Gate Rewards Extreme Noise</span>
    When true lift is tiny ($\delta = 0.08$, $n = 40$, power <strong>6.5%</strong>), the
    significance gate sits at $\pm c = \pm 0.438$&mdash;more than five times the true effect!
    Any test that clears it reports an average magnitude of <strong>0.530</strong>: an
    exact <strong>Type-M exaggeration ratio of 6.63&times;</strong>, and nearly one in six
    declared &ldquo;winners&rdquo; (<strong>15.8% Type-S error</strong>) actually points in
    the <em>wrong direction</em>! At <strong>Low Power (12%)</strong>
    ($\delta = 0.15, n = 50$), Type-M is still <strong>3.25&times;</strong> with
    <strong>2.9%</strong> sign flips; at <strong>Underpowered (30%)</strong>, Type-M is
    <strong>1.83&times;</strong>. Only when you reach <strong>Well-Powered (80%)</strong>
    ($\delta = 0.20, n = 393$) does the Winner&rsquo;s Curse shrink to a benign
    <strong>1.12&times;</strong> with 0.00% sign flips.
    <strong>Zero Lies caveat:</strong> this distortion hits <em>even with zero $p$-hacking
    and honest pre-registered sample sizes</em> whenever you condition on $p < \alpha$ in
    a low-power regime (Gelman &amp; Carlin, 2014). Shrinking noisy estimates toward a
    sensible prior via <a href="#/topic/bayesian-decision-theory">Bayesian Decision Theory: Posterior Beliefs Meet Loss</a>
    directly counteracts Winner&rsquo;s Curse exaggeration by pricing expected loss over the
    entire posterior instead of reacting to a binary gate.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Monte Carlo Winner&rsquo;s Curse: Type-M &amp; Type-S at 6.5% power (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ab-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ab-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ab-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); M &lt;- 10000; d &lt;- 0.08; se &lt;- sqrt(2 / 40); c_val &lt;- qnorm(0.975) * se
est &lt;- rnorm(M, mean = d, sd = se); sig &lt;- abs(est) &gt;= c_val
c(power = round(mean(sig), 3),
  type_M = round(mean(abs(est[sig])) / d, 2),
  type_S_pct = round(100 * mean(est[sig] &lt; 0), 1),
  mean_win = round(mean(abs(est[sig])), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ab-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); M, d, se = 10000, 0.08, np.sqrt(2 / 40)
est = rng.normal(d, se, size=M); sig = np.abs(est) &gt;= 1.959964 * se
print(dict(power=round(float(sig.mean()), 3),
           type_M=round(float(np.abs(est[sig]).mean() / d), 2),
           type_S_pct=round(float(100 * (est[sig] &lt; 0).mean()), 1),
           mean_win=round(float(np.abs(est[sig]).mean()), 3)))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Optional Stopping: Why Peeking Breaks $\alpha$ While Bayes Factors Stay Invariant</h2>
  <p>
    Now imagine a live dashboard refreshing after every new pair of users ($n = 1, \dots, 200$,
    pair difference $D_i = X_i - Y_i \sim \mathcal{N}(\delta, 2)$). Temptation strikes:
    &ldquo;Let&rsquo;s peek after each user and ship as soon as $p < 0.05$!&rdquo;
    In frequentist testing, that promise of $\alpha = 0.05$ applies <em>only</em> to a
    single fixed sample size chosen before data arrive. Every peek grants another lottery
    ticket&mdash;the exact sequential cousin of the multi-test inflation previewed in
    <a href="#/topic/multiple-testing-fdr">Multiple Testing, p-Hacking &amp; False Discovery Rate</a>.
  </p>
  <p>
    By contrast, E. T. Jaynes (<em>Probability Theory</em>) and David MacKay
    (<em>ITILA</em>) emphasize the <strong>Likelihood Principle</strong> from
    <a href="#/topic/likelihood-and-surprise">Turning Probability Backwards: Likelihood, Surprise &amp; Information</a>:
    once the data $D_{1:n}$ are in hand, the evidence comparing $H_1: \delta \sim \mathcal{N}(0, \tau^2)$
    against $H_0: \delta = 0$ is captured by the exact Bayes factor $\mathrm{BF}_{10}(n)$
    (or additive decibels $10\log_{10}\mathrm{BF}_{10}$). Press <strong>Play</strong> on
    <strong>Pure Null ($H_0$)</strong> and watch the running $p$-value dive below 0.05 six
    separate times while $\mathrm{BF}_{10}$ refuses to panic&mdash;then switch to
    <strong>Wide Prior Trap</strong> to see our Zero Lies caveat in action:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Sequential Peeking &mdash; Running $p$-Value vs. Invariant Bayes Factor $\mathrm{BF}_{10}$</span>
      <div class="viz-presets" role="group" aria-label="Sequential peeking presets and playback controls">
        <button type="button" class="pill ab3-preset" data-preset="null" aria-pressed="true">Pure Null ($H_0$)</button>
        <button type="button" class="pill ab3-preset" data-preset="small" aria-pressed="false">Small Lift ($H_1$)</button>
        <button type="button" class="pill ab3-preset" data-preset="clear" aria-pressed="false">Clear Lift ($H_1$)</button>
        <button type="button" class="pill ab3-preset" data-preset="wideprior" aria-pressed="false">Wide Prior Trap</button>
        <button type="button" class="pill" id="btn-ab3-play" aria-pressed="false">Play</button>
        <button type="button" class="pill" id="btn-ab3-step">Step +10</button>
        <button type="button" class="pill" id="btn-ab3-reset">Reset</button>
        <button type="button" class="pill" id="btn-ab3-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ab-peek" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel sequential peeking trace from n equals 1 to 200 pairs showing the running frequentist p-value repeatedly crossing the 0.05 line on the left, paired with the running invariant Bayes Factor BF_10 in decibels and its prior-sensitivity threshold on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-ab3-p"></span>Running $p$-value</span>
        <span class="legend-item"><span class="swatch" id="sw-ab3-alpha"></span>$\alpha = 0.05$ gate</span>
        <span class="legend-item"><span class="swatch" id="sw-ab3-hit"></span>False-alarm crossing</span>
        <span class="legend-item" data-hl="ville-bound"><span class="swatch" id="sw-ab3-bf"></span>Evidence $10\log_{10}\mathrm{BF}_{10}$ (dB)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ab3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Inspect pair count $n$ (stream 1&ndash;200)</span>
          <span class="control-val" id="val-ab3-n">n = 200</span>
        </div>
        <input id="sl-ab3-n" type="range" min="5" max="200" step="1" value="200" />
      </div>
      <div class="control-item" data-hl="occam-penalty">
        <div class="control-label">
          <span>Alternative prior scale $\tau$ (Occam penalty!)</span>
          <span class="control-val" id="val-ab3-tau">0.50</span>
        </div>
        <input id="sl-ab3-tau" type="range" min="0.15" max="2.50" step="0.05" value="0.50" />
      </div>
    </div>
    <div class="eq-bridge" id="ab3-eq"></div>
  </div>

  $$\begin{aligned}
    \mathrm{BF}_{10}(n) &= \hl{occam-penalty}{purple}{\sqrt{\frac{s_n^2}{s_n^2 + \tau^2}}}\,\exp\!\left(\frac{\bar{D}_n^2}{2 s_n^2}\cdot\frac{\tau^2}{s_n^2 + \tau^2}\right), \qquad s_n^2 = \frac{2}{n}, \\
    E_{\mathrm{dB}}(n) &= 10\log_{10}\mathrm{BF}_{10}(n), \qquad \hl{ville-bound}{teal}{\mathbb{P}_{H_0}\!\left(\sup_{n \ge 1} \mathrm{BF}_{10}(n) \ge K\right) \le \frac{1}{K}}
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">Peeking Inflates $\alpha$ to 38.3%; $\mathrm{BF}_{10}$ Obeys the Likelihood Principle</span>
    On the default <strong>Pure Null ($H_0$)</strong> stream, $\delta = 0$ yet continuous
    peeking crosses $p < 0.05$ <strong>six times</strong> (peaking at $|Z| = 2.37$,
    $p = 0.018$ around $n = 72$, where $\mathrm{BF}_{10} = 3.92$ or $+5.9\text{ dB}$). Wait
    until $n = 200$ and the mirage dissolves: $p = 0.352$ and $\mathrm{BF}_{10} = 0.30$
    ($-5.3\text{ dB}$, supporting $H_0$ by more than 3-to-1!). Across 2,000 null streams,
    fixed-horizon $n = 200$ rejects 5.2% of the time, whereas peeking across $n = 5\text{–}200$
    fires a false alarm <strong>38.3% of the time</strong>! By contrast, stopping whenever
    $\mathrm{BF}_{10} \ge 10$ ($+10\text{ dB}$) fires only <strong>5.3%</strong> of the
    time&mdash;strictly bounded below $1/10 = 10\%$ forever by Ville&rsquo;s inequality,
    because the stopping rule cancels out of the likelihood ratio.
    <strong>Zero Lies caveat (prior-width sensitivity):</strong> Bayes factors are <em>not</em>
    magic free lunches&mdash;they depend directly on the prior width $\tau$ via MacKay&rsquo;s
    Bayesian Occam factor $\sqrt{s_n^2 / (s_n^2 + \tau^2)}$. Drag $\tau$ up on the
    <strong>Wide Prior Trap</strong> preset (the Jeffreys&ndash;Lindley paradox): at
    $z = 2.30$ ($n = 100$, $p = 0.0214$), tightening $\tau = 0.25$ yields
    $\mathrm{BF}_{10} = 3.65$ ($+5.6\text{ dB}$), $\tau = 1.00$ drops to $1.87$, and a sloppy
    diffuse prior $\tau = 5.00$ actually <em>supports $H_0$</em> at $\mathrm{BF}_{10} = 0.40$
    ($-4.0\text{ dB}$)! Always calibrate $\tau$ to domain-plausible lifts rather than
    defaulting blindly to huge values.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Peeking false positives vs. Bayes factor BF₁₀ over 500 null runs (9 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ab-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ab-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ab-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); M &lt;- 500; N &lt;- 200; tau &lt;- 0.50; ns &lt;- 1:N; s2 &lt;- 2 / ns; zc &lt;- qnorm(0.975)
fp_fix &lt;- 0; fp_peek &lt;- 0; bf_hit &lt;- 0
for (m in 1:M) {
  dm &lt;- cumsum(rnorm(N, 0, sqrt(2))) / ns; z &lt;- abs(dm) / sqrt(s2)
  lbf &lt;- 0.5 * log(s2 / (s2 + tau^2)) + (dm^2 / (2 * s2)) * (tau^2 / (s2 + tau^2))
  fp_fix &lt;- fp_fix + (z[N] &gt; zc); fp_peek &lt;- fp_peek + any(z[5:N] &gt; zc)
  bf_hit &lt;- bf_hit + any(lbf[5:N] &gt;= log(10))
}
c(fixed_fp = round(fp_fix / M, 3), peek_fp = round(fp_peek / M, 3), bf10_hit = round(bf_hit / M, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ab-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); M, N, tau = 500, 200, 0.50
ns = np.arange(1, N + 1); s2 = 2.0 / ns
dm = np.cumsum(rng.normal(0, np.sqrt(2), size=(M, N)), axis=1) / ns
z = np.abs(dm) / np.sqrt(s2)
lbf = 0.5 * np.log(s2 / (s2 + tau**2)) + (dm**2 / (2 * s2)) * (tau**2 / (s2 + tau**2))
print(dict(fixed_fp=round(float((z[:, -1] &gt; 1.959964).mean()), 3),
           peek_fp=round(float((z[:, 4:] &gt; 1.959964).any(axis=1).mean()), 3),
           bf10_hit=round(float((lbf[:, 4:] &gt;= np.log(10)).any(axis=1).mean()), 3)))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="ab-q1" data-answer="b">
    <p class="quiz-q">
      1. Your A/B test achieves 80% power at $\alpha = 0.05$ to detect a lift of
      $\delta = 0.20\sigma$ with 393 users per arm. Product asks to detect half that lift
      ($\delta = 0.10\sigma$) at the same $\alpha$ and power. Roughly how many users per arm
      do you now need?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Twice as many (~786 per arm), because standard error shrinks linearly with $n$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Four times as many (~1,570 per arm), because $n \propto 1/\delta^2$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The same 393 per arm as long as you keep checking $p < 0.05$ daily.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="ab-q2" data-answer="c">
    <p class="quiz-q">
      2. A team runs an honest, pre-registered experiment with only 6.5% statistical power
      ($\delta = 0.08\sigma$, $n = 40$ per arm, $\alpha = 0.05$) and celebrates when the
      result clears $p < 0.05$. What should you expect about the reported lift
      $\widehat{\Delta}$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It is unbiased and close to $0.08\sigma$ because the team did not peek or $p$-hack.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It likely underestimates the true lift because random noise dampens effects toward zero.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It is severely exaggerated (~6.6&times; larger on average) and has about a 16% chance of pointing in the wrong sign (Type-S error).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="ab-q3" data-answer="a">
    <p class="quiz-q">
      3. Why does a Bayes factor $\mathrm{BF}_{10}(n)$ resist optional stopping while a
      fixed-horizon $p$-value inflates false positives from 5% to ~38% under sequential peeking?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        By the Likelihood Principle, $\mathrm{BF}_{10}$ depends only on the realized data and prior model (stopping rules cancel out), though you must still pick a sensible prior scale $\tau$ to avoid the Jeffreys&ndash;Lindley Occam penalty.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because $\mathrm{BF}_{10}$ is completely free of assumptions and never changes when you vary the prior width $\tau$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because $p$-values ignore the sample size $n$, whereas $\mathrm{BF}_{10}$ forces the experiment to run forever.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
