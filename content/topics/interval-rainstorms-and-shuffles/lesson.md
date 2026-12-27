<section class="prose">
  <h2><span class="sec-num">8.1</span>100 Falling Nets: Confidence Intervals &amp; Heavy Student-$t$ Tails</h2>
  <p>
    A single sample mean $\bar{x}$ bounces around the true population mean $\mu$ with
    standard error $\sigma/\sqrt{n}$ (the shrinking funnel from
    <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>).
    To express that uncertainty, we cast a <strong>confidence-interval net</strong> around
    each sample mean.
  </p>
  <p>
    Below, watch <strong>100 parallel universes</strong> drop nets onto the fixed true line
    $\mu = 0$. When $n$ is small and you don&rsquo;t know $\sigma$, replacing $\sigma$ with
    the noisy sample estimate $s$ fattens the bell into <strong>Student&rsquo;s $t_{n-1}$
    curve</strong>. Click <strong>$z^*$ (naive!)</strong> at $n = 4$ or $n = 6$ to watch
    too many crimson nets miss the truth&mdash;then switch back to <strong>$t^*$ (honest)</strong>
    to see the wider tails restore the promised coverage:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">100 Confidence-Interval Nets &amp; Student&rsquo;s $t_{n-1}$ vs. Normal $\mathcal{N}(0, 1)$</span>
      <div class="viz-presets" role="group" aria-label="Confidence interval controls">
        <button type="button" class="pill rain-crit" data-crit="t" aria-pressed="true">t* (honest)</button>
        <button type="button" class="pill rain-crit" data-crit="z" aria-pressed="false">z* (naive!)</button>
        <button type="button" class="pill rain-lvl" data-lvl="0.90" aria-pressed="false">90%</button>
        <button type="button" class="pill rain-lvl" data-lvl="0.95" aria-pressed="true">95%</button>
        <button type="button" class="pill rain-lvl" data-lvl="0.99" aria-pressed="false">99%</button>
        <button type="button" class="pill rain-preset" data-n="4">n=4</button>
        <button type="button" class="pill rain-preset" data-n="12">n=12</button>
        <button type="button" class="pill rain-preset" data-n="50">n=50</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-rainstorm" class="viz-canvas" style="height: 330px;"
        aria-label="Dual panel showing 100 simulated confidence interval nets falling across the fixed true mean mu equals 0 on the left, paired with Student t and Standard Normal density tails and critical cutoffs on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-rain-hit"></span>Net catches $\mu = 0$</span>
        <span class="legend-item"><span class="swatch" id="sw-rain-miss"></span>Net misses $\mu = 0$</span>
        <span class="legend-item" data-hl="student-t-crit"><span class="swatch" id="sw-rain-t"></span>Student&rsquo;s $t_{n-1}$</span>
        <span class="legend-item"><span class="swatch" id="sw-rain-z" style="height:2px;border-top:2px dashed;background:none;"></span>Normal $\mathcal{N}(0, 1)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="rain-drop-btn">Drop 100 New Nets</button>
      </div>
      <div class="viz-readout" id="rain-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="student-t-crit">
        <div class="control-label">
          <span>Sample size $n$ (degrees of freedom $\nu = n - 1$)</span>
          <span class="control-val" id="val-rain-n">n = 6 (&nu; = 5)</span>
        </div>
        <input id="sl-rain-n" type="range" min="3" max="60" step="1" value="6" />
      </div>
    </div>
    <div class="eq-bridge" id="rain-eq"></div>
  </div>

  $$\bar{x} \pm \hl{student-t-crit}{purple}{t^*_{\alpha/2,\,n-1}}\,\hl{standard-error}{blue}{\frac{s}{\sqrt{n}}}$$

  <div class="aha-box">
    <span class="aha-label">What &ldquo;95% Confidence&rdquo; Actually Means &mdash; &amp; Why $z^*$ Breaks at Small $n$</span>
    The true parameter $\mu = 0$ <strong>never moves</strong>; it is the <em>nets</em>
    that jump randomly from sample to sample. Calling a single interval &ldquo;95% confident&rdquo;
    does not mean $\mu$ has a 95% probability of sitting inside <em>this</em> finished
    interval&mdash;it means the <em>net-throwing procedure</em> catches $\mu$ in about 95
    out of every 100 repeated experiments. And at $n = 4$, using the Normal cutoff
    $z^* = 1.96$ ignores the extra uncertainty in estimating $\sigma$ with $s$, dropping
    real coverage down near 85% instead of 95%! (When your data is skewed or you need a CI
    for a median or ratio, resampling takes over in
    <a href="#/topic/bootstrap-and-resampling">The Bootstrap: Resampling the Only World You Saw</a>.)
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify honest $t^*$ vs. naive $z^*$ coverage at $n = 4$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="is-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="is-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="is-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(8); n &lt;- 4; B &lt;- 2000
t_crit &lt;- qt(0.975, df = n - 1); z_crit &lt;- qnorm(0.975)
sim &lt;- replicate(B, { x &lt;- rnorm(n); abs(mean(x)) / (sd(x) / sqrt(n)) })
c(t_star = round(t_crit, 3), z_star = round(z_crit, 3),
  cov_t = round(mean(sim &lt;= t_crit), 3), cov_z = round(mean(sim &lt;= z_crit), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="is-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(8); n, B = 4, 2000
t_crit, z_crit = 3.182446, 1.959964          # df = 3 (95% two-sided)
x = rng.normal(size=(B, n))
t_stat = np.abs(x.mean(axis=1)) / (x.std(axis=1, ddof=1) / np.sqrt(n))
print(f"t_star={t_crit:.3f} cov_t={(t_stat &lt;= t_crit).mean():.3f}  "
      f"z_star={z_crit:.3f} cov_z={(t_stat &lt;= z_crit).mean():.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">8.2</span>Shuffled Decks: Exact Permutation Nulls Without Formulas</h2>
  <p>
    How do you tell whether an observed difference between <strong>Treatment</strong> and
    <strong>Control</strong> is real or just lucky sorting? Pretend the treatment had
    <em>zero effect</em>. If the labels didn&rsquo;t matter, every outcome number would be
    just a fixed value stamped on a playing card&mdash;and we could erase the colors,
    shuffle the deck, and deal 8 cards to Treatment and 8 to Control over and over.
  </p>
  <p>
    The resulting histogram of shuffled gaps $\Delta^*$ is the <strong>exact null
    distribution</strong>&mdash;no bell-curve assumptions required. Click
    <strong>+1 Shuffle</strong> to watch one deal happen, then <strong>+200 Shuffles</strong>
    to build the null pile and see how rarely luck beats $\Delta_{\mathrm{obs}}$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Exact Permutation Test &mdash; 16-Card Deck &amp; Shuffled Null Histogram</span>
      <div class="viz-presets" role="group" aria-label="Permutation dataset presets">
        <button type="button" class="pill perm-preset" data-perm="effect" aria-pressed="true">Real Gap (+2.6)</button>
        <button type="button" class="pill perm-preset" data-perm="border" aria-pressed="false">Borderline (+1.5)</button>
        <button type="button" class="pill perm-preset" data-perm="noise" aria-pressed="false">Pure Noise (+0.4)</button>
        <button type="button" class="pill perm-preset" data-perm="skew" aria-pressed="false">Outlier Skew</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-perm" class="viz-canvas" style="height: 315px;"
        aria-label="Dual panel showing 16 numbered cards shuffled into Treatment and Control groups on the left, and a live histogram of shuffled mean differences highlighting tails as extreme as the observed gap in crimson on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-perm-null"></span>Shuffled null gaps $|\Delta^*| < |\Delta_{\mathrm{obs}}|$</span>
        <span class="legend-item" data-hl="perm-extreme-count"><span class="swatch" id="sw-perm-tail"></span>Extreme shuffles $|\Delta^*| \ge |\Delta_{\mathrm{obs}}|$</span>
        <span class="legend-item"><span class="swatch" id="sw-perm-obs" style="height:2px;border-top:2px dashed;background:none;"></span>Observed $\pm|\Delta_{\mathrm{obs}}|$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="perm-one-btn">+1 Shuffle</button>
        <button type="button" class="btn-secondary" id="perm-many-btn">+200 Shuffles</button>
        <button type="button" class="pill" id="perm-reset-btn">Reset</button>
      </div>
      <div class="viz-readout" id="perm-readout"></div>
    </div>
    <div class="eq-bridge" id="perm-eq"></div>
  </div>

  $$p_{\mathrm{perm}} \;=\; \frac{1 + \hl{perm-extreme-count}{crimson}{\#\{\,|\Delta^*| \ge |\Delta_{\mathrm{obs}}|\,\}}}{\hl{perm-total-deals}{blue}{1 + B}}$$

  <div class="aha-box">
    <span class="aha-label">What a $p$-Value Is (and Isn&rsquo;t)</span>
    The permutation $p$-value answers exactly one question:
    <em>&ldquo;If treatment labels were pure noise, how often would shuffling produce a gap
    at least as extreme as $\Delta_{\mathrm{obs}}$?&rdquo;</em>&mdash;that is,
    $\mathbb{P}(\text{data as extreme} \mid H_0)$, <strong>not</strong> the probability
    that the null hypothesis is true, $\mathbb{P}(H_0 \mid \text{data})$ (the classic
    base-rate reversal from
    <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>).
    See how sample size drives power in
    <a href="#/topic/ab-testing-and-power">A/B Testing, Power &amp; Minimum Detectable Effects</a>,
    and why running 20 tests on pure noise guarantees false alarms in
    <a href="#/topic/multiple-testing-fdr">Multiple Testing, p-Hacking &amp; False Discovery Rate</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact 16-card permutation test (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="is-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="is-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="is-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>trt &lt;- c(11.2, 10.6, 12.0, 9.8, 11.5, 10.9, 12.4, 10.2)
ctl &lt;- c(8.1, 8.9, 7.6, 9.3, 8.4, 9.0, 7.8, 8.7)
pool &lt;- c(trt, ctl); obs &lt;- mean(trt) - mean(ctl)
set.seed(14); B &lt;- 2000
null_d &lt;- replicate(B, { s &lt;- sample(pool); mean(s[1:8]) - mean(s[9:16]) })
p_perm &lt;- (1 + sum(abs(null_d) &gt;= abs(obs))) / (1 + B)
c(obs_diff = round(obs, 3), p_perm = round(p_perm, 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="is-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
trt = np.array([11.2, 10.6, 12.0, 9.8, 11.5, 10.9, 12.4, 10.2])
ctl = np.array([8.1, 8.9, 7.6, 9.3, 8.4, 9.0, 7.8, 8.7])
pool, obs = np.concatenate([trt, ctl]), trt.mean() - ctl.mean()
rng = np.random.default_rng(14); B = 2000
null_d = np.array([(s := rng.permutation(pool))[:8].mean() - s[8:].mean() for _ in range(B)])
p_perm = (1 + np.sum(np.abs(null_d) &gt;= abs(obs))) / (1 + B)
print(f"obs_diff={obs:.3f}  p_perm={p_perm:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">8.3</span>Where Frequentist &amp; Bayesian Views Split: Jaynes&rsquo; Paradox &amp; Stopping Rules</h2>
  <p>
    On ordinary bell-shaped data, frequentist confidence intervals and Bayesian credible
    intervals usually agree closely. To see the deep conceptual fault line between them,
    toggle between two famous stress tests below:
  </p>
  <ul>
    <li><strong>Jaynes&rsquo; Truncated-Exponential Paradox:</strong> Three machine failure times come from $p(x \mid \theta) = e^{-(x-\theta)}$ for $x \ge \theta$. Because a failure <em>cannot</em> occur before $\theta$, the data $x = (12, 15, 18)$ proves with certainty that $\theta \le 12$&mdash;yet the standard unbiased-mean 90% confidence interval lands at $[12.90, 14.73]$, <strong>100% inside the impossible zone!</strong></li>
    <li><strong>Stopping-Rule Sensitivity:</strong> Switch to <strong>Stopping Rules</strong> to watch Alice (fixed $n = 12$ tosses) and Bob (stop at the 3rd Tail) analyze the <em>exact same</em> 9 Heads and 3 Tails. As previewed in <a href="#/topic/likelihood-and-surprise">Turning Probability Backwards: Likelihood, Surprise &amp; Information</a>, their likelihood ratios agree perfectly&mdash;yet their $p$-values split across 0.05!</li>
  </ul>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Two Stress Tests &mdash; Jaynes&rsquo; Paradox &amp; Stopping-Rule Split</span>
      <div class="viz-presets" role="group" aria-label="Frequentist vs Bayesian split mode">
        <button type="button" class="pill split-mode" data-mode="jaynes" aria-pressed="true">Jaynes&rsquo; Paradox (CI vs. Credible)</button>
        <button type="button" class="pill split-mode" data-mode="stopping" aria-pressed="false">Stopping Rules (Bin vs. NegBin)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-split" class="viz-canvas" style="height: 315px;"
        aria-label="Interactive comparison switching between Jaynes truncated-exponential paradox where the 90 percent frequentist CI lies inside the impossible region above x_min while the Bayesian HPD stays below 12, and side-by-side Binomial versus Negative Binomial null PMFs giving different p-values for the same coin flips"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="bayes-hpd"><span class="swatch" id="sw-sp-bayes"></span>Bayesian HPD / Alice&rsquo;s Binomial</span>
        <span class="legend-item" data-hl="freq-mean-ci"><span class="swatch" id="sw-sp-freq"></span>Frequentist 90% CI / Bob&rsquo;s NegBin</span>
        <span class="legend-item" data-hl="impossible-wall"><span class="swatch" id="sw-sp-wall"></span>Impossible zone / Extreme tail ($p$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="split-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" id="split-d-wrap" data-hl="freq-mean-ci">
        <div class="control-label">
          <span>Sample spread $d$ in $x = (12,\, 12+d,\, 12+2d)$</span>
          <span class="control-val" id="val-split-d">d = 3.00</span>
        </div>
        <input id="sl-split-d" type="range" min="0.5" max="4.0" step="0.25" value="3.0" />
      </div>
      <div class="control-item" id="split-k-wrap" hidden>
        <div class="control-label">
          <span>Observed Heads $k$ out of 12 flips ($H_0: \theta = 0.5$)</span>
          <span class="control-val" id="val-split-k">k = 9 (3 Tails)</span>
        </div>
        <input id="sl-split-k" type="range" min="6" max="11" step="1" value="9" />
      </div>
    </div>
    <div class="eq-bridge" id="split-eq"></div>
  </div>

  $$\mathrm{HPD}_{90\%} = \hl{bayes-hpd}{teal}{\left[x_{(1)} - \frac{\log 10}{n},\; x_{(1)}\right]} \quad\text{vs.}\quad \mathrm{CI}_{90\%} = \hl{freq-mean-ci}{amber}{\left[\bar{x} - \frac{q_{0.95}}{n},\; \bar{x} - \frac{q_{0.05}}{n}\right]}, \qquad \hl{impossible-wall}{crimson}{\theta > x_{(1)}}\;\text{ impossible}$$

  <div class="aha-box">
    <span class="aha-label">Why Both Paradoxes Happen &mdash; &amp; How Sufficiency Bridges the Gap</span>
    In <em>Probability Theory: The Logic of Science</em> (Ch.&nbsp;17), E.&nbsp;T. Jaynes
    uses the truncated exponential to show what happens when a procedure averages over
    <em>imaginary samples we didn&rsquo;t see</em> (using $\bar{x}$ instead of the minimal
    sufficient statistic $x_{(1)} = 12$). It still achieves 90% long-run coverage&mdash;just
    by catching $\theta$ on narrow samples and deliberately missing on wide ones like
    $(12, 15, 18)$! To be fair to frequentist theory, conditioning on the sufficient
    statistic $x_{(1)}$ snaps the frequentist interval right onto $[11.23, 12.00]$,
    matching the Bayesian HPD identically. Similarly, Alice and Bob&rsquo;s $p$-values
    disagree only because $p$-values sum over <em>unobserved</em> tail outcomes defined by
    the experimenter&rsquo;s plan. David MacKay
    (<em>Information Theory, Inference, and Learning Algorithms</em>, Ch.&nbsp;37) makes
    this same point starkly: sampling-theory $p$-values shift with unhappened stopping
    intentions, whereas likelihood ratios and posterior intervals depend strictly on the
    data you actually observed&mdash;a strong reason to report interval and likelihood
    summaries alongside any frequentist check. Explore smooth prior-to-posterior updating in
    <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating: Sliding Beliefs</a>,
    and turn probabilities into concrete classification decisions in
    <a href="#/topic/regression-odds-and-roc">Probability Meets Decisions: Regression, Odds &amp; Classification</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Jaynes&rsquo; impossible CI &amp; stopping-rule $p$-value split (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="is-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="is-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="is-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>x &lt;- c(12, 15, 18); n &lt;- 3; xbar &lt;- mean(x); xmin &lt;- min(x)
freq_ci &lt;- c(xbar - qgamma(0.95, n, 1) / n, xbar - qgamma(0.05, n, 1) / n)
hpd_90  &lt;- c(xmin - log(10) / n, xmin)
p_bin   &lt;- sum(dbinom(9:12, 12, prob = 0.5))              # fixed n = 12
p_nb    &lt;- pnbinom(8, size = 3, prob = 0.5, lower.tail = FALSE)  # stop at 3rd T
c(freq = round(freq_ci, 2), hpd = round(hpd_90, 2),
  p_bin = round(p_bin, 4), p_nb = round(p_nb, 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="is-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
x = (12.0, 15.0, 18.0); n, xbar, xmin = 3, sum(x) / 3, min(x)
q05, q95 = 0.817691, 6.295794                # Gamma(3, 1) 5% &amp; 95% quantiles
freq_ci = (xbar - q95 / n, xbar - q05 / n)
hpd_90  = (xmin - math.log(10) / n, xmin)
p_bin   = sum(math.comb(12, k) * 0.5**12 for k in range(9, 13))
p_nb    = sum(math.comb(11, j) * 0.5**11 for j in range(3))  # stop at 3rd T
print(f"freq={[round(v,2) for v in freq_ci]} hpd={[round(v,2) for v in hpd_90]} p_bin={p_bin:.4f} p_nb={p_nb:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">8.4</span>Check Your Intuition</h2>

  <div class="quiz-card" data-answer="c">
    <p class="quiz-q">
      1. You build a 95% confidence interval for the true mean $\mu$ using only $n = 4$
      normal observations. Which statement is right?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Using $z^* = 1.96$ is exact for every $n$ as long as the population is Normal.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Once the interval $[1.2,\, 4.8]$ is computed, $\mu$ jumps inside it with 95% probability.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $\mu$ is fixed and the interval procedure catches it in ~95% of repeated samples&mdash;requiring the wider $t^*_{0.025,3} \approx 3.18$ cutoff because $s$ is noisy at $n = 4$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      2. Alice plans 12 coin tosses and gets <strong>9 Heads, 3 Tails</strong>. Bob plans
      to stop at the 3rd Tail and gets the <strong>exact same sequence</strong>. Testing
      $H_0: \theta = 0.5$ one-sided, why does Bob get $p_{\mathrm{NegBin}} = 0.033$ while
      Alice gets $p_{\mathrm{Bin}} = 0.073$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because their likelihood functions peak at different values of $\hat{\theta}$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because $p$-values sum over <em>unobserved</em> tail outcomes defined by each stopping rule, whereas their likelihood curves differ only by a constant factor.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because Bob&rsquo;s sequence violates independence between tosses.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
