<section class="prose">
  <h2><span class="sec-num">7.1</span>One Surface, Two Perpendicular Slices: Probability vs. Likelihood</h2>
  <p>
    Flip a coin with unknown Heads probability $\theta$ for $n = 12$ tosses and count
    how many Heads land. As sketched in
    <a href="#/topic/distribution-stories">The Zoo Isn&rsquo;t Random: Stories Behind the Classic Distributions</a>,
    the chance of seeing exactly $k$ Heads is the Binomial mass
    $\binom{n}{k}\theta^k(1-\theta)^{n-k}$.
  </p>
  <p>
    That single formula draws <strong>one 2D surface</strong> above the grid of outcomes
    $k$ and parameters $\theta$&mdash;and probability and likelihood are simply
    <strong>two perpendicular slices</strong> through it. Drag directly on the heatmap
    (or move the sliders) to compare a horizontal <em>Probability</em> slice against a
    vertical <em>Likelihood</em> slice, then switch to <strong>Likelihood Principle</strong>
    to see what happens when two completely different stopping rules produce the same data:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Binomial Surface ($n = 12$) &mdash; Probability Slice vs. Likelihood Slice</span>
      <div class="viz-presets" role="group" aria-label="Surface view mode and presets">
        <button type="button" class="pill surf-mode" data-mode="dual" aria-pressed="true">Dual Slices</button>
        <button type="button" class="pill surf-mode" data-mode="principle" aria-pressed="false">Likelihood Principle</button>
        <button type="button" class="pill surf-preset" data-k="6" data-th="0.50">Fair (k=6)</button>
        <button type="button" class="pill surf-preset" data-k="9" data-th="0.50">Streak (k=9)</button>
        <button type="button" class="pill surf-preset" data-k="2" data-th="0.35">Rare (k=2)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-surface" class="viz-canvas" style="height: 330px;"
        aria-label="Interactive 2D Binomial probability surface over outcome k and parameter theta with draggable crosshair on the left, paired with perpendicular Probability PMF and Likelihood curve slices (or Binomial versus Negative Binomial likelihoods) on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="prob-slice"><span class="swatch" id="sw-surf-prob"></span>Probability slice (fixed $\theta$, sums to 1)</span>
        <span class="legend-item" data-hl="likelihood-slice"><span class="swatch" id="sw-surf-lik"></span>Likelihood slice $L(\theta \mid k)$ (fixed $k$)</span>
        <span class="legend-item" id="surf-leg-alt" data-hl="stopping-coeff" hidden><span class="swatch" id="sw-surf-alt" style="height:2px;border-top:2px dashed;background:none;"></span>Rescaled NegBin (same peak &amp; shape)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="surf-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="prob-slice">
        <div class="control-label">
          <span>Coin bias $\theta$ (horizontal slice)</span>
          <span class="control-val" id="val-surf-th">&theta; = 0.50</span>
        </div>
        <input id="sl-surf-th" type="range" min="0.05" max="0.95" step="0.05" value="0.50" />
      </div>
      <div class="control-item" data-hl="likelihood-slice">
        <div class="control-label">
          <span>Observed Heads $k$ (vertical slice)</span>
          <span class="control-val" id="val-surf-k">k = 9</span>
        </div>
        <input id="sl-surf-k" type="range" min="0" max="12" step="1" value="9" />
      </div>
    </div>
    <div class="eq-bridge" id="surf-eq"></div>
  </div>

  $$\hl{likelihood-slice}{amber}{L(\theta \mid k)} \;=\; \hl{prob-slice}{blue}{\mathbb{P}(X = k \mid \theta)} \;=\; \hl{stopping-coeff}{teal}{\binom{n}{k}}\,\theta^k(1 - \theta)^{n-k}$$

  <div class="aha-box">
    <span class="aha-label">Why Likelihood Is Not a Probability &mdash; &amp; Jaynes&rsquo; Likelihood Principle</span>
    Fix $\theta$ and sweep across every possible outcome $k = 0, \dots, 12$: the bars
    <em>must</em> sum to 1. Now freeze the observed data $k = 9$ and sweep $\theta$
    from 0 to 1: the area under $L(\theta \mid k)$ is $\frac{1}{n + 1} = \frac{1}{13} \approx 0.077$,
    <strong>not</strong> 1! To turn likelihood into a posterior probability over $\theta$,
    you must multiply by a prior and normalize via the scissors from
    <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>.
    Yet notice what happens in <strong>Likelihood Principle</strong> mode: whether you
    planned to toss 12 coins (Binomial) or toss until your 3rd Tail (Negative Binomial)
    and happened to land on 9 Heads and 3 Tails, the two likelihood curves differ only by
    a constant factor $\frac{n}{n-k} = 4$&mdash;which cancels completely in ratios and
    Bayes updates! As E.&nbsp;T. Jaynes argues in <em>Probability Theory: The Logic of Science</em>,
    the evidence in your data depends on the curve you got, not on unhappened stopping rules
    (a stark clash with p-values we unpack in
    <a href="#/topic/interval-rainstorms-and-shuffles">Uncertainty in Estimates: Interval Rainstorms &amp; Permutation Shuffles</a>).
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Probability sum vs. Likelihood integral &amp; stopping-rule ratio (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ls-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ls-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ls-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>n &lt;- 12; k &lt;- 9; th &lt;- seq(0.001, 0.999, length.out = 2000)
prob_sum &lt;- sum(dbinom(0:n, n, prob = 0.5))              # always 1.000
lik_area &lt;- mean(dbinom(k, n, prob = th))                # 1/(n+1) = 1/13
ratio    &lt;- dbinom(k, n, th) / dnbinom(k, n - k, 1 - th) # constant n/(n-k)
c(prob_sum = prob_sum, lik_area = round(lik_area, 4),
  exact_1_over_13 = round(1 / 13, 4), ratio_min = min(ratio), ratio_max = max(ratio))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ls-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
n, k, th = 12, 9, np.linspace(0.001, 0.999, 2000)
prob_sum = sum(math.comb(n, j) * 0.5**n for j in range(n + 1))
lik_bin  = math.comb(n, k) * th**k * (1 - th)**(n - k)
lik_nb   = math.comb(n - 1, k) * th**k * (1 - th)**(n - k)
ratio    = lik_bin / lik_nb                              # constant n/(n-k) = 4
print(f"prob_sum={prob_sum:.3f} lik_area={lik_bin.mean():.4f} ratio=[{ratio.min():.1f},{ratio.max():.1f}]")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">7.2</span>Surprise as a Bankruptcy Penalty: Why &minus;log p Beats Squared Error</h2>
  <p>
    Suppose a model assigns probability $p$ to the event that actually happened.
    How harshly should we punish it?
    <strong>Squared error</strong> (the Brier score, $(1 - p)^2$) tops out gently at
    1.0 even if the model declared the real event <em>nearly impossible</em>
    ($p = 0.001$). <strong>Log-loss surprise</strong> ($-\log p$) behaves like a
    bankruptcy penalty: it shoots straight to $+\infty$ as $p \to 0$.
  </p>
  <p>
    Drag the assigned probability $p$ toward zero below and watch the two penalty curves
    pull apart&mdash;plus notice what happens to 50 independent predictions multiplied
    together versus added in log space:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Surprise Penalty Meter &mdash; Log-Loss ($-\log p$) vs. Squared Error ($(1-p)^2$)</span>
      <div class="viz-presets" role="group" aria-label="Surprise units and probability presets">
        <button type="button" class="pill surp-unit" data-unit="nats" aria-pressed="true">Nats ($\log$)</button>
        <button type="button" class="pill surp-unit" data-unit="bits" aria-pressed="false">Bits ($\log_2$)</button>
        <button type="button" class="pill surp-preset" data-p="0.90">p = 0.90</button>
        <button type="button" class="pill surp-preset" data-p="0.50">p = 0.50</button>
        <button type="button" class="pill surp-preset" data-p="0.05">p = 0.05</button>
        <button type="button" class="pill surp-preset" data-p="0.005">p = 0.005</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-surprise" class="viz-canvas" style="height: 295px;"
        aria-label="Curve comparing negative log probability surprise penalty shooting to infinity near p equals 0 against bounded squared error Brier loss, alongside a live bankruptcy meter bar"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="surprise-penalty"><span class="swatch" id="sw-surp-log"></span>Surprise / log-loss ($-\log p$ or $-\log_2 p$)</span>
        <span class="legend-item"><span class="swatch" id="sw-surp-sq"></span>Squared error $(1 - p)^2$ (capped at 1)</span>
        <span class="legend-item"><span class="swatch" id="sw-surp-probe" style="height:2px;border-top:2px dashed;background:none;"></span>Selected probability $p$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="surp-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Model&rsquo;s probability $p$ assigned to actual outcome</span>
          <span class="control-val" id="val-surp-p">p = 0.100</span>
        </div>
        <input id="sl-surp-p" type="range" min="0.005" max="0.99" step="0.005" value="0.10" />
      </div>
    </div>
    <div class="eq-bridge" id="surp-eq"></div>
  </div>

  $$\ell(\theta) \;=\; \hl{log-likelihood-sum}{blue}{\sum_{i=1}^n \log p(x_i \mid \theta)} \;=\; -\sum_{i=1}^n \hl{surprise-penalty}{crimson}{\mathrm{Surprise}(x_i \mid \theta)}$$

  <div class="aha-box">
    <span class="aha-label">MacKay&rsquo;s Information View &amp; Why ML Minimizes Cross-Entropy</span>
    Maximizing the product $\prod_i p(x_i \mid \theta)$ underflows floating-point numbers
    to zero almost instantly (try $0.3^{1000} \approx 10^{-523}$!), and its peak never
    moves when you take the strictly increasing logarithm. As David MacKay emphasizes in
    <em>Information Theory, Inference, and Learning Algorithms</em> (Ch.&nbsp;2 &amp; 4),
    $-\log_2 p$ is the exact number of yes/no bits needed to encode a surprise outcome:
    an impossible-feeling event costs catastrophic bits, so minimizing total negative
    log-likelihood is literally minimizing average coding surprise&mdash;the foundation of
    <a href="#/topic/entropy-kl-divergence">Entropy, Cross-Entropy &amp; KL Divergence</a>,
    <a href="#/topic/regression-odds-and-roc">Probability Meets Decisions: Regression, Odds &amp; Classification</a>,
    and modern training loops in
    <a href="#/topic/gradient-descent-and-sgd">Gradient Descent &amp; SGD</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Compare log-loss vs. Brier &amp; beat underflow (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ls-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ls-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ls-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>p &lt;- c(0.9, 0.5, 0.1, 0.01, 0.001)
df &lt;- data.frame(p = p, nats = round(-log(p), 2), bits = round(-log2(p), 2),
                 brier = round((1 - p)^2, 3))
print(df, row.names = FALSE)
# 1000 draws at p = 0.3: product underflows to 0, log-likelihood stays exact!
c(prod_1000 = 0.3^1000, loglik_1000 = round(1000 * log(0.3), 2))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ls-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
p = np.array([0.9, 0.5, 0.1, 0.01, 0.001])
for pi in p:
    print(f"p={pi:&lt;5}  nats={-np.log(pi):.2f}  bits={-np.log2(pi):.2f}  brier={(1-pi)**2:.3f}")
# 1000 draws at p = 0.3: product underflows to 0.0, log-likelihood stays exact!
print(f"prod_1000={0.3**1000:.1e}  loglik_1000={1000 * np.log(0.3):.2f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">7.3</span>Zoom Into the Hilltop: Quadratic Peaks &amp; Emergent Normal Bells</h2>
  <p>
    Walk right up to the summit $\hat{\theta}$ of almost any smooth log-likelihood
    $\ell(\theta)$. Because the slope vanishes at the peak ($\ell'(\hat{\theta}) = 0$),
    the first curved term you see is a <strong>downward parabola</strong> whose steepness
    is the observed Fisher curvature $\mathcal{I}_{\mathrm{obs}} = -\ell''(\hat{\theta})$.
  </p>
  <p>
    Exponentiate a downward parabola and something extraordinary pops out: a
    <strong>Gaussian bell curve</strong>! Increase the sample size $n$ below (or click
    <strong>Zoom Peak</strong>) and watch the asymmetric Binomial likelihood snap onto a
    textbook Normal bell&mdash;then click <strong>Boundary ($k = n$)</strong> to watch the
    parabola break down:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Log-Likelihood Hilltop &mdash; Quadratic Parabola &amp; Emergent Normal Bell</span>
      <div class="viz-presets" role="group" aria-label="Sample size and zoom presets">
        <button type="button" class="pill hill-preset" data-n="8" data-p="0.75">Small (n=8)</button>
        <button type="button" class="pill hill-preset" data-n="30" data-p="0.70">Medium (n=30)</button>
        <button type="button" class="pill hill-preset" data-n="150" data-p="0.70">Large (n=150)</button>
        <button type="button" class="pill hill-preset" data-n="20" data-p="1.00">Boundary (k=n)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-hilltop" class="viz-canvas" style="height: 315px;"
        aria-label="Dual panel showing shifted log-likelihood compared with its quadratic Taylor parabola and Wilks minus 1.92 line on the left, and relative likelihood compared with the emergent Gaussian bell on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="relative-likelihood"><span class="swatch" id="sw-hill-exact"></span>Exact Binomial log-lik / relative $L$</span>
        <span class="legend-item" data-hl="observed-fisher"><span class="swatch" id="sw-hill-quad" style="height:2px;border-top:2px dashed;background:none;"></span>Quadratic parabola / Laplace bell</span>
        <span class="legend-item"><span class="swatch" id="sw-hill-wilks" style="height:2px;border-top:2px dotted;background:none;"></span>Wilks $95\%$ cut ($-1.92$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="pill hill-zoom" data-zoom="full" aria-pressed="true">Full [0, 1]</button>
        <button type="button" class="pill hill-zoom" data-zoom="peak" aria-pressed="false">Zoom Peak</button>
      </div>
      <div class="viz-readout" id="hill-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Sample size $n$</span>
          <span class="control-val" id="val-hill-n">n = 16</span>
        </div>
        <input id="sl-hill-n" type="range" min="4" max="200" step="1" value="16" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Observed proportion $\hat{\theta} = k/n$</span>
          <span class="control-val" id="val-hill-p">0.75</span>
        </div>
        <input id="sl-hill-p" type="range" min="0.10" max="1.00" step="0.05" value="0.75" />
      </div>
    </div>
    <div class="eq-bridge" id="hill-eq"></div>
  </div>

  $$\ell(\theta) - \ell(\hat{\theta}) \;\approx\; -\tfrac{1}{2}\,\hl{observed-fisher}{amber}{\mathcal{I}_{\mathrm{obs}}(\hat{\theta})}\,(\theta - \hat{\theta})^2 \quad\Longrightarrow\quad \hl{relative-likelihood}{blue}{\frac{L(\theta)}{L(\hat{\theta})}} \;\approx\; \exp\!\left(-\frac{(\theta - \hat{\theta})^2}{2\,\mathrm{SE}^2}\right), \quad \mathrm{SE} = \frac{1}{\sqrt{\hl{observed-fisher}{amber}{\mathcal{I}_{\mathrm{obs}}(\hat{\theta})}}}$$

  <div class="aha-box">
    <span class="aha-label">Curvature Is Precision &mdash; &amp; Where the Parabola Breaks</span>
    As $n$ climbs, the hilltop sharpens proportionally to $n$, so the standard error
    $\mathrm{SE} = 1/\sqrt{\mathcal{I}_{\mathrm{obs}}}$ shrinks like $1/\sqrt{n}$. This
    is the <strong>Laplace approximation</strong> (MacKay, Ch.&nbsp;27) and the geometric
    heart of <a href="#/topic/fisher-information-cramer-rao">Fisher Information &amp; the Cram&eacute;r&ndash;Rao Speed Limit</a>:
    sharper curvature means tighter uncertainty, and cutting $\ell(\theta) - \ell(\hat{\theta})$
    at $-1.92$ (Wilks&rsquo; threshold $-\tfrac{1}{2}\chi^2_{1,0.95}$) yields an asymmetric
    $95\%$ likelihood interval that matches $\hat{\theta} \pm 1.96\,\mathrm{SE}$ as $n$ grows.
    Click <strong>Boundary ($k = n$)</strong> to see where the trick fails: the peak sits
    on a hard cliff edge ($\hat{\theta} = 1$) where the slope never flattens to zero, so
    both $\mathrm{SE} = \sqrt{\hat{\theta}(1-\hat{\theta})/n} = 0$ and the symmetric
    Gaussian bell collapse. Notice one more gift of the hilltop: in
    <em>Information Theory, Inference, and Learning Algorithms</em> (Ch.&nbsp;28),
    David MacKay derives <strong>Bayesian Occam&rsquo;s Razor</strong> directly by
    integrating this Gaussian peak &mdash; marginal likelihood (model evidence) equals
    peak likelihood $L(\hat{\theta})$ times an <strong>Occam factor</strong>
    ($\approx \sqrt{2\pi}\,\mathrm{SE} / \Delta\theta_{\text{prior}}$), automatically
    penalizing overly flexible models whose needle-thin peak wastes prior volume.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Quadratic curvature &amp; Laplace Normal match (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ls-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ls-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ls-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>n &lt;- 30; k &lt;- 21; p_hat &lt;- k / n
I_obs &lt;- n / (p_hat * (1 - p_hat)); se &lt;- 1 / sqrt(I_obs)
grid  &lt;- seq(p_hat - 2 * se, p_hat + 2 * se, length.out = 200)
ll    &lt;- function(t) k * log(t) + (n - k) * log(1 - t)
rel_exact   &lt;- exp(ll(grid) - ll(p_hat))
rel_laplace &lt;- exp(-0.5 * ((grid - p_hat) / se)^2)
c(I_obs = round(I_obs, 1), SE = round(se, 4), max_gap = round(max(abs(rel_exact - rel_laplace)), 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ls-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
n, k = 30, 21; p_hat = k / n
I_obs = n / (p_hat * (1 - p_hat)); se = 1.0 / np.sqrt(I_obs)
grid  = np.linspace(p_hat - 2 * se, p_hat + 2 * se, 200)
ll    = lambda t: k * np.log(t) + (n - k) * np.log(1 - t)
rel_exact   = np.exp(ll(grid) - ll(p_hat))
rel_laplace = np.exp(-0.5 * ((grid - p_hat) / se)**2)
print(f"I_obs={I_obs:.1f}  SE={se:.4f}  max_gap={np.max(np.abs(rel_exact - rel_laplace)):.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">7.4</span>Check Your Intuition</h2>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      1. You toss coins and observe <strong>9 Heads and 3 Tails</strong>. Alice planned to
      stop after 12 tosses (Binomial); Bob planned to stop after the 3rd Tail (Negative
      Binomial). Which statement is true about their likelihood functions $L(\theta \mid \text{data})$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Both curves integrate to 1 over $\theta \in [0, 1]$, because likelihoods are probabilities over parameters.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        They differ only by a constant multiplier ($4\times$), so both peak at $\hat{\theta} = 0.75$ and carry identical relative evidence about $\theta$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Bob&rsquo;s likelihood peaks at a different $\hat{\theta}$ because his stopping rule was random.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="a">
    <p class="quiz-q">
      2. A confident classifier predicts $p = 0.001$ for an event that actually happens.
      Why do probabilistic models train on <strong>log-loss ($-\log p$)</strong> instead
      of squared error ($(1 - p)^2$)?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Log-loss grows unboundedly as $p \to 0$ (punishing overconfident blunders harshly) and sums cleanly across independent observations.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Squared error explodes faster than $-\log p$ near $p = 0$, making gradients unstable.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Log-loss is capped at 1, so outliers can never move the maximum-likelihood peak.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
