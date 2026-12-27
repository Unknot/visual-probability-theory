<section class="prose">
  <h2><span class="sec-num">01</span>The 20-Jellybean Pure-Null Experiment: Why False Alarms Explode</h2>
  <p>
    In <a href="#/topic/interval-rainstorms-and-shuffles">Uncertainty in Estimates: Interval Rainstorms &amp; Permutation Shuffles</a>,
    you watched a single 95% confidence net miss the true parameter 5% of the time. Under a
    single honest null hypothesis $H_0$, a $p$-value falls uniformly across $[0, 1]$, so
    $\mathbb{P}(p < 0.05) = 0.05$&mdash;one lonely dart throw against a tiny crimson corner.
  </p>
  <p>
    Now toss <strong>20 simultaneous darts</strong>&mdash;testing 20 jellybean colors, 20
    dashboard metrics, or 100 candidate genes when <em>every single null is 100% true</em>.
    No real effect exists anywhere in the universe! Hit <strong>Run New Universe</strong> to
    throw a fresh batch of $m$ pure-noise $p$-values and watch crimson false alarms light up
    automatically, then click <strong>Run 1,000 Universes</strong> to measure how often at
    least one mirage clears $\alpha$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Pure-Null Dartboard &mdash; $m$ Simultaneous Tests &amp; FWER Explosion</span>
      <div class="viz-presets" role="group" aria-label="Simultaneous test presets and simulation controls">
        <button type="button" class="pill mt1-preset" data-m="5" aria-pressed="false">5 Tests</button>
        <button type="button" class="pill mt1-preset" data-m="20" aria-pressed="true">20 Jellybeans</button>
        <button type="button" class="pill mt1-preset" data-m="50" aria-pressed="false">50 Features</button>
        <button type="button" class="pill mt1-preset" data-m="100" aria-pressed="false">100 Genes</button>
        <button type="button" class="pill" id="btn-mt1-new">Run New Universe</button>
        <button type="button" class="pill" id="btn-mt1-batch">Run 1,000 Universes</button>
        <button type="button" class="pill" id="btn-mt1-reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mt-null" class="viz-canvas" style="height: 355px;"
        aria-label="Two-panel pure-null multiple testing visualization showing m simultaneous p-value dart throws with crimson false alarms falling below the alpha threshold on the left, paired with the exact Family-Wise Error Rate curve 1 minus (1 minus alpha) to the m and empirical simulation results on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-mt1-null"></span>Null kept ($p \ge \alpha$)</span>
        <span class="legend-item" data-hl="false-alarm-gate"><span class="swatch" id="sw-mt1-fp"></span>False alarm ($p < \alpha$)</span>
        <span class="legend-item"><span class="swatch" id="sw-mt1-fwer"></span>Exact $\mathrm{FWER}(m)$</span>
        <span class="legend-item"><span class="swatch" id="sw-mt1-emp"></span>Simulated 1,000-universe rate</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="mt1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="all-null-survival">
        <div class="control-label">
          <span>Simultaneous tests $m$</span>
          <span class="control-val" id="val-mt1-m">20</span>
        </div>
        <input id="sl-mt1-m" type="range" min="5" max="100" step="1" value="20" />
      </div>
      <div class="control-item" data-hl="false-alarm-gate">
        <div class="control-label">
          <span>Per-test threshold $\alpha$</span>
          <span class="control-val" id="val-mt1-alpha">0.050</span>
        </div>
        <input id="sl-mt1-alpha" type="range" min="0.005" max="0.100" step="0.005" value="0.050" />
      </div>
    </div>
    <div class="eq-bridge" id="mt1-eq"></div>
  </div>

  $$\begin{aligned}
    \mathrm{FWER}(m) &= \mathbb{P}(\text{at least one } \hl{false-alarm-gate}{crimson}{p_i < \alpha} \mid \text{all } H_{0,i} \text{ true}) \\
    &= 1 - \hl{all-null-survival}{amber}{(1 - \alpha)^m}, \qquad \mathbb{E}[\text{false alarms}] = m\,\alpha
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">At $m = 20$ Jellybeans, False Alarms Become the Majority Outcome</span>
    Each independent null test dodges a false alarm with probability $1 - \alpha = 0.95$.
    Dodging <em>all twenty</em> simultaneously drops to $0.95^{20} = 0.3585$, so the chance of
    at least one bogus headline explodes to
    $1 - 0.95^{20} = \mathbf{64.2\%}$ (with $\mathbb{E}[\text{false alarms}] = 20 \times 0.05 = 1.00$
    per universe!). Jump to <strong>50 Features</strong> and $\mathrm{FWER}$ hits
    <strong>92.3%</strong>; at <strong>100 Genes</strong>, it reaches <strong>99.4%</strong>
    (averaging 5.00 phantom hits per experiment!). Across 1,000 simulated 20-jellybean
    universes (seed 42), <strong>66.2%</strong> trigger at least one false alarm, averaging
    <strong>1.06</strong> hits and peaking at <strong>6</strong> simultaneous mirages in a
    single lucky&mdash;and totally fake&mdash;run.
    <strong>Zero Lies caveat:</strong> the exact curve $1 - (1 - \alpha)^m$ assumes
    <em>mutually independent</em> tests with exact $\mathrm{Uniform}(0, 1)$ nulls. When
    tests are positively correlated (nearby genes, overlapping funnel metrics), hits tend to
    bundle into fewer universes, pulling true $\mathrm{FWER}$ strictly <em>below</em>
    $1 - (1 - \alpha)^m$&mdash;which is why Bonferroni can become overly timid.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact FWER curve &amp; 1,000 pure-null 20-jellybean universes (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mt-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mt-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mt-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>ms &lt;- c(5, 20, 50, 100); alpha &lt;- 0.05
fwer &lt;- round(1 - (1 - alpha)^ms, 4)
set.seed(42)
hits &lt;- replicate(1000, sum(runif(20) &lt; alpha))
c(fwer_5 = fwer[1], fwer_20 = fwer[2], fwer_50 = fwer[3], fwer_100 = fwer[4],
  emp_fwer_20 = round(mean(hits &gt; 0), 3), mean_hits = round(mean(hits), 2), max_hits = max(hits))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mt-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
ms, alpha = np.array([5, 20, 50, 100]), 0.05
fwer = np.round(1.0 - (1.0 - alpha) ** ms, 4)
rng = np.random.default_rng(42)
hits = (rng.random((1000, 20)) &lt; alpha).sum(axis=1)
print(dict(fwer=fwer.tolist(), emp_fwer_20=round(float((hits &gt; 0).mean()), 3),
           mean_hits=round(float(hits.mean()), 2), max_hits=int(hits.max())))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>The Sorted $p$-Value Ramp: Bonferroni Wall vs. Benjamini&ndash;Hochberg Slope</h2>
  <p>
    How do we defend against 20-jellybean explosions without throwing away real discoveries?
    The blunt shield is <strong>Bonferroni</strong>: slice the budget evenly so every single
    test must clear a flat wall $p_i \le \alpha / m$. That guarantees $\mathrm{FWER} \le \alpha$
    even under worst-case correlation&mdash;yet when you screen dozens of features or genes,
    it crushes statistical power!
  </p>
  <p>
    Yoav Benjamini and Yosef Hochberg flipped the question from &ldquo;zero false alarms
    ever&rdquo; to controlling the <strong>False Discovery Rate (FDR)</strong>&mdash;the
    expected share of false alarms among whatever you declare significant. Sort your
    $p$-values into a climbing ramp $p_{(1)} \le p_{(2)} \le \dots \le p_{(m)}$, lay down
    the flat Bonferroni wall at $q/m$ (setting $\alpha = q$ for an apples-to-apples
    comparison), and draw the rising <strong>Benjamini&ndash;Hochberg (BH) ramp</strong>
    $\frac{k}{m}q$. Walk rightward to the <em>largest</em> index $k^*$ where a dot sits on
    or beneath the rising line, and keep every dot up to $k^*$. Toggle between
    <strong>Zoom Action</strong> and <strong>Full [0, 1]</strong> to inspect the tiny corner
    where real signals separate from pure null noise:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Sorted $p$-Value Ramp &mdash; Bonferroni Wall vs. BH Slope</span>
      <div class="viz-presets" role="group" aria-label="Mixture presets, zoom toggle, and reseed">
        <button type="button" class="pill mt2-preset" data-preset="balanced" aria-pressed="true">Balanced (m=40)</button>
        <button type="button" class="pill mt2-preset" data-preset="sparse" aria-pressed="false">Sparse Needle (&pi;&#8320;=0.90)</button>
        <button type="button" class="pill mt2-preset" data-preset="rich" aria-pressed="false">Rich Signal (&pi;&#8320;=0.50)</button>
        <button type="button" class="pill mt2-preset" data-preset="null" aria-pressed="false">Pure Null (&pi;&#8320;=1.0)</button>
        <button type="button" class="pill" id="btn-mt2-zoom" aria-pressed="true">Zoom Action</button>
        <button type="button" class="pill" id="btn-mt2-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mt-bh" class="viz-canvas" style="height: 365px;"
        aria-label="Two-panel Benjamini-Hochberg visualization showing sorted p-values plotted against the flat Bonferroni wall, the rising BH ramp, and the conservative BY ramp on the left, paired with live empirical FDR and statistical power comparison bars across unadjusted, BH, BY, and Bonferroni rules on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-mt2-tp"></span>True positive (kept)</span>
        <span class="legend-item"><span class="swatch" id="sw-mt2-fp"></span>False discovery (kept)</span>
        <span class="legend-item"><span class="swatch" id="sw-mt2-fn"></span>Missed signal</span>
        <span class="legend-item" data-hl="bh-ramp"><span class="swatch" id="sw-mt2-bh"></span>BH ramp $(k/m)q$</span>
        <span class="legend-item"><span class="swatch" id="sw-mt2-bon" style="height:2px;border-top:2px dashed;background:none;"></span>Bonferroni wall $q/m$</span>
        <span class="legend-item" data-hl="by-harmonic"><span class="swatch" id="sw-mt2-by" style="height:2px;border-top:2px dotted;background:none;"></span>BY ramp $k q/(m H_m)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="mt2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Total hypotheses $m$</span>
          <span class="control-val" id="val-mt2-m">40</span>
        </div>
        <input id="sl-mt2-m" type="range" min="20" max="120" step="5" value="40" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>True signal share $1 - \pi_0$</span>
          <span class="control-val" id="val-mt2-sig">0.25</span>
        </div>
        <input id="sl-mt2-sig" type="range" min="0.00" max="0.60" step="0.05" value="0.25" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Signal strength $\mu$ ($Z \sim \mathcal{N}(\mu, 1)$)</span>
          <span class="control-val" id="val-mt2-mu">2.8</span>
        </div>
        <input id="sl-mt2-mu" type="range" min="1.0" max="4.5" step="0.1" value="2.8" />
      </div>
      <div class="control-item" data-hl="bh-ceiling">
        <div class="control-label">
          <span>Target FDR $q$</span>
          <span class="control-val" id="val-mt2-q">0.10</span>
        </div>
        <input id="sl-mt2-q" type="range" min="0.01" max="0.25" step="0.01" value="0.10" />
      </div>
    </div>
    <div class="eq-bridge" id="mt2-eq"></div>
  </div>

  $$\begin{aligned}
    k^* &= \max\!\left\{\,k \in \{1,\dots,m\} : p_{(k)} \le \hl{bh-ramp}{blue}{\frac{k}{m}\,q}\,\right\}, \\
    \mathbb{E}[\mathrm{FDP}] &= \mathbb{E}\!\left[\frac{V}{\max(R, 1)}\right] \le \hl{bh-ceiling}{teal}{\pi_0\,q} \le q, \qquad \hl{by-harmonic}{purple}{H_m = \sum_{j=1}^{m}\frac{1}{j}}
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">The Ramp Adapts to Signal Density&mdash;and Crushes Bonferroni on Power</span>
    Watch how the BH ramp works like an adaptive net. When zero signals exist
    (<strong>Pure Null</strong>), BH shrinks gracefully right back to guarding $\mathrm{FWER}$:
    only the rarest fluke can sneak under $q/m$ or a low rung. When real signals cluster near
    $p = 0$, they <em>lift</em> the cutoff upward to rank $k^*$, rescuing modest true signals
    that fell just behind the flat Bonferroni wall! Across 2,000 trials at $m = 40$, 10 true
    signals ($\pi_0 = 0.75$), $\mu = 2.8$, and $q = 0.10$: unadjusted testing ($p \le 0.10$)
    suffers <strong>24.6% FDR</strong> (nearly $2.5\times$ over budget); <strong>Bonferroni</strong>
    clamps FDR to <strong>1.7%</strong> but detects only <strong>41.2%</strong> of true signals;
    <strong>BH</strong> hits <strong>7.6% FDR</strong> (matching the exact theoretical ceiling
    $\pi_0 q = 0.75 \times 0.10 = 7.5\%$!) while surging to <strong>67.3% power</strong>&mdash;a
    <strong>+26.1 percentage-point</strong> gain!
    <strong>Zero Lies caveat:</strong> BH guarantees $\mathrm{FDR} \le q$ only for
    <em>single-trial averages</em> under independence or positive regression dependence (PRDS).
    A single lucky or unlucky draw can fluctuate wildly&mdash;in the code twin&rsquo;s seed-42
    single draw, BH rejects 14 items (10 true, 4 false: $\mathrm{FDP} = 0.286$) even though
    its 2,000-trial average is $0.076$. And under arbitrary correlation, you must drop the
    ramp to the faint dotted <strong>Benjamini&ndash;Yekutieli (BY)</strong> line dividing by
    $H_m$ ($H_{40} = 4.279$), which slashes power back down to <strong>42.5%</strong>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Unadjusted vs. BH vs. BY vs. Bonferroni across 2,000 trials (9 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mt-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mt-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mt-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); m &lt;- 40; k_sig &lt;- 10; q &lt;- 0.10; k &lt;- 1:m; Hm &lt;- sum(1 / k)
is_sig &lt;- c(rep(TRUE, k_sig), rep(FALSE, m - k_sig)); T &lt;- 2000
eval_m &lt;- function(ps, ss, thr) { ix &lt;- which(ps &lt;= thr); R &lt;- if (length(ix)) max(ix) else 0
  c(if (R) sum(!ss[1:R])/R else 0, if (R) sum(ss[1:R])/k_sig else 0) }
res &lt;- replicate(T, { p &lt;- 2 * pnorm(-abs(rnorm(m, ifelse(is_sig, 2.8, 0), 1)))
  o &lt;- order(p); ps &lt;- p[o]; ss &lt;- is_sig[o]
  c(eval_m(ps, ss, rep(q, m)), eval_m(ps, ss, (k/m)*q),
    eval_m(ps, ss, (k/(m*Hm))*q), eval_m(ps, ss, rep(q/m, m))) })
round(setNames(rowMeans(res), c("raw_F","raw_P","bh_F","bh_P","by_F","by_P","bon_F","bon_P")), 3)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mt-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
rng, m, k_sig, q, T = np.random.default_rng(42), 40, 10, 0.10, 2000
k = np.arange(1, m + 1); Hm = float((1.0 / k).sum()); erfc = np.vectorize(math.erfc)
is_sig = np.array([True]*k_sig + [False]*(m - k_sig)); mu = np.where(is_sig, 2.8, 0.0)
def ev(ps, ss, thr): ix = np.where(ps &lt;= thr)[0]; R = int(ix[-1]) + 1 if ix.size else 0; return ((~ss[:R]).sum()/R, ss[:R].sum()/k_sig) if R else (0.0, 0.0)
p = erfc(np.abs(rng.normal(mu, 1.0, size=(T, m))) / math.sqrt(2.0)); o = np.argsort(p, axis=1)
m_r = [ev(p[t, o[t]], is_sig[o[t]], th) for t in range(T) for th in (q, (k/m)*q, (k/(m*Hm))*q, q/m)]
print(np.round(np.array(m_r).reshape(T, 4, 2).mean(axis=0), 3))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Base-Rate FDR, $p$-Hacking &amp; Invariant Bayes Factors</h2>
  <p>
    Even when you run <em>one</em> honest test with zero $p$-hacking, the exact same
    unit-square Bayes scissors from <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>
    govern whether a $p < 0.05$ discovery is real. Imagine fishing in a pond where a fraction
    $\pi_0$ of ideas are duds (true nulls) and only $1 - \pi_0$ are real effects detectable
    with power $1 - \beta$. After slicing away non-significant results, the share of false
    alarms among your &ldquo;significant&rdquo; hits is the posterior False Discovery Rate:
    $\mathrm{FDR}_{\mathrm{Bayes}}$.
  </p>
  <p>
    Now add the multiplier explored in <a href="#/topic/ab-testing-and-power">A/B Testing, Power &amp; Minimum Detectable Effects</a>:
    repeated peeking or &ldquo;garden of forking paths&rdquo; tweaks ($K$ looks or
    specifications) inflate the effective false-positive rate $\alpha_{\mathrm{eff}}$&mdash;feeding
    a bloated crimson slab straight into the Bayes scissors! Switch between
    <strong>Sequential Peeks</strong> (correlated looks along one $n = 1\text{–}200$ stream)
    and <strong>Forking Paths</strong> ($K$ independent specs), and compare frequentist
    inflation against E.&nbsp;T.&nbsp;Jaynes &amp; David MacKay&rsquo;s invariant
    <strong>Bayes factor</strong> $\mathrm{BF}_{10}$, whose false-alarm rate obeys Ville&rsquo;s
    ceiling $1/B$ forever:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Bayes-Scissors FDR &amp; Peeking vs. Invariant Bayes Factors</span>
      <div class="viz-presets" role="group" aria-label="Base-rate and peeking mode presets">
        <button type="button" class="pill mt3-preset" data-preset="honest" aria-pressed="false">Honest Balanced (&pi;&#8320;=0.50)</button>
        <button type="button" class="pill mt3-preset" data-preset="rare" aria-pressed="true">Rare Discovery (&pi;&#8320;=0.90)</button>
        <button type="button" class="pill mt3-preset" data-preset="hacked" aria-pressed="false">Peeking + Rare (K=20)</button>
        <button type="button" class="pill mt3-preset" data-preset="longshot" aria-pressed="false">Long Shot (&pi;&#8320;=0.95)</button>
        <button type="button" class="pill mt3-mode" data-mode="peek" aria-pressed="true">Sequential Peeks</button>
        <button type="button" class="pill mt3-mode" data-mode="fork" aria-pressed="false">Forking Paths</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mt-bayes" class="viz-canvas" style="height: 365px;"
        aria-label="Two-panel base-rate FDR and optional stopping visualization showing a Bayes-scissors unit square slicing significant hits into true positives and false alarms on the left, paired with frequentist peeking or forking-path false-alarm inflation versus the flat invariant Bayes-factor Ville bound across K looks on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-mt3-tp"></span>True discovery (signal)</span>
        <span class="legend-item" data-hl="false-alarm-slab"><span class="swatch" id="sw-mt3-fp"></span>False alarm (null)</span>
        <span class="legend-item"><span class="swatch" id="sw-mt3-freq"></span>Frequentist $\alpha_{\mathrm{eff}}(K)$</span>
        <span class="legend-item"><span class="swatch" id="sw-mt3-bf"></span>$\mathrm{BF}_{10} \ge B$ hit rate</span>
        <span class="legend-item" data-hl="ville-ceiling"><span class="swatch" id="sw-mt3-ville" style="height:2px;border-top:2px dashed;background:none;"></span>Ville ceiling $1/B$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="mt3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="false-alarm-slab">
        <div class="control-label">
          <span>True-null base rate $\pi_0$ (prior skepticism)</span>
          <span class="control-val" id="val-mt3-pi0">0.90</span>
        </div>
        <input id="sl-mt3-pi0" type="range" min="0.20" max="0.98" step="0.02" value="0.90" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Statistical power $1 - \beta$</span>
          <span class="control-val" id="val-mt3-pwr">0.80</span>
        </div>
        <input id="sl-mt3-pwr" type="range" min="0.20" max="0.95" step="0.05" value="0.80" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Looks / forking paths $K$</span>
          <span class="control-val" id="val-mt3-k">1</span>
        </div>
        <input id="sl-mt3-k" type="range" min="1" max="20" step="1" value="1" />
      </div>
      <div class="control-item" data-hl="ville-ceiling">
        <div class="control-label">
          <span>Bayes-factor threshold $B$ (Ville $1/B$)</span>
          <span class="control-val" id="val-mt3-b">10</span>
        </div>
        <input id="sl-mt3-b" type="range" min="3" max="30" step="1" value="10" />
      </div>
    </div>
    <div class="eq-bridge" id="mt3-eq"></div>
  </div>

  $$\begin{aligned}
    \mathrm{FDR}_{\mathrm{Bayes}} &= \frac{\hl{false-alarm-slab}{crimson}{\pi_0\,\alpha_{\mathrm{eff}}}}{\pi_0\,\alpha_{\mathrm{eff}} + (1 - \pi_0)(1 - \beta)}, \\
    \mathbb{P}_{H_0}\!\left(\sup_{n \ge 1}\mathrm{BF}_{10}(n) \ge B\right) &\le \hl{ville-ceiling}{purple}{\frac{1}{B}}, \qquad p_{(k)} \le \frac{k}{m\,\hl{by-harmonic}{purple}{H_m}}\,q \;\;\text{(BY for correlated tests)}
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">Low Base Rates &amp; $p$-Hacking Turn &ldquo;Significant&rdquo; Hits Into Mirage</span>
    With a balanced prior ($\pi_0 = 0.50$), fixed $\alpha = 0.05$, and 80% power, only
    <strong>5.9%</strong> of hits are false alarms. Keep the <em>exact same</em> honest study
    in a rare-discovery field ($\pi_0 = 0.90$, only 10% real ideas) and false alarms jump to
    <strong>36.0%</strong>; at $\pi_0 = 0.95$, more than half (<strong>54.3%</strong>) are
    noise before a single analyst cheats! Now add <strong>$K = 20$</strong>: across 2,000 null
    streams in the code twin (seed 42), sequential peeking along one $n = 1\text{–}200$ stream
    inflates $\alpha_{\mathrm{eff}}$ to <strong>26.6%</strong> (sending $\pi_0 = 0.90$ false
    discoveries to <strong>75.0%</strong>, and <strong>73.8%</strong> at $\alpha_{\mathrm{eff}} = 0.25$!),
    while 20 independent forking-path specs surge to <strong>64.2%</strong>&mdash;right back to
    Stage 01&rsquo;s jellybeans! Because the stopping rule cancels out of the likelihood ratio,
    $\mathrm{BF}_{10} \ge 10$ fires just <strong>3.4%</strong> of the time across those 20
    looks (strictly below Ville&rsquo;s $1/10 = 10\%$ ceiling).
    <strong>Zero Lies caveat (two hard truths):</strong> (1) For multiple <em>correlated</em>
    hypothesis tests under arbitrary dependence, standard BH can break&mdash;switch to the
    <strong>Benjamini&ndash;Yekutieli (BY)</strong> ramp dividing by $H_m = \sum_{j=1}^m 1/j$
    (at $m = 40$, $H_{40} = 4.279$, cutting the slope more than fourfold). (2) Bayes factors
    are <em>not</em> magic free lunches: they obey the Likelihood Principle against optional
    stopping, yet still depend directly on the prior scale $\tau$ (MacKay&rsquo;s Occam
    penalty) and still require multiplying by the prior odds $(1 - \pi_0)/\pi_0$ to defeat
    base-rate neglect!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Bayes-scissors FDR, BY factor H₄₀ &amp; 20-look peeking vs. BF₁₀ (9 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="mt-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="mt-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="mt-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>fdr_b &lt;- function(pi0, a, pwr = 0.80) (pi0 * a) / (pi0 * a + (1 - pi0) * pwr)
set.seed(42); M &lt;- 2000; N &lt;- 200; tau &lt;- 0.50; ns &lt;- 1:N; s2 &lt;- 2 / ns
idx &lt;- unique(round(seq(N / 20, N, length.out = 20))); zc &lt;- qnorm(0.975); pk &lt;- 0; bf &lt;- 0
for (i in 1:M) { dm &lt;- cumsum(rnorm(N, 0, sqrt(2))) / ns
  lbf &lt;- 0.5 * log(s2 / (s2 + tau^2)) + (dm^2 / (2 * s2)) * (tau^2 / (s2 + tau^2))
  pk &lt;- pk + any(abs(dm[idx]) / sqrt(s2[idx]) &gt; zc); bf &lt;- bf + any(lbf[idx] &gt;= log(10)) }
c(fdr_p50 = round(fdr_b(0.50, 0.05), 3), fdr_p90 = round(fdr_b(0.90, 0.05), 3),
  fdr_hack = round(fdr_b(0.90, 0.25), 3), H40 = round(sum(1/1:40), 3),
  peek20 = round(pk / M, 3), bf10_20 = round(bf / M, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="mt-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
fdr_b = lambda pi0, a, pwr=0.80: (pi0 * a) / (pi0 * a + (1 - pi0) * pwr)
rng, M, N, tau = np.random.default_rng(42), 2000, 200, 0.50
ns = np.arange(1, N + 1); s2 = 2.0 / ns
idx = np.unique(np.round(np.linspace(N / 20, N, 20)).astype(int)) - 1
dm = np.cumsum(rng.normal(0, np.sqrt(2), size=(M, N)), axis=1) / ns
lbf = 0.5 * np.log(s2 / (s2 + tau**2)) + (dm**2 / (2 * s2)) * (tau**2 / (s2 + tau**2))
pk = (np.abs(dm[:, idx]) / np.sqrt(s2[idx]) &gt; 1.959964).any(axis=1).mean()
print(dict(fdr_p50=round(fdr_b(0.5, 0.05), 3), fdr_p90=round(fdr_b(0.9, 0.05), 3), fdr_hack=round(fdr_b(0.9, 0.25), 3), H40=round(float((1/np.arange(1, 41)).sum()), 3), peek20=round(float(pk), 3), bf10_20=round(float((lbf[:, idx] &gt;= np.log(10)).any(axis=1).mean()), 3)))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="mt-q1" data-answer="b">
    <p class="quiz-q">
      1. You test $m = 20$ independent jellybean colors for a link to acne at $\alpha = 0.05$
      per test when <em>none</em> of the colors actually has any effect (100% pure null).
      What is the exact probability of getting at least one false &ldquo;significant&rdquo; hit?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Still 5%, because each individual test uses $\alpha = 0.05$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $1 - 0.95^{20} \approx 64.2\%$, because the chance all 20 dodge noise simultaneously is only $0.95^{20} \approx 35.8\%$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Exactly $20 \times 0.05 = 100\%$, because probabilities of separate events always add up directly.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="mt-q2" data-answer="c">
    <p class="quiz-q">
      2. Compared with the flat Bonferroni wall ($p_i \le q/m$), why does the rising
      Benjamini&ndash;Hochberg (BH) ramp $p_{(k)} \le (k/m)q$ deliver far more power&mdash;and
      what adjustment protects you when tests have arbitrary correlation?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        BH always forces $\mathrm{FDP} = 0$ on every single sample draw and needs no changes under negative correlation.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        BH relaxes the single smallest $p$-value threshold to $q$ immediately, regardless of how many signals are present.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        BH adapts its cutoff upward when true signals cluster near zero (controlling $\mathbb{E}[\mathrm{FDP}] \le \pi_0 q \le q$); under arbitrary dependence, switch to Benjamini&ndash;Yekutieli (BY) dividing the slope by $H_m = \sum_{j=1}^m 1/j$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="mt-q3" data-answer="a">
    <p class="quiz-q">
      3. In a speculative research field where 90% of tested hypotheses are truly null
      ($\pi_0 = 0.90$), you run honest, fixed-horizon tests with 80% power at $\alpha = 0.05$.
      Roughly what fraction of all &ldquo;$p < 0.05$&rdquo; discoveries are actually false alarms?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        About 36.0%, because Bayes scissors weigh the large pool of nulls ($0.90 \times 0.05 = 0.045$) against the tiny pool of real signals ($0.10 \times 0.80 = 0.080$).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Exactly 5.0%, because $\alpha = 0.05$ directly measures $\mathbb{P}(H_0 \mid p < 0.05)$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Under 1%, because 80% power overwhelms any base-rate skepticism.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
