<section class="prose">
  <h2><span class="sec-num">4.1</span>The Secret Grid: Why There Is a Minus Sign in $g(s - x)$</h2>
  <p>
    Start with the simplest possible sum of two random variables: rolling two dice,
    $X$ and $Y$, and asking for the probability that they add up to a target
    total $s$.
  </p>
  <p>
    Lay out all 36 pairs $(x, y)$ in a $6 \times 6$ grid. To keep the sum pinned
    at $s$, every time Die 1 steps <strong>right by $+1$</strong>, Die 2 is forced to
    step <strong>down by $-1$</strong> so that $y = s - x$. That traces
    a single <strong>diagonal stripe</strong> across the grid:
  </p>

  $$\hl{sum-prob}{purple}{\mathbb{P}(X + Y = s)} = \sum_x \mathbb{P}(X = x)\,\hl{anti-diag}{purple}{\mathbb{P}(Y = s - x)}$$

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Two-Dice Sum Grid &mdash; Anti-Diagonal Slice $x + y = s$</span>
      <div class="viz-presets" role="group" aria-label="Dice preset">
        <button type="button" class="pill dice-preset" data-dice="fair" aria-pressed="true">Fair + Fair</button>
        <button type="button" class="pill dice-preset" data-dice="loaded" aria-pressed="false">Loaded + Fair</button>
        <button type="button" class="pill dice-preset" data-dice="ushape" aria-pressed="false">U-Shaped + U-Shaped</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-dice-grid" class="viz-canvas" style="height: 290px;"
        aria-label="Split canvas showing a 6 by 6 grid of two dice outcomes with the anti-diagonal x plus y equals s highlighted on the left, and the resulting sum distribution bar chart on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="anti-diag"><span class="swatch" id="sw-d-active"></span>Active diagonal ($x + y = s$)</span>
        <span class="legend-item"><span class="swatch" id="sw-d-cell"></span>Other pairs (shaded by probability)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="dice-play-btn" aria-pressed="false">Sweep s</button>
      </div>
      <div class="control-item" data-hl="anti-diag" style="min-width: 190px; max-width: 280px; flex: 1;">
        <div class="control-label">
          <span>Target Sum s</span>
          <span class="control-val" id="val-dice-s">s = 7</span>
        </div>
        <input id="sl-dice-s" type="range" min="2" max="12" step="1" value="7" />
      </div>
      <div class="viz-readout" id="dice-readout"></div>
    </div>
    <div class="eq-bridge" id="dice-eq"></div>
  </div>

  <div class="aha-box">
    <span class="aha-label">The Minus Sign Mystery, Solved</span>
    The discrete convolution formula
    $\mathbb{P}(X + Y = s) = \sum_x \mathbb{P}(X = x) \cdot \mathbb{P}(Y = s - x)$
    isn't doing anything exotic. It is just <strong>walking down the diagonal stripe</strong>
    where $x + y = s$ and adding up the probabilities of the cells it crosses.
    The minus sign in $s - x$ simply enforces <em>&ldquo;if $x$ goes up, $y$ must go
    down to keep the sum constant.&rdquo;</em>
  </div>

  <p>
    Try clicking <strong>U-Shaped + U-Shaped</strong> and sweeping $s$: the
    sum of two identical U-shapes suddenly sprouts <strong>three peaks</strong> (at 2, 7, and
    12)—the diagonal through the middle catches two high corners hitting each other!
  </p>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact discrete convolution in 5 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cv-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cv-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cv-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>p1 &lt;- rep(1/6, 6)                              # Fair Die 1 (faces 1..6)
