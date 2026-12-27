<section class="prose">
  <h2><span class="sec-num">3.1</span>Chop the Timeline Finer: From Binomial Coins to the Poisson Limit</h2>
  <p>
    Probability distributions are not a random zoo of formulas to memorize. Almost
    every classic family is just a <strong>simple story</strong> played on a timeline.
  </p>
  <p>
    Start with one minute of web traffic expecting an average of $\lambda$ clicks.
    Chop that minute into $n$ tiny slots, and flip a biased coin with chance
    $p = \lambda/n$ inside each slot. The total count is
    $X \sim \mathrm{Bin}(n, \lambda/n)$—keeping its balance point pinned at
    $\mathbb{E}[X] = np = \lambda$ (see
    <a href="#/topic/expectation-balance-beam">Random Variables as Mass &amp; Expectation as a Balance Beam</a>).
    Now slice the minute finer and finer ($n \to \infty$): the Binomial bars lock straight
    onto the <strong>Poisson</strong> lollipops:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Unified Timeline &mdash; Binomial($n, \lambda/n$) Converging to Poisson($\lambda$)</span>
      <div class="viz-presets" role="group" aria-label="Binomial to Poisson presets">
        <button type="button" class="pill bp-preset" data-bp="rare" aria-pressed="true">Rare Clicks (&lambda;=3, n=12)</button>
        <button type="button" class="pill bp-preset" data-bp="limit" aria-pressed="false">Poisson Limit (&lambda;=3, n=200)</button>
        <button type="button" class="pill bp-preset" data-bp="busy" aria-pressed="false">Busy Traffic (&lambda;=9, n=150)</button>
        <button type="button" class="pill bp-preset" data-bp="crowded" aria-pressed="false">Crowded Slots (&lambda;=8, n=10)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bin-pois" class="viz-canvas" style="height: 315px;"
        aria-label="Top timeline showing a simulated minute divided into n slots with random arrivals, above a probability mass chart comparing Binomial bars against Poisson lollipops"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-bp-bin"></span>Exact $\mathrm{Bin}(n, \lambda/n)$ bars</span>
        <span class="legend-item" data-hl="poisson-limit"><span class="swatch" id="sw-bp-pois"></span>Exact $\mathrm{Pois}(\lambda)$ limit</span>
        <span class="legend-item" data-hl="per-slot-prob"><span class="swatch" id="sw-bp-pulse"></span>Simulated arrival slot</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="bp-reroll-btn">New Random Minute</button>
      </div>
      <div class="viz-readout" id="bp-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Expected clicks $\lambda$</span>
          <span class="control-val" id="val-lam">3.0</span>
        </div>
        <input id="sl-lam" type="range" min="0.5" max="10.0" step="0.5" value="3.0" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Time slots $n$</span>
          <span class="control-val" id="val-n">12</span>
        </div>
        <input id="sl-n" type="range" min="10" max="200" step="1" value="12" />
      </div>
    </div>
    <div class="eq-bridge" id="bp-eq"></div>
  </div>

  $$\mathbb{P}(X = k) = \binom{n}{k}\left(\hl{per-slot-prob}{teal}{\frac{\lambda}{n}}\right)^k\hl{silent-slots}{blue}{\left(1 - \frac{\lambda}{n}\right)^{n-k}} \xrightarrow{n \to \infty} \hl{poisson-limit}{amber}{\frac{\lambda^k e^{-\lambda}}{k!}}$$

  <div class="aha-box">
    <span class="aha-label">Where Poisson Works &mdash; &amp; Where It Breaks</span>
    As $n$ climbs and per-slot probability $p = \lambda/n$ shrinks, the Binomial variance
    $np(1 - p) = \lambda(1 - \lambda/n)$ approaches $\lambda$—so a Poisson count has the
    iconic signature <strong>$\mathrm{Var}(X) = \mathbb{E}[X] = \lambda$</strong>. Click
    <strong>Crowded Slots ($\lambda = 8, n = 10$)</strong> to see the story break: each
    slot has an 80% chance of firing, capping Binomial strictly at $k = 10$, while Poisson
    spills past 10 with much wider variance. In real data, bursty or clustered arrivals
    cause <em>overdispersion</em> ($\mathrm{Var}(X) > \mathbb{E}[X]$)—a signal that
    events are no longer independent coin flips.
  </div>

  <div class="aha-box">
    <span class="aha-label">MacKay&rsquo;s Laplace Rule of Succession (Zero-Count Smoothing)</span>
    Suppose you observe $k$ clicks or successes in $n$ independent coin-flip trials. What
    probability should you assign to the next trial? Naive frequency $k/n$ declares
    <em>exact impossibility</em> whenever $k = 0$&mdash;a fatal blunder in rare-event
    prediction. As David MacKay shows in <em>Information Theory, Inference, and Learning
    Algorithms</em> (Ch.&nbsp;3), starting from a flat $\mathrm{Beta}(1, 1)$ prior
    updates smoothly to $\frac{k + 1}{n + 2}$, the exact root of Laplace smoothing in
    Naive Bayes and language models. Watch that prior-to-posterior shift directly in
    <a href="#/topic/likelihood-and-surprise">Turning Probability Backwards: Likelihood, Surprise &amp; Information</a>
    and <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating: Sliding Beliefs</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Compare Bin($n, \lambda/n$) and Pois($\lambda$) in 6 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ds-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ds-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ds-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>lam &lt;- 3; n &lt;- 200; k &lt;- 0:15
