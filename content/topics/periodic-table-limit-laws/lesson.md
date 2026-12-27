<section class="prose">
  <h2><span class="sec-num">01</span>Add: $\alpha$-Stable Attractors (When Variance Explodes)</h2>
  <p>
    In <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>,
    adding independent random numbers under a $\sqrt{n}\times$ microscope funneled every
    finite-variance shape straight into the Gaussian bell $\mathcal{N}(0, 1)$.
    Why did that happen? Because no single draw could hijack the sum.
  </p>
  <p>
    Now weaken that assumption and allow <strong>heavy power-law tails</strong>
    $\mathbb{P}(|X| > x) \propto x^{-\alpha}$ (wait&mdash;picture the tail first!).
    Whenever $\alpha < 2$, the variance $\mathrm{Var}(X)$ blows up to $\infty$.
    Toggle <strong>$\sqrt{n}$ (breaks!)</strong> below on <strong>Cauchy ($\alpha = 1$)</strong>
    or <strong>L&eacute;vy ($\alpha = 0.5, \beta = 1$)</strong>, then flip back to
    <strong>$n^{1/\alpha}$ (true)</strong> to watch the sum snap onto its true universal
    attractor $\mathcal{S}(\alpha, \beta)$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Adding Heavy Tails &mdash; Rescaled Sums Funnel Into $\mathcal{S}(\alpha, \beta)$</span>
      <div class="viz-presets" role="group" aria-label="Alpha-stable attractor preset">
        <button type="button" class="pill st-preset" data-preset="normal" aria-pressed="true">Normal (&alpha;=2)</button>
        <button type="button" class="pill st-preset" data-preset="pareto" aria-pressed="false">Sym. Pareto (&alpha;=1.5)</button>
        <button type="button" class="pill st-preset" data-preset="cauchy" aria-pressed="false">Cauchy / t&#8321; (&alpha;=1)</button>
        <button type="button" class="pill st-preset" data-preset="levy" aria-pressed="false">L&eacute;vy (&alpha;=0.5, &beta;=1)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-stable" class="viz-canvas" style="height: 315px;"
        aria-label="Dual chart showing rescaled running sum paths on the left and the histogram of S_n over n^(1/alpha) compared against the exact alpha-stable density curve and a dashed Normal reference on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="stable-scale"><span class="swatch" id="sw-st-hist"></span>Simulated $S_n / \text{scale}$</span>
        <span class="legend-item" data-hl="stable-attractor"><span class="swatch" id="sw-st-pdf"></span>Exact $\mathcal{S}(\alpha, \beta)$ attractor</span>
        <span class="legend-item"><span class="swatch" id="sw-st-norm" style="height:2px;border-top:2px dashed;background:none;"></span>Gaussian $\mathcal{S}(2, 0)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="pill st-scale" data-scale="stable" aria-pressed="true">n^(1/&alpha;) (true)</button>
        <button type="button" class="pill st-scale" data-scale="sqrt" aria-pressed="false">&radic;n (breaks!)</button>
        <button type="button" class="btn-secondary" id="st-reroll-btn">Resample</button>
      </div>
      <div class="viz-readout" id="st-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="stable-scale">
        <div class="control-label">
          <span>Tail index $\alpha$</span>
          <span class="control-val" id="val-st-alpha">&alpha; = 2.0</span>
        </div>
        <input id="sl-st-alpha" type="range" min="0.5" max="2.0" step="0.1" value="2.0" />
      </div>
      <div class="control-item" data-hl="stable-attractor">
        <div class="control-label">
          <span>Skewness $\beta$</span>
          <span class="control-val" id="val-st-beta">&beta; = 0.00</span>
        </div>
        <input id="sl-st-beta" type="range" min="-1.0" max="1.0" step="0.25" value="0.0" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Summands $n$</span>
          <span class="control-val" id="val-st-n">n = 25</span>
        </div>
        <input id="sl-st-n" type="range" min="1" max="80" step="1" value="25" />
      </div>
    </div>
    <div class="eq-bridge" id="st-eq"></div>
  </div>

  $$\frac{S_n - c_n}{\hl{stable-scale}{blue}{n^{1/\alpha}}} \xrightarrow{d} \hl{stable-attractor}{purple}{\mathcal{S}(\alpha, \beta)}, \qquad \alpha \in (0, 2], \quad \beta \in [-1, 1]$$

  <div class="aha-box">
    <span class="aha-label">The Single Big Jump Principle</span>
    When variance is finite ($\alpha = 2$), a large sum comes from thousands of tiny
    nudges conspiring together&mdash;the classic bell from
    <a href="#/topic/convolution-and-clt">What Really Is a Convolution?</a>.
    When $\alpha < 2$, a single monster draw routinely accounts for a huge slice of the
    entire total (watch the <strong>max/sum</strong> share in the readout above!).
    Because that giant jump scales like $n^{1/\alpha}$ instead of $\sqrt{n}$, the standard
    $\sqrt{n}$ funnel explodes&mdash;and for $\alpha \le 1$, even the mean disappears, so
    both the CLT and the ordinary Law of Large Numbers break. (Note: at $\alpha = 1$ with
    $\beta \ne 0$, an extra logarithmic drift $c_n = \frac{2}{\pi}\beta n \log n$ centers
    the attractor; and at $\alpha = 2$, skewness $\beta$ drops out completely, leaving
    $\mathcal{S}(2, 0) = \mathcal{N}(0, 2)$ in unit-scale notation.)
    Notice too that heavy tails have a Maximum-Entropy route of their own: in
    <em>Probability Theory: The Logic of Science</em> (Ch.&nbsp;11), E.&nbsp;T. Jaynes
    shows that whereas constraining finite variance $\mathbb{E}[X^2]$ yields the
    Gaussian bell, constraining only the logarithmic scale moment
    $\mathbb{E}[\log(1 + x^2)]$ produces the <strong>Cauchy</strong> law.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Compare $n^{1/\alpha}$ vs. $\sqrt{n}$ rescaling (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="pt-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="pt-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="pt-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(6); n &lt;- 100; trials &lt;- 4000
q_span &lt;- function(x) diff(quantile(x, c(0.1, 0.9)))
s_norm   &lt;- replicate(trials, sum(rnorm(n)))
s_cauchy &lt;- replicate(trials, sum(rcauchy(n)))
s_levy   &lt;- replicate(trials, sum(1 / rnorm(n)^2))      # alpha = 0.5, beta = 1
round(c(norm_sqrt = q_span(s_norm / sqrt(n)), cauchy_sqrt = q_span(s_cauchy / sqrt(n)),
        cauchy_n = q_span(s_cauchy / n), levy_n2 = q_span(s_levy / n^2)), 2)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="pt-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(6); n, trials = 100, 4000
q_span = lambda x: float(np.diff(np.quantile(x, [0.1, 0.9]))[0])
s_norm   = rng.normal(size=(trials, n)).sum(axis=1)
s_cauchy = rng.standard_cauchy(size=(trials, n)).sum(axis=1)
s_levy   = (1.0 / rng.normal(size=(trials, n))**2).sum(axis=1)
print(round(q_span(s_norm/np.sqrt(n)), 2), round(q_span(s_cauchy/np.sqrt(n)), 2),
      round(q_span(s_cauchy/n), 2), round(q_span(s_levy/n**2), 2))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Max: Extreme Value Theory (Fisher&ndash;Tippett&ndash;Gnedenko)</h2>
  <p>
    Addition is not the only way to combine $n$ observations. What if you are a civil
    engineer designing a floodwall, or a machine-learning model picking the winning logit,
    and all that matters is the <strong>maximum</strong> $M_n = \max(X_1, \dots, X_n)$?
  </p>
  <p>
    Miraculously, the exact same funnel phenomenon strikes again. Under affine rescaling
    $(M_n - b_n) / a_n$, every well-behaved maximum converges to one of just
    <strong>three universal extreme-value attractors</strong>&mdash;controlled entirely by
    the upper tail of $X$. Switch between all three families below, then click
    <strong>Gumbel &minus; Gumbel = Logistic</strong> to uncover a hidden bridge to
    <a href="#/topic/distribution-stories">The Zoo Isn&rsquo;t Random: Stories Behind the Classic Distributions</a>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Taking the Max &mdash; Three Universal Attractors + Logistic Bridge</span>
      <div class="viz-presets" role="group" aria-label="Extreme value attractor mode">
        <button type="button" class="pill evt-mode" data-evt="gumbel" aria-pressed="true">Gumbel (Exp)</button>
        <button type="button" class="pill evt-mode" data-evt="frechet" aria-pressed="false">Fr&eacute;chet (Pareto)</button>
        <button type="button" class="pill evt-mode" data-evt="weibull" aria-pressed="false">Weibull (Bounded)</button>
        <button type="button" class="pill evt-mode" data-evt="logistic" aria-pressed="false">Gumbel &minus; Gumbel</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-evt" class="viz-canvas" style="height: 295px;"
        aria-label="Histogram of 2,500 standardized sample maxima compared with exact Gumbel, Frechet, or Weibull attractor densities, or the difference of two independent Gumbel draws matching the exact Logistic curve"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="evt-max-cdf"><span class="swatch" id="sw-evt-hist"></span>2,500 simulated draws</span>
        <span class="legend-item" data-hl="gev-attractor"><span class="swatch" id="sw-evt-pdf"></span>Exact limit density</span>
        <span class="legend-item" id="evt-leg-extra" hidden><span class="swatch" id="sw-evt-ref" style="height:2px;border-top:2px dashed;background:none;"></span>Matched Normal $\mathcal{N}(0, \pi^2/3)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="evt-reroll-btn">New 2,500 Batches</button>
      </div>
      <div class="viz-readout" id="evt-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" id="evt-n-wrap" data-hl="evt-max-cdf">
        <div class="control-label">
          <span>Batch size $n$ (for $M_n$)</span>
          <span class="control-val" id="val-evt-n">n = 25</span>
        </div>
        <input id="sl-evt-n" type="range" min="2" max="100" step="1" value="25" />
      </div>
      <div class="control-item" id="evt-shape-wrap" data-hl="gev-attractor">
        <div class="control-label">
          <span id="lbl-evt-shape">Tail shape $\alpha$</span>
          <span class="control-val" id="val-evt-shape">&alpha; = 2.0</span>
        </div>
        <input id="sl-evt-shape" type="range" min="1.0" max="4.0" step="0.5" value="2.0" />
      </div>
    </div>
    <div class="eq-bridge" id="evt-eq"></div>
  </div>

  $$\mathbb{P}(M_n \le x) = \hl{evt-max-cdf}{blue}{\bigl[F(x)\bigr]^n} \;\Longrightarrow\; \frac{M_n - b_n}{a_n} \xrightarrow{d} \hl{gev-attractor}{crimson}{\mathrm{GEV}(\xi)}$$

  <div class="aha-box">
    <span class="aha-label">Hidden Bridge: Why Subtracting Two Gumbels Births the Logistic Curve</span>
    In <a href="#/topic/distribution-stories">The Zoo Isn&rsquo;t Random</a>, the
    <strong>Logistic</strong> distribution looked like a slightly heavier-tailed cousin of
    the Normal bell whose CDF happens to be the sigmoid $\sigma(x) = (1 + e^{-x})^{-1}$.
    Extreme value theory reveals <em>where it comes from</em>: if two independent options
    receive Gumbel noise $G_1, G_2$, then
    $$\hl{gumbel-diff}{purple}{G_1 - G_2} \sim \mathrm{Logistic}(0, 1)$$
    That exact identity is why $\mathbb{P}(u_A + G_1 > u_B + G_2) = \mathbb{P}(G_2 - G_1 < u_A - u_B) = \sigma(u_A - u_B)$&mdash;powering
    logistic regression in
    <a href="#/topic/regression-odds-and-roc">Probability Meets Decisions: Regression, Odds &amp; Classification</a>
    and the Gumbel&ndash;Max trick behind
    <a href="#/topic/cross-entropy-softmax">Softmax &amp; Cross-Entropy in Classifiers</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; All three EVT attractors &amp; Gumbel &minus; Gumbel (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="pt-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="pt-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="pt-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(12); n &lt;- 50; B &lt;- 5000
gum &lt;- replicate(B, max(rexp(n)) - log(n))                 # Gumbel (xi = 0)
fre &lt;- replicate(B, max(runif(n)^(-1/2)) / sqrt(n))        # Frechet (alpha = 2)
wei &lt;- replicate(B, n * (max(runif(n)) - 1))               # Weibull (alpha = 1)
g1  &lt;- -log(-log(runif(B))); g2 &lt;- -log(-log(runif(B)))    # G1 - G2 ~ Logistic(0, 1)
c(gum_med = round(median(gum), 3), fre_med = round(median(fre), 3),
  wei_med = round(median(wei), 3), logis_sd = round(sd(g1 - g2), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="pt-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(12); n, B = 50, 5000
gum = rng.exponential(1.0, (B, n)).max(axis=1) - np.log(n)
fre = (rng.random((B, n))**(-0.5)).max(axis=1) / np.sqrt(n)
wei = n * (rng.random((B, n)).max(axis=1) - 1.0)
g1  = -np.log(-np.log(rng.random(B))); g2 = -np.log(-np.log(rng.random(B)))
print(f"gum={np.median(gum):.3f} fre={np.median(fre):.3f} "
      f"wei={np.median(wei):.3f} logis_sd={(g1 - g2).std():.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Multiply &amp; Ergodic Mixing: Log-Normal and Sticky Chains</h2>
  <p>
    Compound growth, biological sizes, and multiplicative noise combine by
    <strong>multiplication</strong> rather than addition:
    $W_n = \prod_{i=1}^n R_i$. Take $\log$ on both sides and multiplication instantly
    turns back into ordinary addition:
    $$\log W_n = \sum_{i=1}^n \log R_i \approx \mathcal{N}\!\left(\hl{log-drift}{teal}{n\mu_L},\, n\sigma_L^2\right)$$
    Exponentiate that bell and you get the strongly right-skewed
    <strong>Log-Normal</strong> attractor&mdash;where a tiny lucky minority pulls the
    <em>mean</em> $\mathbb{E}[W_n]$ wildly above the <em>typical</em> path (the median
    $e^{n\mu_L}$). Try the <strong>Trap (0.7&times; / 1.4&times;)</strong> preset below:
    each coin flip gains $+5\%$ on average, yet half of all worlds shrink toward zero!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Multiplicative Compounding &mdash; Raw Wealth $W_n$ vs. Additive $\log W_n$</span>
      <div class="viz-presets" role="group" aria-label="Multiplicative factor preset">
        <button type="button" class="pill mul-preset" data-mul="trap" aria-pressed="true">Trap (0.7&times; / 1.4&times;)</button>
        <button type="button" class="pill mul-preset" data-mul="fair" aria-pressed="false">Fair Log (&plusmn;0.2)</button>
        <button type="button" class="pill mul-preset" data-mul="grow" aria-pressed="false">Mild Growth (0.9&times; / 1.15&times;)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mult" class="viz-canvas" style="height: 270px;"
        aria-label="Side-by-side histograms comparing right-skewed multiplicative wealth W_n against its symmetric Normal log-wealth log(W_n), with mean and median markers"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-mul-hist"></span>2,500 simulated outcomes</span>
        <span class="legend-item" data-hl="log-drift"><span class="swatch" id="sw-mul-med" style="height:2px;border-top:2px solid;background:none;"></span>Median (typical path)</span>
        <span class="legend-item"><span class="swatch" id="sw-mul-mean" style="height:2px;border-top:2px dashed;background:none;"></span>Mean $\mathbb{E}[W_n]$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="mul-kelly-btn">Snap to Kelly f*</button>
        <button type="button" class="btn-secondary" id="mul-reroll-btn">Resample</button>
      </div>
      <div class="viz-readout" id="mul-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Compounding steps $n$</span>
          <span class="control-val" id="val-mul-n">n = 30</span>
        </div>
        <input id="sl-mul-n" type="range" min="5" max="60" step="1" value="30" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Bet fraction $f$ (stake risked per flip)</span>
          <span class="control-val" id="val-mul-f">f = 1.00 (100%)</span>
        </div>
        <input id="sl-mul-f" type="range" min="0.05" max="1.00" step="0.01" value="1.00" />
      </div>
    </div>
    <div class="eq-bridge" id="mul-eq"></div>
  </div>

  <div class="aha-box">
    <span class="aha-label">MacKay&rsquo;s Kelly Criterion: Why Typical Growth Maximizes $\mathbb{E}[\log R]$</span>
    On <strong>Trap (0.7&times; / 1.4&times;)</strong> at full stake ($f = 1.00$), the
    arithmetic mean factor is $\mathbb{E}[R] = 1.05 > 1$, yet typical wealth shrinks toward
    0 because long-run compounding tracks the <em>geometric</em> rate
    $\mathbb{E}[\log R] = \frac{1}{2}\log(0.98) < 0$. As David MacKay shows in
    <em>Information Theory, Inference, and Learning Algorithms</em> (Ch.&nbsp;1 &amp; 4),
    avoiding ruin means maximizing $\mathbb{E}[\log R(f)]$ rather than $\mathbb{E}[R(f)]$.
    Click <strong>Snap to Kelly $f^*$</strong> (or drag $f$ down to $\approx 0.42$): the
    teal median line flips from shrinking ($0.74$ after 30 flips) straight up to
    compounding ($1.36$)!
  </div>

  <p>
    Finally, what if we relax the <strong>independence</strong> assumption itself?
    In real time series and Markov chain Monte Carlo (MCMC), each draw remembers the last
    one: $X_t = \rho X_{t-1} + \sqrt{1 - \rho^2}\,\varepsilon_t$ (same marginal
    $\mathcal{N}(0, 1)$ at every step, no heavy tails!). As long as the chain mixes
    ergodically ($|\rho| < 1$), the bell attractor survives&mdash;but stickiness
    inflates variance by $\hl{ergodic-vif}{amber}{\frac{1+\rho}{1-\rho}}$, widening the funnel and shrinking your
    <strong>effective sample size</strong> $n_{\mathrm{eff}}$. Preview how dramatic
    that slowdown feels before diving into
    <a href="#/topic/markov-chains-and-mixing">Markov Chains &amp; Mixing</a>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Ergodic Mixing Preview &mdash; Same $\mathcal{N}(0,1)$ Draws, Sticky Funnel</span>
      <div class="viz-presets" role="group" aria-label="Autocorrelation stickiness preset">
        <button type="button" class="pill erg-preset" data-rho="0" aria-pressed="true">i.i.d. (&rho;=0)</button>
        <button type="button" class="pill erg-preset" data-rho="0.5" aria-pressed="false">Mild (&rho;=0.5)</button>
        <button type="button" class="pill erg-preset" data-rho="0.9" aria-pressed="false">Sticky (&rho;=0.9)</button>
        <button type="button" class="pill erg-preset" data-rho="0.96" aria-pressed="false">Slow (&rho;=0.96)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ergodic" class="viz-canvas" style="height: 278px;"
        aria-label="Top sparkline showing one correlated sequence next to six running averages converging inside a widened autocorrelation funnel compared to the dashed naive i.i.d. funnel"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-erg-path"></span>6 correlated running means</span>
        <span class="legend-item" data-hl="ergodic-vif"><span class="swatch" id="sw-erg-true"></span>True ergodic $\pm 2\mathrm{SE}_{\mathrm{eff}}$ funnel</span>
        <span class="legend-item"><span class="swatch" id="sw-erg-iid" style="height:2px;border-top:2px dashed;background:none;"></span>Naive i.i.d. $\pm 2/\sqrt{n}$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="erg-reroll-btn">New 6 Chains</button>
      </div>
      <div class="viz-readout" id="erg-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="ergodic-vif">
        <div class="control-label">
          <span>Stickiness $\rho$ (autocorrelation)</span>
          <span class="control-val" id="val-erg-rho">&rho; = 0.00</span>
        </div>
        <input id="sl-erg-rho" type="range" min="0" max="0.96" step="0.02" value="0" />
      </div>
    </div>
    <div class="eq-bridge" id="erg-eq"></div>
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Multiplicative trap &amp; sticky AR(1) standard error (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="pt-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="pt-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="pt-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(21); n &lt;- 40; B &lt;- 4000; rho &lt;- 0.9
w &lt;- replicate(B, prod(sample(c(0.7, 1.4), n, replace = TRUE)))
ar_mean &lt;- function(m = 400) {
  x &lt;- numeric(m); e &lt;- sqrt(1 - rho^2) * rnorm(m); x[1] &lt;- rnorm(1)
  for (t in 2:m) x[t] &lt;- rho * x[t - 1] + e[t]; mean(x)
}
se_sim &lt;- sd(replicate(800, ar_mean()))
c(mult_mean = round(mean(w), 2), mult_med = round(median(w), 3),
  naive_se = round(1 / sqrt(400), 3), ar1_se = round(se_sim, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="pt-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(21); n, B, rho = 40, 4000, 0.9
w = rng.choice([0.7, 1.4], size=(B, n)).prod(axis=1)
x = np.empty((800, 400)); x[:, 0] = rng.normal(size=800)
e = np.sqrt(1 - rho**2) * rng.normal(size=(800, 400))
for t in range(1, 400): x[:, t] = rho * x[:, t - 1] + e[:, t]
print(f"mult_mean={w.mean():.2f} mult_med={np.median(w):.3f} "
      f"naive_se={1/np.sqrt(400):.3f} ar1_se={x.mean(axis=1).std():.3f}")</code></pre>
      </div>
    </div>
  </details>

  <div class="principles" aria-label="Periodic Table of Limit Laws summary">
    <div class="principle-card">
      <strong>Add, finite $\mathrm{Var}$</strong>
      <span>Divide by $\sqrt{n}$ &rarr; <b>Normal</b> $\mathcal{N}(0, 1)$. Classic bell, quadratic log-tails ($-\frac{1}{2}z^2$).</span>
    </div>
    <div class="principle-card">
      <strong>Add, infinite $\mathrm{Var}$</strong>
      <span>Divide by $n^{1/\alpha}$ &rarr; <b>$\alpha$-Stable</b> $\mathcal{S}(\alpha, \beta)$. Cauchy ($\alpha=1$), L&eacute;vy ($\alpha=0.5, \beta=1$); single big jumps dominate.</span>
    </div>
    <div class="principle-card">
      <strong>Max (EVT)</strong>
      <span>Affine $(M_n - b_n)/a_n$ &rarr; <b>Gumbel</b> ($\xi=0$), <b>Fr&eacute;chet</b> ($\xi>0$), or <b>Weibull</b> ($\xi<0$). Plus $G_1 - G_2 = \mathrm{Logistic}$.</span>
    </div>
    <div class="principle-card">
      <strong>Multiply</strong>
      <span>Take $\log$ first, then add &rarr; <b>Log-Normal</b>. Right-skewed outcomes where mean $\mathbb{E}[W_n]$ outruns median $e^{n\mu_L}$.</span>
    </div>
    <div class="principle-card">
      <strong>Dependent (Ergodic)</strong>
      <span>Keep the same attractor, swap $n$ for $n_{\mathrm{eff}} \approx n\frac{1-\rho}{1+\rho}$. Sticky chains widen the funnel.</span>
    </div>
  </div>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      1. You add $n = 100$ independent <strong>Cauchy</strong> draws ($\alpha = 1$, median
      0, infinite variance). How do the two rescalings $S_n / \sqrt{n}$ and $S_n / n$
      behave?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Both settle onto a tight Normal bell $\mathcal{N}(0, 1)$ once $n = 100$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $S_n / \sqrt{n}$ blows up by a factor of $\sqrt{n} = 10$, while $S_n / n$ stays an exact Cauchy distribution forever.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $S_n / n$ shrinks to a spike at 0, while $S_n / \sqrt{n}$ converges to a Logistic bell.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="c">
    <p class="quiz-q">
      2. You take the maximum $M_n$ of $n$ independent <strong>Pareto</strong> draws with
      tail $\mathbb{P}(X > x) = x^{-2}$ ($x \ge 1$). Which extreme-value attractor wins,
      and what distribution equals the difference of two independent Gumbels ($G_1 - G_2$)?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Weibull (bounded upper edge); $G_1 - G_2$ equals $\mathcal{N}(0, 1)$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Gumbel (exponential tail); $G_1 - G_2$ equals Cauchy.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Fr&eacute;chet (heavy power-law tail, $\xi = 1/2$); $G_1 - G_2$ equals $\mathrm{Logistic}(0, 1)$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
