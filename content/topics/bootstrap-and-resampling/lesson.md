<section class="prose">
  <h2><span class="sec-num">01</span>Cloning the Urn: Resampling the Only World You Saw</h2>
  <p>
    In <a href="#/topic/interval-rainstorms-and-shuffles">Uncertainty in Estimates: Interval Rainstorms &amp; Permutation Shuffles</a>,
    we knew the bell-curve recipe for the sample mean&rsquo;s standard error, $s/\sqrt{n}$.
    Yet the moment you care about a <strong>median</strong>, a <strong>trimmed mean</strong>,
    or a <strong>ratio of totals</strong> from a skewed sample, the textbook formula
    vanishes&mdash;or leans on asymptotic assumptions your tiny dataset never met.
  </p>
  <p>
    Bradley Efron&rsquo;s bootstrap makes a daring, wonderfully pragmatic substitution:
    when you cannot see the true population urn $F$, <strong>clone your observed sample
    into an urn</strong> ($\hat{F}_n$, putting mass $1/n$ on each data point) and draw
    $n$ colored marbles <em>with replacement</em>. Each pour creates a synthetic parallel
    world $X^*_{(b)} = (X^*_{b,1}, \dots, X^*_{b,n})$. Click <strong>Draw 1</strong> to
    watch one resample spill out of the urn&mdash;notice some marbles get picked
    <strong>2&times;</strong> or <strong>3&times;+</strong> while roughly
    <strong>$e^{-1} \approx 36.8\%$</strong> stay trapped inside untouched (out-of-bag)!
    Then hit <strong>Pour 500</strong> or <strong>Pour 2,000</strong> to build the live
    bootstrap histogram and read off $\widehat{\mathrm{SE}}_{\mathrm{boot}}$ directly.
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Sample Urn &rarr; Animated Resamples &amp; Live Bootstrap Histogram</span>
      <div class="viz-presets" role="group" aria-label="Dataset presets, statistic toggles, and pour actions">
        <button type="button" class="pill bt1-preset" data-preset="skewed" aria-pressed="true">Startup Salaries</button>
        <button type="button" class="pill bt1-preset" data-preset="bimodal" aria-pressed="false">Bimodal Latency</button>
        <button type="button" class="pill bt1-preset" data-preset="normal" aria-pressed="false">Symmetric Normal</button>
        <button type="button" class="pill bt1-preset" data-preset="ratio" aria-pressed="false">Ratio (&#375;/x&#772;)</button>
        <button type="button" class="pill bt1-stat" data-stat="mean" aria-pressed="true">Mean</button>
        <button type="button" class="pill bt1-stat" data-stat="median" aria-pressed="false">Median</button>
        <button type="button" class="pill bt1-stat" data-stat="trimmed" aria-pressed="false">Trimmed 20%</button>
        <button type="button" class="pill bt1-act" data-act="draw1">Draw 1</button>
        <button type="button" class="pill bt1-act" data-act="pour500">Pour 500</button>
        <button type="button" class="pill bt1-act" data-act="pour2000">Pour 2,000</button>
        <button type="button" class="pill bt1-act" data-act="reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-boot-urn" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel bootstrap urn simulation showing 16 observed sample marbles color-coded by resample multiplicity 0x out-of-bag, 1x, 2x, and 3x or more with animated pours into a resample tray on the left, paired with the live bootstrap histogram, observed statistic line, and 95 percent percentile confidence interval on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="oob-prob"><span class="swatch" id="sw-bt1-0"></span>0&times; out-of-bag</span>
        <span class="legend-item"><span class="swatch" id="sw-bt1-1"></span>1&times; picked</span>
        <span class="legend-item"><span class="swatch" id="sw-bt1-2"></span>2&times; picked</span>
        <span class="legend-item"><span class="swatch" id="sw-bt1-3"></span>3&times;+ picked</span>
        <span class="legend-item" data-hl="pct-interval"><span class="swatch" id="sw-bt1-ci"></span>95% percentile CI</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bt1-readout"></div>
    </div>
    <div class="eq-bridge" id="bt1-eq"></div>
  </div>

  $$\hat{\theta}^*_{(b)} = T\bigl(X^*_{(b)}\bigr), \qquad \hl{boot-se}{blue}{\widehat{\mathrm{SE}}_{\mathrm{boot}}} = \sqrt{\frac{1}{B-1}\sum_{b=1}^{B}\bigl(\hat{\theta}^*_{(b)} - \bar{\theta}^*\bigr)^2}$$
  $$\mathbb{P}(\text{marble } i \text{ omitted}) = \hl{oob-prob}{gold}{\left(1 - \frac{1}{n}\right)^n} \longrightarrow e^{-1} \approx 0.368$$

  <div class="aha-box">
    <span class="aha-label">The 63.2% Rule &amp; Free Out-of-Bag Worlds</span>
    Because every draw puts the marble straight back into the urn, any specific point is
    missed on all $n$ draws with probability $(1 - 1/n)^n$. For $n = 16$ startup salaries
    (&#36;48k to &#36;245k, sample mean &#36;89.7k, median &#36;70.0k), that exact probability is
    <strong>35.6%</strong>&mdash;and across 2,000 resamples our empirical out-of-bag rate
    lands right on <strong>35.5%</strong>, drifting toward $e^{-1} \approx 36.8\%$ as $n$
    grows. That same out-of-bag residue is why <em>bagging</em> and random forests (bridging
    to <a href="#/topic/bias-variance-tradeoff">Bias&ndash;Variance Tradeoff: Archery &amp; Bullseyes</a>)
    get a built-in validation test set of roughly 36.8% unseen points for every tree.
    <strong>Zero Lies caveat:</strong> resampling does <em>not</em> invent fresh information
    from the real population&mdash;it only measures variability <em>as if</em> the empirical
    urn $\hat{F}_n$ were the true universe. If your original sample missed a rare giant mode
    or suffered selection bias, cloning it multiplies that blind spot across all $B$ worlds.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Bootstrap urn &amp; out-of-bag fraction on 16 salaries (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bt-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bt-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bt-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42)
sal &lt;- c(48, 52, 55, 58, 60, 62, 65, 68, 72, 76, 82, 91, 108, 125, 168, 245)
n &lt;- length(sal); B &lt;- 2000
idx &lt;- replicate(B, sample.int(n, n, replace = TRUE))
oob &lt;- mean(apply(idx, 2, function(k) mean(!(1:n %in% k))))
bm &lt;- apply(idx, 2, function(k) mean(sal[k])); bmed &lt;- apply(idx, 2, function(k) median(sal[k]))
cat(sprintf("OOB=%.4f | Mean SE=%.2f CI=[%.2f,%.2f] | Med SE=%.2f CI=[%.1f,%.1f]\n",
            oob, sd(bm), quantile(bm, 0.025), quantile(bm, 0.975), sd(bmed), quantile(bmed, 0.025), quantile(bmed, 0.975)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bt-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42)
sal = np.array([48, 52, 55, 58, 60, 62, 65, 68, 72, 76, 82, 91, 108, 125, 168, 245])
n, B = len(sal), 2000
idx = rng.integers(0, n, size=(B, n))
oob = np.mean([1.0 - len(np.unique(row)) / n for row in idx])
bm, bmed = sal[idx].mean(axis=1), np.median(sal[idx], axis=1)
print(f"OOB={oob:.4f} | Mean SE={bm.std(ddof=1):.2f} CI={np.quantile(bm,[.025,.975]).round(2)} | Med SE={bmed.std(ddof=1):.2f} CI={np.quantile(bmed,[.025,.975]).round(1)}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Symmetric CLT Nets vs. Skewed Bootstrap &amp; BCa Intervals</h2>
  <p>
    In <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>,
    the Central Limit Theorem promises that standardized averages flatten into a symmetric
    Gaussian bell&mdash;<em>eventually</em>. On small, right-skewed datasets, &ldquo;eventually&rdquo;
    has not arrived yet. The textbook interval $\bar{x} \pm z_{\alpha/2}\,s/\sqrt{n}$ forces
    identical left and right arms (asymmetry ratio $1.00$), blindly hanging mass below the
    plausible floor while stopping short on the long upper tail.
  </p>
  <p>
    Compare the smooth amber Gaussian curve against the empirical teal bootstrap distribution
    below. Switch to <strong>Skewed Salaries &mdash; Median</strong> to see the discrete,
    lumpy staircase of resampled medians that no normal bell can capture, then toggle
    <strong>Show BCa Shift</strong> to inspect the bias-correction constant $z_0$ and
    jackknife acceleration $a$ that nudge the percentile bounds when the resample cloud
    itself drifts off-center:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">CLT Symmetric Interval vs. Bootstrap Percentile &amp; BCa</span>
      <div class="viz-presets" role="group" aria-label="Interval comparison presets and BCa controls">
        <button type="button" class="pill bt2-preset" data-preset="salaries-mean" aria-pressed="true">Salaries (Mean)</button>
        <button type="button" class="pill bt2-preset" data-preset="salaries-median" aria-pressed="false">Salaries (Median)</button>
        <button type="button" class="pill bt2-preset" data-preset="lognormal-small" aria-pressed="false">Heavy Skew (n=12)</button>
        <button type="button" class="pill bt2-preset" data-preset="normal-sym" aria-pressed="false">Symmetric Normal</button>
        <button type="button" class="pill" id="btn-bt2-bca" aria-pressed="true">Show BCa Shift</button>
        <button type="button" class="pill" id="btn-bt2-resample">Resample B=2000</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-boot-ci" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel confidence interval comparison showing the empirical bootstrap histogram overlaid with a symmetric Gaussian CLT bell and stacked interval brackets for CLT, Bootstrap Percentile, and BCa on the left, paired with a lower-arm versus upper-arm asymmetry gauge and BCa bias-shift readout on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="clt-interval"><span class="swatch" id="sw-bt2-clt"></span>Textbook CLT ($\hat{\theta} \pm z_{\alpha/2}\,\widehat{\mathrm{SE}}$)</span>
        <span class="legend-item" data-hl="pct-interval"><span class="swatch" id="sw-bt2-pct"></span>Bootstrap Percentile</span>
        <span class="legend-item" data-hl="bca-bias"><span class="swatch" id="sw-bt2-bca"></span>BCa (bias &amp; skew adjusted)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bt2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Confidence level $1 - \alpha$</span>
          <span class="control-val" id="val-bt2-conf">95%</span>
        </div>
        <input id="sl-bt2-conf" type="range" min="80" max="99" step="1" value="95" />
      </div>
    </div>
    <div class="eq-bridge" id="bt2-eq"></div>
  </div>

  $$\text{CLT:}\;\hl{clt-interval}{amber}{\hat{\theta} \pm z_{1-\alpha/2}\,\widehat{\mathrm{SE}}}, \qquad \text{Pct:}\;\hl{pct-interval}{teal}{\bigl[q^*_{\alpha/2},\;q^*_{1-\alpha/2}\bigr]}, \qquad \hl{bca-bias}{purple}{z_0} = \Phi^{-1}\!\left(\frac{1}{B}\sum_{b=1}^{B}\mathbf{1}\{\hat{\theta}^*_{(b)} < \hat{\theta}\}\right)$$

  <div class="aha-box">
    <span class="aha-label">Shape Adaptation Beats Blind Symmetry (Plus BCa Bias-Correction)</span>
    On the 16 startup salaries (mean &#36;89.7k), the textbook CLT 95% interval is
    <strong>[&#36;64.2k, &#36;115.2k]</strong>&mdash;perfectly symmetric with equal &#36;25.5k
    arms. The bootstrap percentile interval bends naturally to the right skew:
    <strong>[&#36;69.0k, &#36;116.1k]</strong> (lower arm &#36;20.7k, upper arm &#36;26.4k,
    asymmetry ratio <strong>1.28</strong>). For the <em>median</em> (&#36;70.0k), the percentile
    interval jumps asymmetrically to <strong>[&#36;60.0k, &#36;91.0k]</strong> (ratio 2.10!).
    BCa (Bias-Corrected and Accelerated) checks what fraction of resamples fell below $\hat{\theta}$
    ($z_0 = 0.095$ here) and estimates skewness sensitivity via the leave-one-out jackknife
    ($a = 0.082$), nudging the quantile lookups to $(\alpha_1, \alpha_2) = (6.4\%, 99.5\%)$
    and producing <strong>[&#36;72.4k, &#36;123.6k]</strong>. Switch to
    <strong>Symmetric Normal</strong> and watch CLT and Percentile practically lock arms.
    <strong>Zero Lies caveat:</strong> percentile intervals still tend to be slightly too narrow
    at small $n$ (because they treat $\hat{F}_n$ variance as fixed), and BCa&rsquo;s jackknife
    acceleration $a$ can grow noisy or undefined on non-smooth estimators like the sample median.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; CLT vs. Percentile vs. BCa 95% interval (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bt-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bt-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bt-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42)
sal &lt;- c(48, 52, 55, 58, 60, 62, 65, 68, 72, 76, 82, 91, 108, 125, 168, 245)
n &lt;- length(sal); xbar &lt;- mean(sal); se &lt;- sd(sal) / sqrt(n)
bm &lt;- replicate(2000, mean(sample(sal, n, replace = TRUE)))
z0 &lt;- qnorm(mean(bm &lt; xbar)); jk &lt;- sapply(1:n, function(i) mean(sal[-i]))
a &lt;- sum((mean(jk) - jk)^3) / (6 * sum((mean(jk) - jk)^2)^1.5)
aq &lt;- pnorm(z0 + (z0 + qnorm(c(0.025, 0.975))) / (1 - a * (z0 + qnorm(c(0.025, 0.975)))))
cat(sprintf("CLT=[%.2f,%.2f] Pct=[%.2f,%.2f] BCa=[%.2f,%.2f] z0=%.3f a=%.3f\n",
            xbar - 1.96*se, xbar + 1.96*se, quantile(bm, 0.025), quantile(bm, 0.975), quantile(bm, aq[1]), quantile(bm, aq[2]), z0, a))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bt-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np; from statistics import NormalDist
rng, nd = np.random.default_rng(42), NormalDist()
sal = np.array([48, 52, 55, 58, 60, 62, 65, 68, 72, 76, 82, 91, 108, 125, 168, 245])
n, xbar, se = len(sal), sal.mean(), sal.std(ddof=1) / np.sqrt(len(sal))
bm = rng.choice(sal, size=(2000, n), replace=True).mean(axis=1)
z0 = nd.inv_cdf(float(np.mean(bm &lt; xbar))); jk = np.array([np.delete(sal, i).mean() for i in range(n)])
d = jk.mean() - jk; a = float((d**3).sum() / (6 * ((d**2).sum()**1.5)))
aq = [nd.cdf(z0 + (z0 + nd.inv_cdf(q)) / (1 - a * (z0 + nd.inv_cdf(q)))) for q in (0.025, 0.975)]
print(f"CLT=[{xbar-1.96*se:.2f},{xbar+1.96*se:.2f}] Pct={np.quantile(bm,[.025,.975]).round(2)} BCa={np.quantile(bm,aq).round(2)} z0={z0:.3f} a={a:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Where the Bootstrap Breaks: Zero Lies at the Boundary</h2>
  <p>
    Because the bootstrap replaces the unknown universe $F$ with your finite urn $\hat{F}_n$,
    it inherits every mathematical precondition of <em>smoothness</em>, <em>finite variance</em>,
    <em>adequate sample size</em>, and <em>independence</em>. When one of those pillars cracks,
    resampling does not merely wobble&mdash;it can lie with total visual confidence!
  </p>
  <p>
    Inspect all four classic failure modes below, comparing the <strong>true sampling
    distribution</strong> (dashed blue, drawn directly from the hidden generator) against
    the <strong>naive IID bootstrap</strong> (solid crimson/amber bars drawn from a single
    observed sample). Start on <strong>Sample Max on $\mathrm{Unif}(0, \theta)$</strong>:
    watch a colossal spike totaling <strong>$1 - (1-1/n)^n \approx 63.2\%$</strong> slam
    directly onto the observed maximum $M_{\mathrm{obs}}$, while the region above
    $M_{\mathrm{obs}}$ stays strictly <strong>0.0%</strong> empty&mdash;making it literally
    impossible for a naive resample to ever reach the true upper boundary $\theta = 100$!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Bootstrap Stress Lab &mdash; True Sampling Law vs. Naive IID Resample</span>
      <div class="viz-presets" role="group" aria-label="Bootstrap failure-mode presets and controls">
        <button type="button" class="pill bt3-preset" data-mode="max" aria-pressed="true">Sample Max (Unif)</button>
        <button type="button" class="pill bt3-preset" data-mode="tiny" aria-pressed="false">Tiny n=4</button>
        <button type="button" class="pill bt3-preset" data-mode="cauchy" aria-pressed="false">Cauchy Heavy Tails</button>
        <button type="button" class="pill bt3-preset" data-mode="ar1" aria-pressed="false">AR(1) Series</button>
        <button type="button" class="pill" id="btn-bt3-fix" aria-pressed="false">Block Bootstrap Fix</button>
        <button type="button" class="pill" id="btn-bt3-new">New Sample</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-boot-break" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel bootstrap failure laboratory showing the observed sample geometry or correlated time series versus an IID shuffle on the left, paired with the true sampling distribution against the broken naive IID bootstrap histogram and diagnostic probability spike or standard error ratio on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-bt3-true"></span>True sampling law (hidden DGP)</span>
        <span class="legend-item"><span class="swatch" id="sw-bt3-boot"></span>Naive IID bootstrap</span>
        <span class="legend-item"><span class="swatch" id="sw-bt3-fix"></span>Moving block bootstrap (AR(1) fix)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bt3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Sample size $n$ (try $n = 4$ or $n = 60$!)</span>
          <span class="control-val" id="val-bt3-n">n = 20</span>
        </div>
        <input id="sl-bt3-n" type="range" min="4" max="60" step="1" value="20" />
      </div>
    </div>
    <div class="eq-bridge" id="bt3-eq"></div>
  </div>

  $$\hl{boundary-spike}{crimson}{\mathbb{P}\bigl(M^*_n = M_{\mathrm{obs}}\bigr)} = 1 - \left(1 - \frac{1}{n}\right)^n \xrightarrow{n \to \infty} 1 - e^{-1} \approx 63.2\%, \qquad \hl{dead-zone}{blue}{\mathbb{P}\bigl(M^*_n > M_{\mathrm{obs}}\bigr) = 0}$$

  <div class="aha-box">
    <span class="aha-label">Four Zero-Lies Ways Cloning Your Urn Fails</span>
    (1) <strong>Boundary / Max:</strong> For $X_1, \dots, X_{20} \sim \mathrm{Unif}(0, 100)$,
    our seeded draw has $M_{\mathrm{obs}} = 97.82$. Naive resampling pins
    <strong>65.6%</strong> of its mass (theoretical 64.2%, limiting to 63.2%) right at
    97.82 with <strong>0.0%</strong> above&mdash;missing $\theta = 100$ completely (the
    honest fix uses the Weibull extreme-value limit law from
    <a href="#/topic/periodic-table-limit-laws">The Periodic Table of Limit Laws</a> or
    a parametric bootstrap). (2) <strong>Tiny $n = 4$:</strong> only $\binom{7}{4} = 35$
    distinct multisets exist, and naive variance shrinks by $(n-1)/n = 0.75$ while intervals
    undercover severely. (3) <strong>Cauchy tails:</strong> as in
    <a href="#/topic/lln-and-clt">LLN &amp; CLT Microscope</a>, the sample mean has infinite
    variance, so resamples comb into discrete spikes counting 0&times;, 1&times;, 2&times;,
    3&times; draws of the biggest outlier. (4) <strong>AR(1) dependence ($\phi = 0.80$):</strong>
    independent marble-pulling destroys serial correlation, understating true long-run
    variance $\mathrm{Var}(\bar{X}_n)$ by $\frac{1+\phi}{1-\phi} = 9.0\times$ asymptotically
    (about <strong>2.2&times; smaller SE</strong> even at $n = 40$!). Toggle
    <strong>Block Bootstrap Fix</strong> on AR(1) to resample contiguous chunks and recover
    much of the missing spread.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Sample maximum failure on $\mathrm{Unif}(0, 100)$ (5 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="bt-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="bt-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="bt-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 20; B &lt;- 2000
x &lt;- runif(n, 0, 100); m_obs &lt;- max(x)
bm &lt;- replicate(B, max(sample(x, n, replace = TRUE)))
cat(sprintf("max=%.2f P(M*=max)=%.3f (theory=%.3f) P(M*&gt;max)=%.3f\n",
            m_obs, mean(bm == m_obs), 1 - (1 - 1/n)^n, mean(bm &gt; m_obs)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="bt-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng, n, B = np.random.default_rng(42), 20, 2000
x = rng.uniform(0, 100, size=n); m_obs = x.max()
bm = rng.choice(x, size=(B, n), replace=True).max(axis=1)
print(f"max={m_obs:.2f} P(M*=max)={np.mean(bm==m_obs):.3f} (theory={1-(1-1/n)**n:.3f}) P(M*&gt;max)={np.mean(bm&gt;m_obs):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="bt-q1" data-answer="b">
    <p class="quiz-q">
      1. When you draw a standard bootstrap resample of size $n$ with replacement from your
      observed sample of $n$ distinct marbles, roughly what fraction of the original marbles
      are left out (out-of-bag) as $n$ grows large?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        50.0%, because each marble has an even chance of being chosen or skipped.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        About 36.8% ($e^{-1}$), because each marble escapes all $n$ draws with probability $(1 - 1/n)^n \to e^{-1}$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        0% once $n \ge 30$, because large resamples always include every observed point at least once.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="bt-q2" data-answer="c">
    <p class="quiz-q">
      2. Suppose $X_1, \dots, X_n \sim \mathrm{Unif}(0, \theta)$ with unknown upper bound
      $\theta$. Why does the naive nonparametric bootstrap fail catastrophically for the sample
      maximum $M_n = \max X_i$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because $\mathrm{Unif}(0, \theta)$ has infinite variance like a Cauchy distribution.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because the sample maximum always equals the sample mean when $n$ is large.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Every resample can only draw values $\le M_{\mathrm{obs}}$, placing ~63.2% discrete mass right at $M_{\mathrm{obs}}$ and strictly 0% probability above it&mdash;so it can never reach an unseen $\theta > M_{\mathrm{obs}}$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="bt-q3" data-answer="a">
    <p class="quiz-q">
      3. You observe a strongly positively autocorrelated time series (AR(1) with $\phi = 0.80$)
      and run a naive IID bootstrap by drawing individual observations with replacement to
      estimate the standard error of $\bar{X}_n$. What happens?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It severely underestimates the true standard error (missing the serial correlation that inflates long-run variance by $\frac{1+\phi}{1-\phi} = 9\times$); you need a block bootstrap that resamples contiguous chunks.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It severely overestimates the true standard error because shuffling creates extra outliers.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It remains exact because the sample mean ignores the order of the observations.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