bin_p  &lt;- dbinom(k, size = n, prob = lam / n)
pois_p &lt;- dpois(k, lambda = lam)
tv &lt;- 0.5 * sum(abs(bin_p - pois_p))       # total variation distance
c(max_diff = max(abs(bin_p - pois_p)), TV = tv)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ds-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
lam, n, k = 3.0, 200, np.arange(16); p = lam / n
bin_p  = np.array([math.exp(math.lgamma(n+1)-math.lgamma(i+1)-math.lgamma(n-i+1)+i*math.log(p)+(n-i)*math.log(1-p)) for i in k])
pois_p = np.array([math.exp(i*math.log(lam) - lam - math.lgamma(i+1)) for i in k])
print(f"max_diff={np.max(np.abs(bin_p - pois_p)):.5f}  TV={0.5*np.sum(np.abs(bin_p - pois_p)):.5f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">3.2</span>Turn the Camera Sideways: Waiting Clocks ($\mathrm{Exp}$ &amp; $\mathrm{Gamma}$)</h2>
  <p>
    Once arrivals run continuously at rate $\lambda$, you can ask <strong>two different
    questions about the exact same timeline</strong>:
  </p>
  <ul>
    <li><strong>Count question (discrete):</strong> &ldquo;How many clicks land before time $t$?&rdquo; &rarr; $N(t) \sim \mathrm{Pois}(\lambda t)$.</li>
    <li><strong>Clock question (continuous):</strong> &ldquo;How long must I wait until the $k$th click?&rdquo; &rarr; $T_1 \sim \mathrm{Exp}(\lambda)$, and in general $T_k \sim \mathrm{Gamma}(k, \lambda)$.</li>
  </ul>
  <p>
    Drag $k$ from 1 up to 10 below and watch the sharp Exponential cliff soften into a
    right-skewed hill—and gradually approach a symmetric bell as you stack $k$ independent
    waiting clocks end-to-end:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Same Stream, Waiting Question &mdash; Exponential ($k=1$) to Gamma ($k \ge 2$)</span>
      <div class="viz-presets" role="group" aria-label="Waiting clock presets">
        <button type="button" class="pill clk-preset" data-clk="first" aria-pressed="true">1st Click &mdash; Exp(&lambda;)</button>
        <button type="button" class="pill clk-preset" data-clk="third" aria-pressed="false">3rd Click &mdash; Gamma(3,&lambda;)</button>
        <button type="button" class="pill clk-preset" data-clk="eighth" aria-pressed="false">8th Click &mdash; Bell Emerging</button>
        <button type="button" class="pill clk-preset" data-clk="fast" aria-pressed="false">Fast Stream (k=2, &lambda;=5)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-clock" class="viz-canvas" style="height: 315px;"
        aria-label="Split canvas showing six simulated Poisson arrival timelines highlighting the wait to the kth click alongside a 2,000-trial histogram matched by the exact Gamma density curve"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-clk-hist"></span>2,000 simulated waits $T_k$</span>
        <span class="legend-item" data-hl="memoryless-reset"><span class="swatch" id="sw-clk-pdf"></span>Exact density ($\mathrm{Exp}$ / $\mathrm{Gamma}$)</span>
        <span class="legend-item"><span class="swatch" id="sw-clk-mu" style="height:2px;border-top:2px dashed;background:none;"></span>Mean wait $\mathbb{E}[T_k] = k/\lambda$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="clk-reroll-btn">Simulate New Streams</button>
      </div>
      <div class="viz-readout" id="clk-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Target click $k$</span>
          <span class="control-val" id="val-k">k = 1</span>
        </div>
        <input id="sl-k" type="range" min="1" max="10" step="1" value="1" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Arrival rate $\lambda$</span>
          <span class="control-val" id="val-rate">2.00 / min</span>
        </div>
        <input id="sl-rate" type="range" min="0.50" max="5.00" step="0.25" value="2.00" />
      </div>
    </div>
    <div class="eq-bridge" id="clk-eq"></div>
  </div>

  <div class="aha-box">
    <span class="aha-label">Count&ndash;Wait Duality &amp; Why Only $k = 1$ Is Memoryless</span>
    Waiting <em>more</em> than $t$ minutes for the $k$th click is literally the same event
    as seeing <em>fewer than $k$</em> clicks before time $t$:
    $$\mathbb{P}(T_k > t) = \hl{count-wait-duality}{teal}{\mathbb{P}\!\left(N(t) < k\right)}$$
    When $k = 1$, that gives $\mathbb{P}(T_1 > t) = e^{-\lambda t}$. Because the stream
    has zero memory of the past, waiting 15 silent minutes buys you <strong>zero
    progress</strong> toward the next arrival:
    $$\mathbb{P}(T_1 > s + t \mid T_1 > s) = \hl{memoryless-reset}{amber}{\mathbb{P}(T_1 > t)}$$
    For $k \ge 2$, however, $T_k$ is the sum of $k$ independent $\mathrm{Exp}(\lambda)$
    gaps—so partial clicks <em>do</em> count as progress, lifting the density away from
    zero and smoothing it into a bell, the exact repeated-addition preview developed in
    <a href="#/topic/convolution-and-clt">What Really Is a Convolution?</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify Count&ndash;Wait Duality &amp; Gamma sums in 6 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ds-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ds-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ds-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(11); k &lt;- 3; lam &lt;- 2; t &lt;- 1.5
wait_exact  &lt;- pgamma(t, shape = k, rate = lam, lower.tail = FALSE)
count_exact &lt;- ppois(k - 1, lambda = lam * t)
T_k &lt;- replicate(20000, sum(rexp(k, rate = lam)))
c(wait = wait_exact, count = count_exact, sim = mean(T_k &gt; t))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ds-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
rng = np.random.default_rng(11); k, lam, t = 3, 2.0, 1.5
count_exact = sum((lam * t)**j * math.exp(-lam * t) / math.factorial(j) for j in range(k))
T_k = rng.exponential(1 / lam, size=(20_000, k)).sum(axis=1)
print(f"count_exact={count_exact:.4f}  sim_wait={(T_k &gt; t).mean():.4f}  mean={T_k.mean():.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">3.3</span>Twin Bells &amp; Maximum Entropy: Normal vs. Logistic</h2>
  <p>
    At first glance, the <strong>Normal</strong> bell $\mathcal{N}(0, 1)$ and the
    <strong>Logistic</strong> bell (the derivative of the sigmoid curve
    $\sigma(x) = (1 + e^{-x})^{-1}$) look almost identical. Match their standard
    deviations by setting the Logistic scale to $s = \sqrt{3}/\pi \approx 0.5513$, and
    they hug closely across the middle—yet zoom into the tails via
    <strong>Log-Density</strong> and a dramatic gap opens up:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Normal vs. Logistic Twin Bells &mdash; Linear Body, Very Different Tails</span>
      <div class="viz-presets" role="group" aria-label="Twin bell view mode">
        <button type="button" class="pill bell-mode" data-bell-mode="pdf" aria-pressed="true">PDF Overlay</button>
        <button type="button" class="pill bell-mode" data-bell-mode="logpdf" aria-pressed="false">Log-Density (Tail Zoom)</button>
        <button type="button" class="pill bell-mode" data-bell-mode="cdf" aria-pressed="false">CDF &amp; Sigmoid</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bells" class="viz-canvas" style="height: 310px;"
        aria-label="Comparison chart of Standard Normal and Logistic distributions across PDF, log-density tail zoom, and CDF views with a movable tail probe at z"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="normal-quad-tail"><span class="swatch" id="sw-bell-norm"></span>Standard Normal $\mathcal{N}(0, 1)$</span>
        <span class="legend-item" data-hl="logistic-lin-tail"><span class="swatch" id="sw-bell-log"></span>Logistic ($s = \sqrt{3}/\pi$ when matched)</span>
        <span class="legend-item"><span class="swatch" id="sw-bell-probe" style="height:2px;border-top:2px dashed;background:none;"></span>Tail probe $z$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="bell-match-btn" aria-pressed="true">Match SD = 1</button>
      </div>
      <div class="viz-readout" id="bell-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Tail probe $z$</span>
          <span class="control-val" id="val-z">2.0</span>
        </div>
        <input id="sl-z" type="range" min="0.0" max="4.5" step="0.1" value="2.0" />
      </div>
    </div>
    <div class="eq-bridge" id="bell-eq"></div>
  </div>

  <div class="aha-box">
    <span class="aha-label">Jaynes&rsquo; Maximum Entropy &amp; Why Statisticians Love Both Bells</span>
    In <em>Probability Theory: The Logic of Science</em>, E.&nbsp;T. Jaynes shows that
    many &ldquo;classic&rdquo; distributions are simply the <strong>least-presumptuous
    (maximum-entropy)</strong> shapes compatible with one or two facts:
    <ul style="margin: 0.45rem 0 0; padding-left: 1.25rem;">
      <li>Only bounded range $[a, b]$ &rarr; <strong>Uniform</strong>.</li>
      <li>Positive line $[0, \infty)$ + known mean &rarr; <strong>Exponential</strong>.</li>
      <li>Entire real line $\mathbb{R}$ + known mean &amp; variance &rarr; <strong>Normal</strong> ($\log p(z) \sim \hl{normal-quad-tail}{blue}{-\tfrac{1}{2}z^2}$, super-thin tails).</li>
    </ul>
    The Logistic curve gives up the Normal&rsquo;s quadratic tail drop for linear log-tails
    ($\log p(z) \sim \hl{logistic-lin-tail}{amber}{-|z|/s}$, mildly heavier outliers)&mdash;and earns a priceless gift: its
    exact CDF is the elementary sigmoid $(1 + e^{-z/s})^{-1}$, which powers
    <a href="#/topic/regression-odds-and-roc">Probability Meets Decisions: Regression, Odds &amp; Classification</a>.
    Explore the unifying algebra behind all these families in
    <a href="#/topic/exponential-families">Exponential Families</a> and
    <a href="#/topic/entropy-kl-divergence">Entropy, Cross-Entropy &amp; KL Divergence</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Compare Normal &amp; Logistic tail probabilities in 6 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ds-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ds-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ds-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>z &lt;- c(1, 2, 3, 4); s &lt;- sqrt(3) / pi      # matches SD = 1
norm_tail &lt;- pnorm(z, lower.tail = FALSE)
log_tail  &lt;- plogis(z, scale = s, lower.tail = FALSE)
data.frame(z = z, normal = round(norm_tail, 6),
           logistic = round(log_tail, 6),
           ratio = round(log_tail / norm_tail, 2))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ds-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
s = math.sqrt(3) / math.pi                 # matches SD = 1
for z in (1, 2, 3, 4):
    norm_t = 0.5 * math.erfc(z / math.sqrt(2))
    log_t  = 1.0 / (1.0 + math.exp(z / s))
    print(f"z={z}  normal={norm_t:.6f}  logistic={log_t:.6f}  ratio={log_t/norm_t:.2f}x")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">3.4</span>Check Your Intuition</h2>
  <p>
    Picture the timeline, the waiting clock, and the log-density zoom before clicking:
  </p>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      1. Support tickets arrive as a Poisson stream at rate $\lambda = 4$ per hour (mean
      wait 15 minutes). You watch the screen for <strong>15 silent minutes</strong> with
      zero tickets. How long should you expect to wait from <em>right now</em> for the next
      ticket?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        About 0 minutes &mdash; one is &ldquo;overdue&rdquo; right now.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Still 15 minutes &mdash; the Exponential clock has no memory of silent waiting.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        30 minutes &mdash; the quiet stretch predicts a slower rate.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="c">
    <p class="quiz-q">
      2. Compare Standard Normal $\mathcal{N}(0, 1)$ against the variance-matched Logistic
      bell ($s = \sqrt{3}/\pi$) far out at $z = 4$. Which assigns a <strong>larger</strong>
      tail probability $\mathbb{P}(Z > 4)$, and why?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Normal, because it is slightly shorter at the center ($z = 0$).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        They are identical at $z = 4$ because both have $\mathrm{SD} = 1$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Logistic, because its log-density falls linearly ($-|z|/s$) instead of quadratically ($-\tfrac{1}{2}z^2$).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