p2 &lt;- rep(1/6, 6)                              # Fair Die 2 (faces 1..6)
sum_probs &lt;- convolve(p1, rev(p2), type = "open")  # rev() flips p2 into y = s - x!
names(sum_probs) &lt;- 2:12
round(sum_probs, 4)                            # peaks at s = 7: 0.1667 (6/36)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cv-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
p1 = np.full(6, 1 / 6)                         # Fair Die 1 (faces 1..6)
p2 = np.full(6, 1 / 6)                         # Fair Die 2 (faces 1..6)
sum_probs = np.convolve(p1, p2)                # auto-flips p2 (unlike R!)
print(dict(zip(range(2, 13), np.round(sum_probs, 4).tolist())))
# peaks at s = 7: 0.1667 (6/36)</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">4.2</span>Two Ways to See Continuous Convolution: Flip &amp; Slide vs. Stamp &amp; Stack</h2>
  <p>
    Replace dice with smooth continuous densities $f$ and $g$, and the sum
    becomes the famous integral $(f * g)(s) = \int f(x)\,g(s - x)\,dx$.
    Most textbooks show only <strong>one</strong> picture of it—the mechanical <em>"flip
    and slide"</em> overlap scanner. Yet there is a second, far more intuitive picture that
    computes the <strong>exact same curve</strong>: <em>"stamp and stack."</em>
  </p>
  <p>
    Toggle between both views below. For the ultimate lightbulb moment, click
    <strong>Two Spikes * Bell</strong> and switch to <strong>Stamp &amp; Stack</strong>:
  </p>

  $$\hl{conv-output}{purple}{(f * g)(s)} = \int_{-\infty}^{\infty} \hl{base-density}{blue}{f(x)}\,\hl{flipped-kernel}{amber}{g(s - x)}\,dx$$

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Continuous Convolution Lab &mdash; Same Integral, Two Mental Models</span>
      <div class="viz-presets" role="group" aria-label="Convolution view mode">
        <button type="button" class="pill conv-mode" data-mode="flip" aria-pressed="true">Flip &amp; Slide (Overlap)</button>
        <button type="button" class="pill conv-mode" data-mode="stamp" aria-pressed="false">Stamp &amp; Stack (Blur)</button>
      </div>
    </div>
    <div class="viz-body">
      <div class="viz-presets" style="margin-bottom: 0.65rem;" role="group" aria-label="Function pair">
        <button type="button" class="pill conv-pair" data-pair="box_box" aria-pressed="true">Box * Box</button>
        <button type="button" class="pill conv-pair" data-pair="box_skew" aria-pressed="false">Box * Skewed</button>
        <button type="button" class="pill conv-pair" data-pair="spikes_bell" aria-pressed="false">Two Spikes * Bell</button>
      </div>
      <canvas id="canvas-conv-lab" class="viz-canvas" style="height: 310px;"
        aria-label="Two-band canvas showing either flipped sliding overlap f(x)g(s-x) or stamped translucent copies of g on top, and the exact convolution curve (f * g)(s) on the bottom"></canvas>
      <div class="legend-row" id="conv-legend"></div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="conv-play-btn" aria-pressed="true">Pause</button>
      </div>
      <div class="control-item" data-hl="flipped-kernel" style="min-width: 190px; max-width: 280px; flex: 1;">
        <div class="control-label">
          <span id="conv-sl-label">Shift s</span>
          <span class="control-val" id="val-conv-s">s = 0.00</span>
        </div>
        <input id="sl-conv-s" type="range" min="-3.4" max="3.4" step="0.05" value="0" />
      </div>
      <div class="viz-readout" id="conv-readout"></div>
    </div>
  </div>

  <div class="aha-box">
    <span class="aha-label">One Operation, Four Entire Fields</span>
    When you convolve <strong>Two Spikes</strong> with a <strong>Bell</strong>, you literally
    stamp one copy of the bell at each spike. A continuous density $f$ is just a
    dense fence of tiny spikes—so convolving $f * g$ replaces <strong>every point
    of $f$ with a scaled copy of $g$ and sums the overlapping pile</strong>:
    <ul style="margin: 0.45rem 0 0; padding-left: 1.25rem;">
      <li><strong>Probability:</strong> jitter every outcome of $X$ by random shape $Y$ and add the shadows.</li>
      <li><strong>Images &amp; <a href="#/topic/cnns-and-convolution">CNNs</a>:</strong> replace every pixel with a little blur halo (or edge filter) and add them up. <em>Zero-Lies note:</em> deep-learning CNN layers typically compute unflipped cross-correlation $\sum_{u,v} I[i+u, j+v]\,K[u,v]$ rather than flipped convolution (identical up to a $180^\circ$ kernel flip during training).</li>
      <li><strong>Audio reverb:</strong> every instant of a song leaves a fading cathedral echo $g$; the room sound is all overlapping echoes summed.</li>
      <li><strong>Polynomials:</strong> multiplying coefficients of $a(t)\cdot b(t)$ collects every pair $(i, j)$ with $i + j = s$—discrete convolution!</li>
    </ul>
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Numerical continuous convolution in 6 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cv-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cv-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cv-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>dx &lt;- 0.02; x &lt;- seq(-4, 4, by = dx)
f  &lt;- ifelse(abs(x) &lt;= 1, 0.5, 0)              # Box on [-1, 1], area = 1
g  &lt;- ifelse(abs(x) &lt;= 1, 0.5, 0)              # Second Box on [-1, 1], area = 1
fg &lt;- convolve(f, rev(g), type = "open") * dx  # exact triangle on [-2, 2]!
s  &lt;- seq(-8, 8, by = dx)
plot(s, fg, type = "l", xlim = c(-3, 3), ylab = "(f * g)(s)")</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cv-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np, matplotlib.pyplot as plt
dx = 0.02; x = np.arange(-4, 4 + dx / 2, dx)
f  = np.where(np.abs(x) &lt;= 1, 0.5, 0.0)        # Box on [-1, 1], area = 1
g  = np.where(np.abs(x) &lt;= 1, 0.5, 0.0)        # Second Box on [-1, 1], area = 1
fg = np.convolve(f, g) * dx                    # exact triangle on [-2, 2]!
s  = np.linspace(-8, 8, len(fg))
plt.plot(s, fg); plt.xlim(-3, 3); plt.ylabel("(f * g)(s)")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">4.3</span>Repeat the Stamp Machine: The Central Limit Theorem</h2>
  <p>
    Now imagine running that <strong>Stamp &amp; Stack</strong> blur machine over and over:
    take a shape, jitter it across a copy of itself, rescale by $1/\sqrt{n}$ so
    the width stays fixed at 1 standard deviation, and repeat.
  </p>
  <p>
    Watch what happens to three completely non-Normal shapes—<strong>Box</strong> (sharp 90&deg;
    corners), <strong>Skewed</strong> (vertical cliff), and <strong>Twin Peaks</strong>
    (deep middle valley). Nothing here is pre-calculated: on every drop, the simulation draws
    $n - 1$ real random numbers, stamps a copy of the original shape at that
    random shift in the top strip, and updates the bottom curve as the live running average of
    all stamps dropped so far. Click <strong>Cauchy</strong> to see why finite variance
    matters—wild off-screen outliers keep hijacking the sum, so the average <em>never</em>
    settles down:
  </p>

  $$Z_n = \frac{\sum_{k=1}^{n} (X_k - \mu)}{\hl{clt-scale}{blue}{\sigma\sqrt{n}}} \;\xrightarrow{\;d\;}\; \hl{clt-limit}{amber}{\mathcal{N}(0, 1)}$$

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Repeated Convolution &mdash; Live Random Stamping</span>
      <div class="viz-presets" role="group" aria-label="CLT base shape">
        <button type="button" class="pill clt-shape" data-shape="box" aria-pressed="true">Box</button>
        <button type="button" class="pill clt-shape" data-shape="exp" aria-pressed="false">Skewed</button>
        <button type="button" class="pill clt-shape" data-shape="bimodal" aria-pressed="false">Twin Peaks</button>
        <button type="button" class="pill clt-shape" data-shape="cauchy" aria-pressed="false">Cauchy</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-clt" class="viz-canvas" style="height: 340px;"
        aria-label="Live Monte Carlo animation dropping randomly shifted copies of a non-Normal density whose running average emerges as the Standard Normal bell curve"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-clt-copy"></span>Newest / recent random stamps</span>
        <span class="legend-item" data-hl="clt-scale"><span class="swatch" id="sw-clt-shadow"></span>Emergent average $\hat{f}(z)$ of $M$ stamps</span>
        <span class="legend-item" data-hl="clt-limit"><span class="swatch" id="sw-clt-norm" style="height:2px;border-top:2px dashed;background:none;"></span>Normal $\mathcal{N}(0,1)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="clt-play-btn" aria-pressed="true">Pause</button>
        <button type="button" class="btn-secondary" id="clt-step-btn">+1 Stamp</button>
        <button type="button" class="btn-secondary" id="clt-clear-btn">Clear</button>
      </div>
      <div class="control-item" data-hl="clt-scale" style="min-width: 175px; max-width: 260px; flex: 1;">
        <div class="control-label">
          <span>Summed copies (n)</span>
          <span class="control-val" id="val-clt-n">n = 4</span>
        </div>
        <input id="sl-clt-n" type="range" min="1" max="16" step="1" value="4" />
      </div>
      <div class="viz-readout" id="clt-status">M = 0 stamps</div>
    </div>
  </div>

  <p>
    Think of the Normal distribution as an <strong>idealized attractor</strong>: just as real
    measurements are finite rational numbers approximated by the real line $\mathbb{R}$,
    finite messy sums approach the smooth Gaussian limit—fast in the belly, slower in the
    extreme tails. When variance blows up, the sum heads for other members of the
    <a href="#/topic/periodic-table-limit-laws">Periodic Table of Limit Laws</a>.
  </p>

  <p>
    E.&nbsp;T. Jaynes (<em>Probability Theory</em>, Ch.&nbsp;7) highlights a remarkable second
    road to the exact same bell: if all you know about a quantity is its mean and variance,
    the Gaussian is also the distribution of <strong>maximum entropy</strong> &mdash; the
    shape that assumes the least beyond those two facts. David MacKay
    (<em>Information Theory, Inference, and Learning Algorithms</em>, Ch.&nbsp;2 &amp; 8)
    frames repeated convolution as an <strong>entropy-increasing arrow</strong>: every
    Stamp &amp; Stack blur smears information and raises differential entropy until
    variance-normalized sums hit that maximum-entropy Gaussian ceiling. See that dual
    construction inside
    <a href="#/topic/entropy-kl-divergence">Entropy, Cross-Entropy &amp; KL Divergence</a>.
  </p>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify standardized sums converge to N(0, 1) (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cv-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cv-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cv-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(123); n &lt;- 16
# Try runif(n, -sqrt(3), sqrt(3)) [Box] or rexp(n) - 1 [Skewed]
z &lt;- replicate(50000, sum(rexp(n) - 1) / sqrt(n))
hist(z, breaks = 60, freq = FALSE, main = "n = 16 Standardized Exponential Sums")
curve(dnorm(x), add = TRUE, col = "#D95F02", lwd = 2, lty = 2)
c(mean = mean(z), sd = sd(z))                 # approx mean = 0, sd = 1</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cv-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(123); n = 16
# Try rng.uniform(-np.sqrt(3), np.sqrt(3), (50_000, n)) [Box]
z = (rng.exponential(1.0, (50_000, n)) - 1).sum(axis=1) / np.sqrt(n)
plt.hist(z, bins=60, density=True, alpha=0.7)
xs = np.linspace(-4, 4, 200)
plt.plot(xs, np.exp(-0.5 * xs**2) / np.sqrt(2 * np.pi), "--", color="#D95F02")
print(f"mean={z.mean():.3f}, sd={z.std():.3f}")  # approx mean = 0, sd = 1</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">4.4</span>Check Your Intuition</h2>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      1. What happens when you convolve a <strong>single sharp spike</strong> located at
      $x = +3$ with a smooth bell curve centered at 0?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The bell gets squashed flat into a uniform line.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        You get the exact same bell curve, just shifted so its center sits at $x = +3$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        You get a mirror-flipped spike at $x = -3$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="a">
    <p class="quiz-q">
      2. In the discrete sum formula $\mathbb{P}(X + Y = s) = \sum_x \mathbb{P}(X = x)\,\mathbb{P}(Y = s - x)$,
      why does the minus sign appear inside $s - x$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because when $x$ increases, $y$ must decrease by the same amount to keep $x + y$ pinned at $s$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because we are actually computing the difference $X - Y$ instead of the sum.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        To ensure the total probability stays below 1.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
