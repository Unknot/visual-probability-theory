<section class="prose">
  <h2><span class="sec-num">01</span>The Cost Cradle Under a Belief Curve</h2>
  <p>
    In <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating</a>, you watched
    evidence reshape a prior into a smooth posterior belief curve $p(\theta \mid x)$. Yet a
    posterior distribution is not yet an <em>action</em>. Whether you are setting a bridge load
    limit, stocking perishable vaccines, or predicting house prices, you have to pick a single
    number $a$ while the true state $\theta$ remains uncertain.
  </p>
  <p>
    As E.&nbsp;T.&nbsp;Jaynes emphasizes (<em>Probability Theory</em>, Ch.&nbsp;13&ndash;14)
    and David MacKay echoes (<em>ITILA</em>, Ch.&nbsp;36), <strong>inference gives beliefs;
    a loss function turns beliefs into decisions</strong>. Picture a rigid, translucent
    <strong>cost cradle</strong> $L(\theta, a)$ resting underneath your belief curve, centered
    at your chosen action $a$. Wherever the belief curve drops heavy probability mass onto the
    steep walls of the cradle, you pay expected loss. Drag the action handle $a$ directly on
    the canvas&mdash;or switch the cradle shape from <strong>Squared $L_2$</strong> to
    <strong>Absolute $L_1$</strong>, <strong>0&ndash;1 Band</strong>, or
    <strong>Asymmetric Cost</strong>&mdash;and watch the bottom risk bowl pin the optimal
    action $a^*$ to a completely different summary of the exact same posterior:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Tilted Cost Cradle &mdash; Posterior Beliefs Meet Loss</span>
      <div class="viz-presets" role="group" aria-label="Posterior shape and loss cradle presets">
        <button type="button" class="pill bd1-post" data-post="gamma" aria-pressed="true">Skewed Gamma</button>
        <button type="button" class="pill bd1-post" data-post="bimodal" aria-pressed="false">Bimodal Mixture</button>
        <button type="button" class="pill bd1-post" data-post="beta" aria-pressed="false">Beta Coin</button>
        <button type="button" class="pill bd1-post" data-post="lognormal" aria-pressed="false">Log-Normal</button>
        <button type="button" class="pill bd1-loss" data-loss="l2" aria-pressed="true">Squared L2</button>
        <button type="button" class="pill bd1-loss" data-loss="l1" aria-pressed="false">Absolute L1</button>
        <button type="button" class="pill bd1-loss" data-loss="01" aria-pressed="false">0&ndash;1 Band</button>
        <button type="button" class="pill bd1-loss" data-loss="asym" aria-pressed="false">Asymmetric</button>
        <button type="button" class="pill" id="btn-bd1-snap">Snap to a*</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bd-cradle" class="viz-canvas" style="height: 430px;"
        aria-label="Two-panel vertical Bayesian decision theory visualization. The top panel displays a posterior belief density curve with a draggable action marker and translucent cost cradle overlaid, pinned to mean, median, mode, and optimal action. The bottom panel plots expected posterior loss R(a) across candidate actions, highlighting the minimum at a* and the current regret gap."></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="posterior-weight"><span class="swatch" id="sw-bd1-post"></span>Posterior $p(\theta \mid x)$</span>
        <span class="legend-item" data-hl="loss-cradle"><span class="swatch" id="sw-bd1-cradle"></span>Loss cradle $L(\theta, a)$</span>
        <span class="legend-item" data-hl="optimal-action"><span class="swatch" id="sw-bd1-opt"></span>Optimal $a^*$</span>
        <span class="legend-item"><span class="swatch" id="sw-bd1-act"></span>Your action $a$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bd1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Your action $a$ (or drag on canvas)</span>
          <span class="control-val" id="val-bd1-a">2.00</span>
        </div>
        <input id="sl-bd1-a" type="range" min="0" max="10" step="0.02" value="2.00" />
      </div>
      <div class="control-item" data-hl="loss-cradle">
        <div class="control-label">
          <span>Asymmetric ratio $c_{\mathrm{under}} / c_{\mathrm{over}}$</span>
          <span class="control-val" id="val-bd1-ratio">4.0 : 1</span>
        </div>
        <input id="sl-bd1-ratio" type="range" min="0.2" max="9.0" step="0.1" value="4.0" />
      </div>
    </div>
    <div class="eq-bridge" id="bd1-eq"></div>
  </div>

  $$\hl{optimal-action}{teal}{a^*} = \arg\min_a R(a), \qquad R(a) = \int \hl{loss-cradle}{amber}{L(\theta, a)}\,\hl{posterior-weight}{blue}{p(\theta \mid x)}\,d\theta$$

  <div class="aha-box">
    <span class="aha-label">One Posterior, Four Different &ldquo;Best&rdquo; Answers</span>
    Look at the skewed $\mathrm{Gamma}(3, 1)$ posterior (drawn from
    <a href="#/topic/distribution-stories">The Zoo Isn&rsquo;t Random</a>). Under
    <strong>Squared $L_2$</strong> loss, $R(a)$ behaves like the moment of inertia from
    <a href="#/topic/expectation-balance-beam">Random Variables as Mass &amp; Expectation as a Balance Beam</a>,
    locking $a^*$ onto the <strong>mean (3.000)</strong>. Switch to <strong>Absolute $L_1$</strong>
    and the constant left/right slopes balance equal probability mass on both sides, pinning
    $a^*$ to the <strong>median (2.674)</strong>. Under <strong>0&ndash;1 Band</strong> loss,
    you only care about landing close to $\theta$, pulling $a^*$ to the <strong>mode (2.000)</strong>.
    Now tilt the cradle with <strong>Asymmetric 4:1 Cost</strong> ($c_{\mathrm{under}} = 4$,
    $c_{\mathrm{over}} = 1$): under-predicting hurts four times more than over-predicting, so
    $a^*$ jumps all the way to the <strong>80th percentile (4.279)</strong>, dropping expected
    loss from 5.090 (mode) and 3.361 (mean) down to 2.714! <strong>Zero Lies caveat:</strong>
    switch to <strong>Bimodal Mixture</strong> ($0.6\,\mathcal{N}(2.2, 0.75^2) + 0.4\,\mathcal{N}(6.2, 1.0^2)$):
    the $L_2$ mean lands at 3.800&mdash;straight in the dead valley where density is just 0.042
    compared with 0.319 at the mode (2.200)! And a finite 0&ndash;1 band approximates the true
    MAP only as band width $\delta \to 0$; for a heavy-tailed Cauchy posterior, $L_2$ risk is
    infinite everywhere and picks no action at all.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact optimal actions under L2, L1, 0&ndash;1, and 4:1 asymmetric loss (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bd-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bd-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bd-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>th &lt;- seq(0, 20, length.out = 10001); dt &lt;- th[2] - th[1]
p &lt;- dgamma(th, shape = 3, rate = 1); p &lt;- p / sum(p * dt); cdf &lt;- cumsum(p * dt)
r_asym &lt;- function(a, cu = 4, co = 1) sum((cu * pmax(0, th - a) + co * pmax(0, a - th)) * p * dt)
a_l2 &lt;- sum(th * p * dt); a_l1 &lt;- th[which.min(abs(cdf - 0.5))]
a_01 &lt;- th[which.max(p)]; a_q80 &lt;- th[which.min(abs(cdf - 4 / 5))]
cat(sprintf("mean=%.3f med=%.3f mode=%.3f q80=%.3f\n", a_l2, a_l1, a_01, a_q80))
cat(sprintf("Asym(4:1): R(q80)=%.3f R(mean)=%.3f R(mode)=%.3f\n", r_asym(a_q80), r_asym(a_l2), r_asym(a_01)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bd-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
th = np.linspace(0, 20, 10001); dt = th[1] - th[0]
p = 0.5 * th**2 * np.exp(-th); p /= np.sum(p * dt); cdf = np.cumsum(p * dt)
r_asym = lambda a, cu=4, co=1: np.sum((cu * np.maximum(0, th - a) + co * np.maximum(0, a - th)) * p * dt)
a_l2, a_l1 = np.sum(th * p * dt), th[np.argmin(np.abs(cdf - 0.5))]
a_01, a_q80 = th[np.argmax(p)], th[np.argmin(np.abs(cdf - 4 / 5))]
print(f"mean={a_l2:.3f} med={a_l1:.3f} mode={a_01:.3f} q80={a_q80:.3f}")
print(f"Asym(4:1): R(q80)={r_asym(a_q80):.3f} R(mean)={r_asym(a_l2):.3f} R(mode)={r_asym(a_01):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Asymmetric Cost Matrices &amp; the Optimal ROC Threshold</h2>
  <p>
    Now compress the unknown parameter down to a single binary event: <em>disease present vs.
    absent</em>, <em>bridge defect vs. safe</em>, or <em>storm strike vs. clear sky</em>.
    A probabilistic model gives you the calibrated posterior probability
    $q = \mathbb{P}(\text{Event} \mid x)$. Where should you place the decision cutoff $t^*$?
    A common reflex is 0.50&mdash;as though a false alarm and a missed catastrophe cost the
    same!
  </p>
  <p>
    In the stage below, the left panel holds the exact <strong>cost matrix</strong> and
    expected cost bars for each action at your current belief $q$. The right panel plots each
    action&rsquo;s expected cost as a straight line across $q \in [0, 1]$. Drag the vertical
    belief line directly on the right chart&mdash;or slide the
    <strong>$c_{\mathrm{FN}} / c_{\mathrm{FP}}$ ratio</strong>&mdash;and watch the
    Bayes-optimal threshold $t^*$ slide right to the line intersection, with a third
    <strong>Watch</strong> action carving out a middle triage wedge whenever monitoring is
    available:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Cost Matrix to Threshold &mdash; Bridging to ROC Curves</span>
      <div class="viz-presets" role="group" aria-label="Decision scenario presets">
        <button type="button" class="pill bd2-preset" data-scene="medical" aria-pressed="true">Medical Screening</button>
        <button type="button" class="pill bd2-preset" data-scene="evacuate" aria-pressed="false">Storm Evacuation</button>
        <button type="button" class="pill bd2-preset" data-scene="spam" aria-pressed="false">Spam Filter</button>
        <button type="button" class="pill bd2-preset" data-scene="triage" aria-pressed="false">3-Action Triage</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bd-matrix" class="viz-canvas" style="height: 345px;"
        aria-label="Two-panel asymmetric decision visualization. The left panel shows a cost matrix table and live expected cost bars for each candidate action at posterior probability q. The right panel plots expected cost lines against posterior probability q from 0 to 1, marking the optimal Bayes lower envelope, threshold crossing t*, and draggable belief cursor q."></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-bd2-act"></span>Act (Treat / Evacuate / Flag)</span>
        <span class="legend-item"><span class="swatch" id="sw-bd2-wait"></span>Wait (Discharge / Stay / Pass)</span>
        <span class="legend-item"><span class="swatch" id="sw-bd2-watch"></span>Watch (3-Action Triage)</span>
        <span class="legend-item" data-hl="optimal-threshold"><span class="swatch" id="sw-bd2-thr"></span>Optimal threshold $t^*$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bd2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Posterior probability $q = \mathbb{P}(\text{Event} \mid x)$</span>
          <span class="control-val" id="val-bd2-q">0.15</span>
        </div>
        <input id="sl-bd2-q" type="range" min="0.01" max="0.99" step="0.01" value="0.15" />
      </div>
      <div class="control-item" data-hl="cost-ratio">
        <div class="control-label">
          <span>Missed-event ratio $c_{\mathrm{FN}} / c_{\mathrm{FP}}$</span>
          <span class="control-val" id="val-bd2-ratio">9.0 : 1</span>
        </div>
        <input id="sl-bd2-ratio" type="range" min="0.25" max="20.0" step="0.25" value="9.0" />
      </div>
    </div>
    <div class="eq-bridge" id="bd2-eq"></div>
  </div>

  $$\hl{optimal-threshold}{teal}{t^*} = \frac{c_{\mathrm{FP}}}{c_{\mathrm{FP}} + c_{\mathrm{FN}}}, \qquad \text{Act when } \mathbb{P}(\text{Event} \mid x) \ge \hl{optimal-threshold}{teal}{t^*} \iff \text{odds}(x) \ge \hl{cost-ratio}{crimson}{\frac{c_{\mathrm{FP}}}{c_{\mathrm{FN}}}}$$

  <div class="aha-box">
    <span class="aha-label">Why 0.50 Is Almost Always Wrong</span>
    On <strong>Medical Screening</strong> ($c_{\mathrm{FP}} = 1$, $c_{\mathrm{FN}} = 9$), missing
    a true case costs nine times more than an unnecessary follow-up, so the crossing point
    drops to $t^* = 1 / (1 + 9) = 0.10$. Even when a patient&rsquo;s posterior risk is just
    $q = 0.15$ (85% chance of being healthy!), <strong>Treat</strong> has expected cost
    $0.85 \times 1 = 0.85$, cleanly beating <strong>Discharge</strong> at
    $0.15 \times 9 = 1.35$. Flip the asymmetry in <strong>Spam Filter</strong>
    ($c_{\mathrm{FP}} = 4$, $c_{\mathrm{FN}} = 1$) and $t^*$ shoots up to 0.80 so you rarely
    trash a real email. In <strong>3-Action Triage</strong>, an intermediate <em>Watch</em>
    option (cost 0.35 on healthy, 2.25 on sick) wins across the whole uncertainty band between
    $t_1^* = 0.049$ and $t_2^* = 0.224$. This is the direct bridge to
    <a href="#/topic/regression-odds-and-roc">Probability Meets Decisions: Regression, Odds &amp; Classification</a>:
    sweeping the ROC gate picks the operating point where the tangent slope equals
    $\frac{1 - \pi}{\pi}\frac{c_{\mathrm{FP}}}{c_{\mathrm{FN}}}$. <strong>Zero Lies caveat:</strong>
    plugging raw classifier scores into $t^*$ only works if probabilities are well
    <em>calibrated</em> under the deployment base rate $\pi$; overconfident logits or shifting
    prevalence silently move the effective cutoff away from $t^*$, and real-world harms
    seldom stay fixed across every patient or capacity limit.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Optimal cost-matrix thresholds across scenarios (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bd-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bd-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bd-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>scenarios &lt;- list(Medical = c(1, 9), Evacuate = c(3, 12), Spam = c(4, 1))
for (nm in names(scenarios)) {
  c_fp &lt;- scenarios[[nm]][1]; c_fn &lt;- scenarios[[nm]][2]
  cat(sprintf("%-8s t* = %.2f  (at q=0.15: Act=%.2f, Wait=%.2f)\n",
    nm, c_fp / (c_fp + c_fn), 0.85 * c_fp, 0.15 * c_fn))
}
t1 &lt;- 0.35 / (0.35 + (9 - 2.25)); t2 &lt;- (1 - 0.35) / ((1 - 0.35) + 2.25)
cat(sprintf("Triage: t1*=%.3f (Wait-&gt;Watch), t2*=%.3f (Watch-&gt;Treat)\n", t1, t2))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bd-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>scenarios = {"Medical": (1, 9), "Evacuate": (3, 12), "Spam": (4, 1)}
for nm, (c_fp, c_fn) in scenarios.items():
    print(f"{nm:&lt;8} t* = {c_fp / (c_fp + c_fn):.2f}  (at q=0.15: Act={0.85 * c_fp:.2f}, Wait={0.15 * c_fn:.2f})")
t1, t2 = 0.35 / (0.35 + (9 - 2.25)), (1 - 0.35) / ((1 - 0.35) + 2.25)
print(f"Triage: t1*={t1:.3f} (Wait-&gt;Watch), t2*={t2:.3f} (Watch-&gt;Treat)")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Bayes Risk, Minimax &amp; the James&ndash;Stein Surprise</h2>
  <p>
    Stages 01 and 02 asked: <em>given one observed dataset $x$, which action minimizes
    expected loss under the posterior $p(\theta \mid x)$?</em> Now step back&mdash;mirroring
    the bridge between pure inference and repeated-sampling guarantees in
    <a href="#/topic/interval-rainstorms-and-shuffles">Uncertainty in Estimates: Interval Rainstorms &amp; Permutation Shuffles</a>&mdash;and
    ask how a decision rule $\delta(\mathbf{x})$ performs across <em>every possible true
    parameter</em> $\boldsymbol{\theta} \in \mathbb{R}^d$ before data arrive!
  </p>
  <p>
    Suppose we observe a single noisy $d$-dimensional vector
    $\mathbf{x} \sim \mathcal{N}(\boldsymbol{\theta}, I_d)$ and score any estimator
    $\hat{\boldsymbol{\theta}} = \delta(\mathbf{x})$ by total squared error
    $\|\hat{\boldsymbol{\theta}} - \boldsymbol{\theta}\|^2$. Compare three rules:
    the unbiased <strong>MLE / flat-prior rule</strong> $\delta_{\mathrm{MLE}}(\mathbf{x}) = \mathbf{x}$
    (constant risk $d$ everywhere&mdash;the minimax baseline), the
    <strong>Conjugate Bayes shrinkage rule</strong>
    $\delta_\tau(\mathbf{x}) = \frac{\tau^2}{\tau^2 + 1}\mathbf{x}$ (which assumes
    $\boldsymbol{\theta} \sim \mathcal{N}(\mathbf{0}, \tau^2 I_d)$), and the celebrated
    <strong>James&ndash;Stein estimator</strong>
    $\delta_{\mathrm{JS}}(\mathbf{x}) = \bigl(1 - \frac{d-2}{\|\mathbf{x}\|^2}\bigr)\mathbf{x}$.
    Switch dimensions from <strong>$d = 1$</strong> up to <strong>$d = 10$</strong> and watch
    what happens at $d = 3$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Risk Landscape &mdash; Bayes Risk, Minimax &amp; Admissibility</span>
      <div class="viz-presets" role="group" aria-label="Dimension presets for James-Stein comparison">
        <button type="button" class="pill bd3-preset" data-d="1" aria-pressed="false">d = 1 (Admissible)</button>
        <button type="button" class="pill bd3-preset" data-d="3" aria-pressed="false">d = 3 (Threshold)</button>
        <button type="button" class="pill bd3-preset" data-d="6" aria-pressed="true">d = 6 (Dominance)</button>
        <button type="button" class="pill bd3-preset" data-d="10" aria-pressed="false">d = 10 (Big Gain)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bd-risk" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel risk comparison visualization. The left panel plots exact frequentist squared-error risk R(theta, delta) versus true norm ||theta|| for the flat MLE line, the curved Conjugate Bayes shrinkage parabola, and the James-Stein curve that stays strictly below MLE for d at least 3, overlaid with the prior density band. The right panel compares integrated Bayes risk against worst-case minimax risk with an admissibility status badge."></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-bd3-mle"></span>MLE $\delta(\mathbf{x}) = \mathbf{x}$</span>
        <span class="legend-item" data-hl="js-shrinkage-gain"><span class="swatch" id="sw-bd3-js"></span>James&ndash;Stein $\delta_{\mathrm{JS}}$</span>
        <span class="legend-item"><span class="swatch" id="sw-bd3-bayes"></span>Conjugate Bayes $\delta_\tau$</span>
        <span class="legend-item" data-hl="prior-weight"><span class="swatch" id="sw-bd3-prior"></span>Prior weight $\tau$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bd3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Dimension $d$ (watch $d = 3$!)</span>
          <span class="control-val" id="val-bd3-d">6</span>
        </div>
        <input id="sl-bd3-d" type="range" min="1" max="12" step="1" value="6" />
      </div>
      <div class="control-item" data-hl="prior-weight">
        <div class="control-label">
          <span>Prior scale $\tau$ (for Bayes risk &amp; $\delta_\tau$)</span>
          <span class="control-val" id="val-bd3-tau">1.5</span>
        </div>
        <input id="sl-bd3-tau" type="range" min="0.4" max="3.0" step="0.1" value="1.5" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Inspect true norm $\|\boldsymbol{\theta}\|$ (or drag chart)</span>
          <span class="control-val" id="val-bd3-norm">1.5</span>
        </div>
        <input id="sl-bd3-norm" type="range" min="0.0" max="6.0" step="0.1" value="1.5" />
      </div>
    </div>
    <div class="eq-bridge" id="bd3-eq"></div>
  </div>

  $$r(\pi, \delta) = \int R(\boldsymbol{\theta}, \delta)\,\hl{prior-weight}{purple}{\pi(\boldsymbol{\theta})}\,d\boldsymbol{\theta}, \qquad R(\boldsymbol{\theta}, \delta_{\mathrm{JS}}) = d - \hl{js-shrinkage-gain}{teal}{(d - 2)^2\,\mathbb{E}\!\left[\frac{1}{\|\mathbf{x}\|^2}\right]}$$

  <div class="aha-box">
    <span class="aha-label">Sharing Strength Beats the Unbiased MLE Everywhere for $d \ge 3$</span>
    In $d = 1$ or $d = 2$, no rule uniformly beats the MLE&mdash;the MLE is
    <em>admissible</em>. But the moment you estimate <strong>$d \ge 3$</strong> means at once,
    the MLE becomes <em>inadmissible</em>! For $d = 6$, the MLE pays constant risk 6.000
    everywhere, whereas James&ndash;Stein drops risk all the way to <strong>2.000</strong> at
    $\boldsymbol{\theta} = \mathbf{0}$, scores <strong>3.158</strong> at $\|\boldsymbol{\theta}\| = 1.5$,
    and stays strictly below 6.000 even out at $\|\boldsymbol{\theta}\| = 6.0$ (risk 5.580)!
    Averaged over the $\tau = 1.5$ Gaussian prior, integrated <strong>Bayes risk</strong> falls
    from 6.000 (MLE) to 4.769 (James&ndash;Stein) and 4.154 (exact Conjugate Bayes&mdash;the
    unbeatable minimum for <em>that</em> prior, though its worst-case minimax risk explodes
    to $\infty$ if nature lies far from zero!). <strong>Zero Lies caveat:</strong> Bayes-optimal
    decisions are only optimal relative to the <em>chosen prior and loss</em>. A narrow,
    overconfident prior ($\tau = 0.4$) slashes risk near zero yet punishes you brutally when
    true $\boldsymbol{\theta}$ is large; a poorly chosen loss function optimizes the wrong
    trade-off altogether. And James&ndash;Stein reduces <em>total</em> squared error across all
    $d$ coordinates&mdash;not necessarily every individual coordinate $\theta_i$.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact &amp; Monte Carlo risk of MLE, James&ndash;Stein, and Conjugate Bayes (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bd-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bd-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bd-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); d &lt;- 6; N &lt;- 5000; tau &lt;- 1.5; th &lt;- c(1.5, rep(0, d - 1))
X &lt;- matrix(rnorm(N * d), N, d) + matrix(rep(th, each = N), N, d)
n2 &lt;- rowSums(X^2); X_js &lt;- X * (1 - (d - 2) / n2); X_b &lt;- X * (tau^2 / (tau^2 + 1))
mse &lt;- function(M) mean(rowSums((M - matrix(rep(th, each = N), N, d))^2))
cat(sprintf("MC risk (||th||=1.5): MLE=%.3f JS=%.3f Bayes=%.3f\n", mse(X), mse(X_js), mse(X_b)))
br_js &lt;- d - (d - 2) / (tau^2 + 1); br_b &lt;- d * tau^2 / (tau^2 + 1)
cat(sprintf("Bayes risk (tau=1.5): MLE=%.3f JS=%.3f Bayes=%.3f\n", d, br_js, br_b))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bd-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng, d, N, tau = np.random.default_rng(42), 6, 5000, 1.5
th = np.zeros(d); th[0] = 1.5; X = rng.standard_normal((N, d)) + th
n2 = np.sum(X**2, axis=1, keepdims=True)
X_js, X_b = X * (1 - (d - 2) / n2), X * (tau**2 / (tau**2 + 1))
mse = lambda M: np.mean(np.sum((M - th)**2, axis=1))
print(f"MC risk (||th||=1.5): MLE={mse(X):.3f} JS={mse(X_js):.3f} Bayes={mse(X_b):.3f}")
print(f"Bayes risk (tau=1.5): MLE={d:.3f} JS={d - (d - 2) / (tau**2 + 1):.3f} Bayes={d * tau**2 / (tau**2 + 1):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="bd-q1" data-answer="c">
    <p class="quiz-q">
      1. Your posterior belief about repair time $\theta$ is strongly right-skewed
      $\mathrm{Gamma}(3, 1)$ (mode = 2.000, median = 2.674, mean = 3.000). Underestimating
      repair time costs 4 times more per hour than overestimating ($c_{\mathrm{under}} / c_{\mathrm{over}} = 4$). Which action minimizes expected posterior loss?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The posterior mode (2.000), because it is the single most probable repair time.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        The posterior mean (3.000), because expected values are optimal for every loss function.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The 80th percentile (4.279), matching the quantile $c_{\mathrm{under}} / (c_{\mathrm{under}} + c_{\mathrm{over}}) = 4/5$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="bd-q2" data-answer="a">
    <p class="quiz-q">
      2. A calibrated screening test reports $\mathbb{P}(\text{Disease} \mid x) = 0.15$.
      False positives cost $c_{\mathrm{FP}} = 1$ (extra scan) while missed cases cost
      $c_{\mathrm{FN}} = 9$ (delayed treatment). What is the Bayes-optimal decision?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Treat now, because $q = 0.15$ exceeds $t^* = 1 / (1 + 9) = 0.10$ (expected cost 0.85 vs. 1.35).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Wait and discharge, because there is an 85% probability the patient is healthy.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Use a 0.50 threshold, because the optimal cutoff depends only on the test&rsquo;s AUC.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="bd-q3" data-answer="b">
    <p class="quiz-q">
      3. Estimating $d = 6$ unknown means from $\mathbf{x} \sim \mathcal{N}(\boldsymbol{\theta}, I_6)$
      under total squared error, how does the Conjugate Bayes rule $\delta_\tau$ compare with
      James&ndash;Stein $\delta_{\mathrm{JS}}$ and the MLE $\delta_{\mathrm{MLE}}$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The Conjugate Bayes rule beats both James&ndash;Stein and the MLE at every single true $\boldsymbol{\theta} \in \mathbb{R}^6$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Conjugate Bayes minimizes integrated Bayes risk under its own prior $\tau$, yet its worst-case risk blows up for huge $\|\boldsymbol{\theta}\|$; James&ndash;Stein stays strictly below the MLE everywhere for $d \ge 3$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The MLE is admissible in every dimension $d \ge 1$ because it is unbiased.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
