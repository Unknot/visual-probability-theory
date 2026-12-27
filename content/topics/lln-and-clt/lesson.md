<section class="prose">
  <h2><span class="sec-num">5.1</span>The Law of Large Numbers: Dilution, Not &ldquo;Making Up for Luck&rdquo;</h2>
  <p>
    If you flip a fair coin and see <strong>8 Heads in a row</strong>, the coin does not
    start owing you Tails. The running average $\bar{X}_n$ settles
    toward <code>0.50</code> because those early 8 Heads get <strong>diluted</strong> by
    hundreds of ordinary future flips—not canceled out by cosmic payback.
  </p>
  <p>
    Below, watch <strong>12 parallel universes</strong> of running averages unfold from
    $n = 1$ to $n = 600$. Then click
    <strong>Cauchy (breaks!)</strong> to see what happens when a distribution has no finite
    mean—one rogue mega-jump hijacks the average even after 500 draws:
  </p>

  $$\hl{running-mean}{blue}{\bar{X}_n} = \frac{1}{n}\sum_{i=1}^{n} X_i \;\longrightarrow\; \hl{true-mean}{amber}{\mu}, \qquad \left|\bar{X}_n - \mu\right| \lesssim \hl{se-funnel}{teal}{\frac{2\sigma}{\sqrt{n}}}$$

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">12 Running Averages &mdash; Funneling Toward the True Mean &mu;</span>
      <div class="viz-presets" role="group" aria-label="LLN distribution preset">
        <button type="button" class="pill lln-preset" data-dist="coin" aria-pressed="true">Fair Coin</button>
        <button type="button" class="pill lln-preset" data-dist="die" aria-pressed="false">Fair Die</button>
        <button type="button" class="pill lln-preset" data-dist="exp" aria-pressed="false">Skewed (Exp)</button>
        <button type="button" class="pill lln-preset" data-dist="cauchy" aria-pressed="false">Cauchy (breaks!)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-lln-paths" class="viz-canvas" style="height: 295px;"
        aria-label="Twelve simulated running average trajectories converging inside a plus or minus 2 standard error funnel toward the true mean, except for Cauchy which jumps wildly"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="running-mean"><span class="swatch" id="sw-lln-hi"></span>Highlighted path</span>
        <span class="legend-item"><span class="swatch" id="sw-lln-bg"></span>11 other universes</span>
        <span class="legend-item" data-hl="se-funnel"><span class="swatch" id="sw-lln-band"></span>$\pm 2\sigma/\sqrt{n}$ funnel</span>
        <span class="legend-item" data-hl="true-mean"><span class="swatch" id="sw-lln-mu" style="height:2px;border-top:2px dashed;background:none;"></span>True mean $\mu$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="lln-new-btn">New 12 Paths</button>
        <button type="button" class="btn-secondary" id="lln-anim-btn" aria-pressed="false">Replay</button>
        <button type="button" class="pill" id="lln-scale-btn" aria-pressed="false">Log n Axis</button>
      </div>
      <div class="viz-readout" id="lln-readout"></div>
    </div>
  </div>

  <div class="aha-box">
    <span class="aha-label">Dilution vs. The Gambler&rsquo;s Fallacy</span>
    After 8 Heads in a row (average $= 1.00$), the next 100 flips don&rsquo;t
    need to produce 54 Tails to &ldquo;even the score.&rdquo; Even an ordinary 50 Heads and
    50 Tails drags the running average down to $\frac{8 + 50}{108} = 0.537$.
    The <strong>sum</strong> wanders freely away from its expectation—it is only the
    <strong>average</strong> (dividing by $n$) that gets pinched toward $\mu$.
  </div>

  <div class="aha-box">
    <span class="aha-label">MacKay&rsquo;s Typical Set: Why LLN Powers Data Compression</span>
    Flip a biased coin (<code>90%</code> Heads) 1,000 times. The <em>single most probable</em>
    sequence is 1,000 Heads in a row &mdash; yet you will never see it! Instead, the Law of
    Large Numbers concentrates nearly 100% of probability mass onto the <strong>typical
    set</strong> of sequences with roughly <code>900</code> Heads and <code>100</code> Tails.
    As David MacKay emphasizes in <em>Information Theory, Inference, and Learning
    Algorithms</em> (Ch.&nbsp;4), that typical set holds only about $2^{n H(p)}$ sequences
    out of $2^n$ &mdash; the exact reason Shannon&rsquo;s source coding theorem lets us
    compress real data in <a href="#/topic/entropy-kl-divergence">Entropy, Cross-Entropy &amp; KL Divergence</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Plot a running average converging to &mu; (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ll-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ll-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ll-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(7); n &lt;- 600
x &lt;- sample(0:1, n, replace = TRUE)              # Fair Coin (mu = 0.5)
running_mean &lt;- cumsum(x) / seq_along(x)         # X_bar_1, X_bar_2, ..., X_bar_n
plot(running_mean, type = "l", ylim = c(0, 1), col = "#1F78B4",
     xlab = "Sample size (n)", ylab = "Running mean")
abline(h = 0.5, lty = 2, col = "#D95F02", lwd = 2)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ll-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(7); n = 600
x = rng.integers(0, 2, size=n)                 # Fair Coin (mu = 0.5)
running_mean = np.cumsum(x) / np.arange(1, n + 1)
plt.plot(np.arange(1, n + 1), running_mean, color="#1F78B4")
plt.axhline(0.5, linestyle="--", color="#D95F02", linewidth=2)
plt.ylim(0, 1); plt.xlabel("Sample size (n)"); plt.ylabel("Running mean")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">5.2</span>The Microscope Trick: How LLN and CLT Can Both Be True</h2>
  <p>
    In <a href="#/topic/convolution-and-clt">What Really Is a Convolution?</a>, we saw that adding <em>n</em>
    independent copies convolves their distribution <em>n</em> times. Now divide that sum
    by <em>n</em> to get the sample mean $\bar{X}_n$—and compare
    <strong>two camera lenses</strong> looking at the exact same sampling distribution:
  </p>
  <ul>
    <li><strong>Left &mdash; Wide-Angle Camera (LLN):</strong> Keep the axis fixed around &mu;. As <em>n</em> grows, the probability mass pinches tighter and tighter into a razor-thin spike at &mu; (its spread shrinks like $\sigma/\sqrt{n} \to 0$).</li>
    <li><strong>Right &mdash; $\sqrt{n}\times$ Microscope (CLT):</strong> Zoom straight into the tiny highlighted box $\mu \pm 4\sigma/\sqrt{n}$. Magnify by $\sqrt{n}$, and that shrinking spike expands into the exact <strong>Standard Normal bell $\mathcal{N}(0, 1)$</strong>!</li>
  </ul>

  $$Z_n = \frac{\bar{X}_n - \mu}{\hl{zoom-window}{purple}{\sigma/\sqrt{n}}} \;\xrightarrow{\;d\;}\; \hl{normal-limit}{amber}{\mathcal{N}(0, 1)}$$

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Exact Sampling Distribution &mdash; Wide-Angle (LLN) vs. &radic;n Microscope (CLT)</span>
      <div class="viz-presets" role="group" aria-label="Microscope distribution">
        <button type="button" class="pill mic-preset" data-dist="coin" aria-pressed="true">Fair Coin</button>
        <button type="button" class="pill mic-preset" data-dist="die" aria-pressed="false">Fair Die</button>
        <button type="button" class="pill mic-preset" data-dist="exp" aria-pressed="false">Skewed (Exp)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-microscope" class="viz-canvas" style="height: 305px;"
        aria-label="Side-by-side panels showing the exact sampling distribution of the sample mean collapsing to a spike at mu on the left, while the zoomed-in standardized version locks onto the Standard Normal bell on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="running-mean"><span class="swatch" id="sw-mic-dist"></span>Exact distribution of $\bar{X}_n / Z_n$</span>
        <span class="legend-item" data-hl="zoom-window"><span class="swatch" id="sw-mic-win"></span>Microscope zoom window</span>
        <span class="legend-item" data-hl="normal-limit"><span class="swatch" id="sw-mic-norm" style="height:2px;border-top:2px dashed;background:none;"></span>Normal $\mathcal{N}(0,1)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="mic-play-btn" aria-pressed="true">Pause</button>
      </div>
      <div class="control-item" data-hl="zoom-window" style="min-width: 190px; max-width: 280px; flex: 1;">
        <div class="control-label">
          <span>Sample Size n</span>
          <span class="control-val" id="val-mic-n">n = 1</span>
        </div>
        <input id="sl-mic-n" type="range" min="1" max="80" step="1" value="1" />
      </div>
      <div class="viz-readout" id="mic-readout"></div>
    </div>
    <div class="eq-bridge" id="mic-eq"></div>
  </div>

  <div class="aha-box">
    <span class="aha-label">One Sentence to Remember Both Theorems Forever</span>
    The <strong>Law of Large Numbers</strong> tells you the <em>destination</em>
    ($\bar{X}_n \to \mu$). The <strong>Central Limit Theorem</strong>
    puts a $\sqrt{n}\times$ microscope on that destination and tells you the
    <em>exact shape and speed</em> of the shrinking error around &mu;
    (<code>Normal</code>, width $\sigma/\sqrt{n}$).
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; See both camera lenses side by side (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ll-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ll-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ll-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(1); n &lt;- 40
xbar &lt;- replicate(30000, mean(rexp(n, rate = 1)))   # mu = 1, sigma = 1
z    &lt;- (xbar - 1) / (1 / sqrt(n))                  # sqrt(n) microscope!
par(mfrow = c(1, 2))
hist(xbar, breaks = 50, freq = FALSE, xlim = c(0, 3), main = "LLN (Wide-Angle)")
hist(z,    breaks = 50, freq = FALSE, xlim = c(-4, 4), main = "CLT (Zoomed)")
curve(dnorm(x), add = TRUE, col = "#D95F02", lwd = 2, lty = 2)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ll-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(1); n = 40
xbar = rng.exponential(1.0, (30_000, n)).mean(axis=1)  # mu = 1, sigma = 1
z    = (xbar - 1) / (1 / np.sqrt(n))                   # sqrt(n) microscope!
fig, ax = plt.subplots(1, 2, figsize=(8, 3))
ax[0].hist(xbar, bins=50, density=True); ax[0].set_xlim(0, 3); ax[0].set_title("LLN")
ax[1].hist(z, bins=50, density=True); ax[1].set_xlim(-4, 4); ax[1].set_title("CLT")
xs = np.linspace(-4, 4, 200)
ax[1].plot(xs, np.exp(-0.5 * xs**2) / np.sqrt(2 * np.pi), "--", color="#D95F02")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">5.3</span>The Square-Root Tax: Why Halving Error Costs 4&times; the Data</h2>
  <p>
    Why does the microscope zoom by $\sqrt{n}$ instead of $n$? Because
    independent random errors partly cancel: the spread of the <strong>sum</strong> grows
    like $\sigma\sqrt{n}$, not $n\sigma$. When you divide by
    $n$ to take the average, you get $\sigma\sqrt{n} / n = \sigma/\sqrt{n}$.
  </p>
  <p>
    That square root creates a steep practical tax on every poll,
    <a href="#/topic/ab-testing-and-power">A/B test</a>, and clinical trial:
    <strong>to cut your margin of error in half, you must collect 4&times; as much
    data.</strong> Drag the slider or click the milestone buttons below:
  </p>

  $$\hl{margin-error}{blue}{\mathrm{ME}(n) = \frac{2\sigma}{\sqrt{n}}} \;\implies\; \hl{four-x-cost}{teal}{\mathrm{ME}(4n) = \frac{1}{2}\,\mathrm{ME}(n)}$$

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Diminishing Returns of Sample Size &mdash; Margin of Error ($2\sigma/\sqrt{n}$)</span>
      <div class="viz-presets" role="group" aria-label="Sample size milestones">
        <button type="button" class="pill sq-btn" data-n="25">n = 25</button>
        <button type="button" class="pill sq-btn" data-n="100">n = 100</button>
        <button type="button" class="pill sq-btn" data-n="400">n = 400</button>
        <button type="button" class="pill sq-btn" data-n="1600">n = 1,600</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-sqrt-tax" class="viz-canvas" style="height: 255px;"
        aria-label="Curve showing margin of error 2 over square root of n falling sharply at small n and flattening at large n, comparing n and 4n"></canvas>
    </div>
    <div class="viz-actions">
      <div class="control-item" data-hl="margin-error" style="min-width: 210px; max-width: 340px; flex: 1;">
        <div class="control-label">
          <span>Sample Size n (standardized &sigma; = 1)</span>
          <span class="control-val" id="val-tax-n">n = 100</span>
        </div>
        <input id="sl-tax-n" type="range" min="16" max="2000" step="4" value="100" />
      </div>
      <div class="viz-readout" id="tax-readout"></div>
    </div>
  </div>

  <div class="aha-box">
    <span class="aha-label">Jaynes&rsquo; Caveat: Fresh Information vs. Raw Sample Size</span>
    As E.&nbsp;T. Jaynes stresses in <em>Probability Theory: The Logic of Science</em>
    (Ch.&nbsp;7 &amp; 18), the $4\times$ square-root tax assumes every new observation
    carries genuinely <em>independent</em> information. When draws are correlated or
    sticky (as in time series or MCMC), variance inflates and your effective sample size
    $n_{\mathrm{eff}}$ shrinks sharply below raw $n$&mdash;see that widened funnel live
    in <a href="#/topic/periodic-table-limit-laws">The Periodic Table of Limit Laws</a>
    and <a href="#/topic/markov-chains-and-mixing">Markov Chains &amp; Mixing</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify the 4&times; rule directly (5 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ll-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ll-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ll-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>ns &lt;- c(25, 100, 400, 1600)
set.seed(42)
sim_se &lt;- sapply(ns, function(n) sd(replicate(5000, mean(rnorm(n)))))
data.frame(n = ns, exact_SE = 1 / sqrt(ns), sim_SE = round(sim_se, 3),
           margin_2SE = round(2 / sqrt(ns), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ll-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42)
for n in [25, 100, 400, 1600]:
    sim_se = rng.normal(size=(5000, n)).mean(axis=1).std()
    print(f"n={n:4d}  exact_SE={1/np.sqrt(n):.3f}  sim_SE={sim_se:.3f}  2SE={2/np.sqrt(n):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">5.4</span>Check Your Intuition</h2>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      1. You flip a fair coin and get <strong>8 Heads in a row</strong>. By the Law of Large
      Numbers, what is most likely to happen over the <em>next</em> 100 flips?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Roughly 58 Tails and 42 Heads so the total count balances back to 50/50.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Roughly 50 Heads and 50 Tails &mdash; the early streak simply gets diluted in the average.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Roughly 58 Heads and 42 Tails because Heads has momentum.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="c">
    <p class="quiz-q">
      2. A survey of <strong>100 people</strong> gives a margin of error of
      <strong>&plusmn;4 percentage points</strong>. How many people do you need to shrink
      that margin of error to <strong>&plusmn;2 percentage points</strong>?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        150 people (50% more data).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        200 people (2&times; the data).
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        400 people (4&times; the data, because of $1/\sqrt{n}$).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
