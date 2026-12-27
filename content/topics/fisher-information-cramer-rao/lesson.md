<section class="prose">
  <h2><span class="sec-num">01</span>Sharpness of the Hilltop: Curvature as Information</h2>
  <p>
    In <a href="#/topic/likelihood-and-surprise">Turning Probability Backwards: Likelihood, Surprise &amp; Information</a>,
    we froze the data and slid the model parameter $\theta$ to trace out the log-likelihood
    hill $\ell(\theta) = \log p(\mathbf{x} \mid \theta)$. Finding the peak $\hat{\theta}$
    gives your best single guess&mdash;but a guess without its uncertainty is half a story.
    Look at the <em>shape</em> of the summit: a needle-sharp crest collapses the moment you
    step away, pinning $\theta$ tightly. A broad, flat mesa barely drops at all, leaving a
    wide swath of parameters nearly as plausible as the peak.
  </p>
  <p>
    To measure summit sharpness with one number, fit the unique downward-opening parabola
    that kisses $\ell(\theta)$ at its crest&mdash;the <strong>osculating parabola</strong>
    $q(\theta) = \ell(\hat{\theta}) - \tfrac{1}{2}\mathcal{I}_{\mathrm{obs}}(\hat{\theta})(\theta - \hat{\theta})^2$.
    Its steepness $\mathcal{I}_{\mathrm{obs}}(\hat{\theta}) = -\ell''(\hat{\theta})$ is the
    <strong>observed Fisher information</strong>. Notice the geometric magic at
    $\hat{\theta} \pm 1/\sqrt{\mathcal{I}_{\mathrm{obs}}(\hat{\theta})}$: that is the exact
    half-width where the fitted parabola drops by <strong>half a nat</strong> ($\Delta\ell = -0.5$)!
    Switch models below, drag sample size $n$ or true parameter $\theta_0$, and click
    <strong>Resample</strong> to watch the crest, parabola, and global Fisher curve
    $\mathcal{I}(\theta)$ move together:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Log-Likelihood Crest &amp; Osculating Curvature Parabola</span>
      <div class="viz-presets" role="group" aria-label="Statistical model presets and resample control">
        <button type="button" class="pill fi1-model" data-model="bernoulli" aria-pressed="true">Bernoulli Coin (p)</button>
        <button type="button" class="pill fi1-model" data-model="normal" aria-pressed="false">Normal Mean (&mu;)</button>
        <button type="button" class="pill fi1-model" data-model="poisson" aria-pressed="false">Poisson Rate (&lambda;)</button>
        <button type="button" class="pill fi1-resample" id="btn-fi1-resample">Resample</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-fi-crest" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel Fisher information visualization showing the relative log-likelihood hilltop curve, dashed osculating curvature parabola, and half-nat Cramér-Rao standard error band on the left, paired with expected Fisher information across the parameter domain on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-fi1-ell"></span>Log-likelihood $\ell(\theta) - \ell(\hat{\theta})$</span>
        <span class="legend-item" data-hl="osculating-curvature"><span class="swatch" id="sw-fi1-par" style="height:2px;border-top:2px dashed;background:none;"></span>Osculating parabola ($-\ell''(\hat{\theta})$)</span>
        <span class="legend-item" data-hl="cr-se-band"><span class="swatch" id="sw-fi1-band"></span>$\pm 1/\sqrt{\mathcal{I}_{\mathrm{obs}}}$ band ($\Delta q = -\tfrac{1}{2}$)</span>
        <span class="legend-item"><span class="swatch" id="sw-fi1-true"></span>True $\theta_0$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="fi1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Sample size $n$ (information grows linearly!)</span>
          <span class="control-val" id="val-fi1-n">40</span>
        </div>
        <input id="sl-fi1-n" type="range" min="8" max="120" step="2" value="40" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span id="lbl-fi1-theta">True probability $p_0$</span>
          <span class="control-val" id="val-fi1-theta">0.50</span>
        </div>
        <input id="sl-fi1-theta" type="range" min="0.06" max="0.94" step="0.02" value="0.50" />
      </div>
    </div>
    <div class="eq-bridge" id="fi1-eq"></div>
  </div>

  $$\hl{fisher-info}{purple}{\mathcal{I}(\theta)} = \mathbb{E}\!\left[\bigl(\ell'(\theta)\bigr)^2\right] = \hl{osculating-curvature}{amber}{-\mathbb{E}\!\left[\ell''(\theta)\right]}, \qquad \mathrm{SE}_{\mathrm{CR}}(\theta) = \hl{cr-se-band}{blue}{\frac{1}{\sqrt{\mathcal{I}(\theta)}}}$$

  <div class="aha-box">
    <span class="aha-label">One Coin, Two Sharpnesses &mdash; Plus the Gradient Bridge</span>
    Every independent draw adds its own curvature, so $\mathcal{I}(\theta)$ scales linearly
    with $n$ and the uncertainty band shrinks like $1/\sqrt{n}$. On the <strong>Bernoulli
    Coin</strong> ($n = 40$), a fair coin ($p_0 = 0.50$) sits at the bottom of the
    information bowl with $\mathcal{I}(0.50) = 160.0$ ($\mathrm{SE} = 0.0791$). Slide
    $p_0$ down to $0.10$ and the hilltop sharpens by <strong>2.78&times;</strong> to
    $\mathcal{I}(0.10) = 444.4$ ($\mathrm{SE} = 0.0474$): when events are rare, even one
    extra hit shifts the log-likelihood dramatically! This curvature directly powers the
    Wald standard error $\hat{\theta} \pm z/\sqrt{\mathcal{I}_{\mathrm{obs}}(\hat{\theta})}$
    in <a href="#/topic/interval-rainstorms-and-shuffles">Uncertainty in Estimates: Interval Rainstorms &amp; Permutation Shuffles</a>,
    and rescales steps in the <em>natural gradient</em> extending
    <a href="#/topic/gradient-descent-and-sgd">Gradient Descent &amp; SGD: Rolling Down Noisy Valleys</a>
    (jumping straight to the crest of the osculating parabola!).
    <strong>Zero Lies caveat:</strong> the parabola matches $\ell(\theta)$ only locally.
    For skewed models (like <strong>Poisson</strong>) or tiny samples, exact likelihood
    intervals are asymmetric; and if all $n = 40$ flips land heads ($k = n$) or tails
    ($k = 0$), $\hat{p}$ hits the boundary where $\mathcal{I}_{\mathrm{obs}}(\hat{p}) \to \infty$
    and the naive Wald width absurdly collapses to zero.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact Fisher information &amp; Cram&eacute;r&ndash;Rao SE across 3 models (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="fi-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="fi-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="fi-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 40; p0 &lt;- 0.50; k &lt;- rbinom(1, n, p0); phat &lt;- k / n
I_coin &lt;- n / (p0 * (1 - p0)); I_obs &lt;- n / (phat * (1 - phat))
I_rare &lt;- n / (0.10 * 0.90); I_norm &lt;- n; I_pois &lt;- n / 2.0
cat(sprintf("Coin k=%d phat=%.2f  I_true=%.1f (SE=%.4f)  I_obs=%.1f (SE=%.4f)\n",
    k, phat, I_coin, 1/sqrt(I_coin), I_obs, 1/sqrt(I_obs)))
cat(sprintf("Rare(0.10) I=%.1f (SE=%.4f, %.2fx)  Normal I=%.1f  Poisson(2) I=%.1f\n",
    I_rare, 1/sqrt(I_rare), I_rare/I_coin, I_norm, I_pois))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="fi-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); n, p0 = 40, 0.50
k = int(rng.binomial(n, p0)); phat = k / n
I_coin = n / (p0 * (1 - p0)); I_obs = n / (phat * (1 - phat))
I_rare, I_norm, I_pois = n / (0.10 * 0.90), float(n), n / 2.0
print(f"Coin k={k} phat={phat:.2f}  I_true={I_coin:.1f} (SE={I_coin**-0.5:.4f})  I_obs={I_obs:.1f} (SE={I_obs**-0.5:.4f})")
print(f"Rare(0.10) I={I_rare:.1f} (SE={I_rare**-0.5:.4f}, {I_rare/I_coin:.2f}x)  Normal I={I_norm:.1f}  Poisson(2) I={I_pois:.1f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>The Cram&eacute;r&ndash;Rao Speed Limit: Racing Four Estimators</h2>
  <p>
    Variance is rotational inertia around the balance point, as we saw in
    <a href="#/topic/expectation-balance-beam">Random Variables as Mass &amp; Expectation as a Balance Beam</a>.
    Given $n$ draws, you can invent dozens of ways to estimate a center $\mu_0$: take the
    <strong>Sample Mean</strong> $\bar{x}$, the <strong>Sample Median</strong> $\tilde{x}$,
    a <strong>20% Trimmed Mean</strong> $\bar{x}_{0.2}$, or a <strong>Biased Shrinkage</strong>
    rule $\hat{\mu}_\alpha = (1 - \alpha)\bar{x}$ that gently pulls estimates toward zero.
  </p>
  <p>
    The <strong>Cram&eacute;r&ndash;Rao inequality</strong> sets a universal speed limit:
    for <em>any</em> unbiased estimator $\hat{\theta}$ of a smooth statistical model, its
    variance can never beat $1/\mathcal{I}(\theta)$&mdash;no clever formula can squeeze more
    precision out of the data than the curvature of its log-likelihood allows. Below, we run
    <strong>1,000 simulated experiments</strong> of size $n$ and stack each estimator&rsquo;s
    Variance (solid) plus $\mathrm{Bias}^2$ (crimson) against the dashed floor:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Monte Carlo Estimator Race &mdash; 1,000 Draws vs. Cram&eacute;r&ndash;Rao Floor</span>
      <div class="viz-presets" role="group" aria-label="Distribution presets and bias demonstration">
        <button type="button" class="pill fi2-dist" data-dist="normal" aria-pressed="true">Normal (&sigma;=1)</button>
        <button type="button" class="pill fi2-dist" data-dist="laplace" aria-pressed="false">Laplace (unit var)</button>
        <button type="button" class="pill fi2-biastrip" id="btn-fi2-biastrip">Bias Trap (&mu;&#8320;=0.8)</button>
        <button type="button" class="pill fi2-reseed" id="btn-fi2-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-fi-race" class="viz-canvas" style="height: 355px;"
        aria-label="Two-panel Monte Carlo estimator race showing sampling distributions of Sample Mean, Sample Median, 20% Trimmed Mean, and Biased Shrinkage over 1,000 draws against the Cramér-Rao standard error band on the left, paired with stacked Variance plus Bias-squared bars compared to the vertical dashed Cramér-Rao floor on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-fi2-var"></span>Variance $\mathrm{Var}(\hat{\mu})$</span>
        <span class="legend-item" data-hl="bias-penalty"><span class="swatch" id="sw-fi2-bias"></span>$\mathrm{Bias}(\hat{\mu})^2$</span>
        <span class="legend-item"><span class="swatch" id="sw-fi2-cr" style="height:2px;border-top:2px dashed;background:none;"></span>Cram&eacute;r&ndash;Rao floor $1/\mathcal{I}(\mu)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="fi2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Sample size $n$</span>
          <span class="control-val" id="val-fi2-n">20</span>
        </div>
        <input id="sl-fi2-n" type="range" min="8" max="60" step="2" value="20" />
      </div>
      <div class="control-item" data-hl="bias-discount">
        <div class="control-label">
          <span>Shrinkage $\alpha$ in $(1-\alpha)\bar{x}$</span>
          <span class="control-val" id="val-fi2-alpha">0.25</span>
        </div>
        <input id="sl-fi2-alpha" type="range" min="0.00" max="0.50" step="0.05" value="0.25" />
      </div>
      <div class="control-item" data-hl="bias-penalty">
        <div class="control-label">
          <span>True center $\mu_0$ (move off 0 to expose bias!)</span>
          <span class="control-val" id="val-fi2-mu">0.0</span>
        </div>
        <input id="sl-fi2-mu" type="range" min="-1.0" max="1.0" step="0.1" value="0.0" />
      </div>
    </div>
    <div class="eq-bridge" id="fi2-eq"></div>
  </div>

  $$\mathrm{Var}(\hat{\theta}) \;\ge\; \frac{\hl{bias-discount}{amber}{\bigl(1 + b'(\theta)\bigr)^2}}{\hl{fisher-info}{purple}{\mathcal{I}(\theta)}}, \qquad \mathrm{MSE}(\hat{\theta}) = \mathrm{Var}(\hat{\theta}) + \hl{bias-penalty}{crimson}{b(\theta)^2}$$

  <div class="aha-box">
    <span class="aha-label">Two Ways to &ldquo;Break&rdquo; the Naive Floor (Zero Lies!)</span>
    On <strong>Normal</strong> data ($n = 20, \mu_0 = 0$), the floor is $1/20 = 0.0500$:
    the Sample Mean hugs it ($\mathrm{Var} = 0.0514$), the 20% Trimmed Mean lags slightly
    ($0.0582$), and the Sample Median trails at $0.0741$ (approaching $\pi/(2n) \approx 0.0785$).
    <strong>Caveat 1 &mdash; Bias beats the unbiased floor:</strong> with $\alpha = 0.25$,
    Biased Shrinkage $(0.75\bar{x})$ cuts variance by $0.75^2 = 0.5625\times$ straight down
    to $\mathrm{MSE} = 0.0289$&mdash;right <em>under</em> the dashed line! That does not break
    Cram&eacute;r&ndash;Rao; it pays for the speedup with bias $b(\mu_0) = -\alpha\mu_0$. Click
    <strong>Bias Trap ($\mu_0 = 0.8$)</strong>: its squared bias erupts to $0.0416$ (theory:
    $(0.25\times 0.8)^2 = 0.0400$), pushing total $\mathrm{MSE} = 0.0705$ past the Mean&rsquo;s
    $0.0514$ (foreshadowing <a href="#/topic/bias-variance-tradeoff">The Bias&ndash;Variance Tradeoff</a>!).
    <strong>Caveat 2 &mdash; Non-smooth cusps:</strong> switch to <strong>Laplace</strong>
    with matched unit variance ($b = 1/\sqrt{2}$). Its density $e^{-|x-\mu|/b}/(2b)$ has a
    sharp roof-peak cusp where $\ell''(\mu)$ does not exist, breaking smooth Bartlett
    curvature. Its score information is $\mathcal{I}(\mu) = n/b^2 = 2n$ (formal benchmark
    $0.5/n = 0.0250$): the Mean stalls at $\mathrm{Var} = 0.0500$, while the Median ($0.0340$)
    and Trimmed Mean ($0.0366$) crush it and converge toward $0.0250$ as $n$ grows.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; 1,000-draw estimator race on Normal vs. Laplace (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="fi-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="fi-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="fi-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 20; R &lt;- 1000
xn &lt;- matrix(rnorm(R * n), R, n); b &lt;- 1 / sqrt(2)
u &lt;- matrix(runif(R * n) - 0.5, R, n); xl &lt;- -b * sign(u) * log(1 - 2 * abs(u))
stats &lt;- function(x) c(mean=var(rowMeans(x)), med=var(apply(x,1,median)),
  trim20=var(apply(x,1,mean,trim=0.2)), shrink=mean((0.75*rowMeans(x))^2))
cat("Normal (CR=0.0500):  ", paste(names(stats(xn)), round(stats(xn),4), sep="=", collapse="  "), "\n")
cat("Laplace (1/I=0.0250):", paste(names(stats(xl)), round(stats(xl),4), sep="=", collapse="  "), "\n")</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="fi-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng, n, R = np.random.default_rng(42), 20, 1000
xn = rng.standard_normal((R, n)); xl = rng.laplace(0.0, 1 / np.sqrt(2), (R, n))
def stats(x):
    xs = np.sort(x, axis=1); t = int(0.2 * n)
    return dict(mean=np.var(x.mean(1), ddof=1), med=np.var(np.median(x, 1), ddof=1),
                trim20=np.var(xs[:, t:n-t].mean(1), ddof=1), shrink=np.mean((0.75 * x.mean(1))**2))
print("Normal (CR=0.0500):  ", {k: round(float(v), 4) for k, v in stats(xn).items()})
print("Laplace (1/I=0.0250):", {k: round(float(v), 4) for k, v in stats(xl).items()})</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Jeffreys&rsquo; Invariant Prior: A Ruler That Survives Relabeling</h2>
  <p>
    Suppose two scientists model the same coin, but one labels it by probability $p$ and the
    other uses the angle $\phi = \arcsin(\sqrt{p})$ or log-odds $\eta = \log\frac{p}{1-p}$.
    If both scientists declare &ldquo;I know nothing, so I&rsquo;ll put a flat uniform prior
    on <em>my</em> parameter,&rdquo; they silently contradict each other! Stretching a flat
    sheet of probability paper (foreshadowing
    <a href="#/topic/transformations-and-jacobians">Transformations &amp; Jacobians</a>)
    piles density wherever the transformation squeezes ticks together.
  </p>
  <p>
    Harold Jeffreys spotted a profound fix using Fisher information. Because
    $\sqrt{\mathcal{I}(\theta)}\,d\theta$ measures <em>statistically distinguishable steps</em>,
    setting $p_J(\theta) \propto \sqrt{\mathcal{I}(\theta)}$ makes the prior transform by
    the exact same Jacobian as probability itself! Click between <strong>Probability $p$</strong>,
    <strong>Angle $\phi = \arcsin(\sqrt{p})$</strong>, and <strong>Log-odds $\eta$</strong>
    below to watch the U-shaped $\mathrm{Beta}(\tfrac{1}{2}, \tfrac{1}{2})$ arcsine prior
    unroll into a perfectly flat line in $\phi$, while Uniform-in-$p$ warps into $\sin(2\phi)$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Jeffreys&rsquo; Invariant Prior &mdash; Reparameterizing the Ruler</span>
      <div class="viz-presets" role="group" aria-label="Coordinate parameterization presets">
        <button type="button" class="pill fi3-coord" data-coord="p" aria-pressed="true">Probability p</button>
        <button type="button" class="pill fi3-coord" data-coord="phi" aria-pressed="false">Angle &phi; = arcsin(&radic;p)</button>
        <button type="button" class="pill fi3-coord" data-coord="eta" aria-pressed="false">Log-odds &eta;</button>
        <button type="button" class="pill fi3-coord" data-coord="sigma" aria-pressed="false">Scale &sigma; (Jaynes 1/&sigma;)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-fi-jeffreys" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel Jeffreys invariant prior visualization showing equally spaced Fisher metric ticks versus uniform-in-p ticks stretched across the active parameterization on the left, paired with Jeffreys prior density versus the warped flat-in-p prior density and shaded invariant probability interval on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="jeffreys-density"><span class="swatch" id="sw-fi3-jef"></span>Jeffreys $p_J(\theta) \propto \sqrt{\mathcal{I}(\theta)}$</span>
        <span class="legend-item"><span class="swatch" id="sw-fi3-uni" style="height:2px;border-top:2px dashed;background:none;"></span>Naive flat-in-$p$ (or flat-in-$\sigma$)</span>
        <span class="legend-item"><span class="swatch" id="sw-fi3-band"></span>Tracked interval $[a, b]$ (same mass!)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="fi3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span id="lbl-fi3-a">Tracked interval start (in $p$ or $\sigma$)</span>
          <span class="control-val" id="val-fi3-a">0.05</span>
        </div>
        <input id="sl-fi3-a" type="range" min="0.02" max="0.80" step="0.01" value="0.05" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Interval width $\Delta p$ (or ratio factor)</span>
          <span class="control-val" id="val-fi3-w">0.15</span>
        </div>
        <input id="sl-fi3-w" type="range" min="0.05" max="0.30" step="0.01" value="0.15" />
      </div>
    </div>
    <div class="eq-bridge" id="fi3-eq"></div>
  </div>

  $$p_J(\theta) \propto \hl{jeffreys-density}{teal}{\sqrt{\mathcal{I}(\theta)}}, \qquad p_J(\psi) = p_J(\theta)\hl{jacobian-stretch}{amber}{\left|\frac{d\theta}{d\psi}\right|} \propto \hl{jeffreys-density}{teal}{\sqrt{\mathcal{I}(\psi)}}$$

  <div class="aha-box">
    <span class="aha-label">Unifying Coins &amp; Jaynes&rsquo; $1/\sigma$ Scale Prior</span>
    In probability $p$, the coin&rsquo;s Fisher information is $1/(p(1-p))$, yielding the
    arcsine prior $p_J(p) = \frac{1}{\pi\sqrt{p(1-p)}} = \mathrm{Beta}(\tfrac{1}{2}, \tfrac{1}{2})$.
    Watch the tracked interval $[0.05, 0.20]$: Jeffreys assigns it probability
    <strong>0.1516</strong>, while the same $0.15$-wide patch $[0.50, 0.65]$ in the middle
    gets only <strong>0.0970</strong>&mdash;and those exact numbers stay frozen when you switch
    to $\phi = \arcsin(\sqrt{p})$ (where Jeffreys is literally constant at $2/\pi \approx 0.6366$)
    or log-odds $\eta$ (where it becomes $\frac{1}{2\pi\cosh(\eta/2)}$)! Click
    <strong>Scale $\sigma$ (Jaynes $1/\sigma$)</strong> to connect directly to
    <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating: Sliding Beliefs</a>:
    for a Normal scale $\mathcal{N}(0, \sigma^2)$, $\mathcal{I}(\sigma) = 2/\sigma^2$, so
    $\sqrt{\mathcal{I}(\sigma)} \propto 1/\sigma$&mdash;literally flat in $\log\sigma$,
    reproducing E.&nbsp;T.&nbsp;Jaynes&rsquo; invariance prior!
    <strong>Zero Lies caveat:</strong> Jeffreys&rsquo; prior is strictly invariant in 1D, but
    $1/\sigma$ is <em>improper</em> ($\int_0^\infty \sigma^{-1}\,d\sigma = \infty$), multi-parameter
    determinant rules $\sqrt{\det\mathcal{I}(\mu,\sigma)} \propto 1/\sigma^2$ can diverge from
    Jaynes&rsquo; preferred $1/\sigma$, and because $\mathcal{I}(\theta)$ averages over
    <em>unobserved</em> data, Jeffreys&rsquo; prior depends on the experimental stopping rule
    (violating the strict Likelihood Principle).
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verifying Jeffreys&rsquo; invariance across $p$, $\phi$, and $\eta$ (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="fi-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="fi-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="fi-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>phi &lt;- function(p) asin(sqrt(p))
mass_p &lt;- function(a, b) pbeta(b, 0.5, 0.5) - pbeta(a, 0.5, 0.5)
mass_phi &lt;- function(a, b) (2 / pi) * (phi(b) - phi(a))
mass_eta &lt;- function(a, b) integrate(function(e) 1/(2*pi*cosh(e/2)), qlogis(a), qlogis(b))$value
cat(sprintf("[0.05,0.20]: p=%.4f  phi=%.4f  eta=%.4f\n", mass_p(0.05,0.20), mass_phi(0.05,0.20), mass_eta(0.05,0.20)))
cat(sprintf("[0.50,0.65]: p=%.4f  phi=%.4f  eta=%.4f\n", mass_p(0.50,0.65), mass_phi(0.50,0.65), mass_eta(0.50,0.65)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="fi-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
def mass_p(a, b):
    dx = (b - a) / 20000; u = a + (np.arange(20000) + 0.5) * dx
    return float(dx * np.sum(1 / (np.pi * np.sqrt(u * (1 - u)))))
mass_phi = lambda a, b: float((2 / np.pi) * (np.arcsin(np.sqrt(b)) - np.arcsin(np.sqrt(a))))
def mass_eta(a, b):
    lo, hi = np.log(a / (1 - a)), np.log(b / (1 - b)); dx = (hi - lo) / 20000
    e = lo + (np.arange(20000) + 0.5) * dx
    return float(dx * np.sum(1 / (2 * np.pi * np.cosh(e / 2))))
print(f"[0.05,0.20]: p={mass_p(0.05,0.20):.4f}  phi={mass_phi(0.05,0.20):.4f}  eta={mass_eta(0.05,0.20):.4f}")
print(f"[0.50,0.65]: p={mass_p(0.50,0.65):.4f}  phi={mass_phi(0.50,0.65):.4f}  eta={mass_eta(0.50,0.65):.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="fi-q1" data-answer="b">
    <p class="quiz-q">
      1. With $n = 40$ independent coin flips, which true probability has the
      <strong>sharpest</strong> expected log-likelihood peak (largest Fisher information
      $\mathcal{I}(p)$ and smallest Cram&eacute;r&ndash;Rao standard error)?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        $p_0 = 0.50$, because a fair coin has the highest entropy and most balanced outcomes.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $p_0 = 0.10$, because $\mathcal{I}(p) = n / (p(1-p))$ rises sharply toward the edges ($444.4$ vs. $160.0$ at $p_0 = 0.50$).
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Both have the exact same sharpness because the sample size $n = 40$ is identical.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="fi-q2" data-answer="a">
    <p class="quiz-q">
      2. In the 1,000-draw estimator race on $\mathcal{N}(0, 1)$ with $n = 20$, the biased
      shrinkage estimator $\hat{\mu} = 0.75\bar{x}$ achieves $\mathrm{MSE} \approx 0.029$,
      well below the Cram&eacute;r&ndash;Rao floor $1/n = 0.050$. Why does this
      <strong>not</strong> violate the Cram&eacute;r&ndash;Rao theorem?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The $1/\mathcal{I}(\theta)$ floor applies specifically to <em>unbiased</em> estimators; shrinking toward zero introduces bias $b(\mu_0) = -0.25\mu_0$, which helps at $\mu_0 = 0$ but blows up $\mathrm{MSE}$ when $\mu_0$ moves away from zero.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because 1,000 Monte Carlo draws are too few for the Sample Mean to reach the bound.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because the Normal distribution has a non-smooth cusp where $-\mathbb{E}[\ell''(\mu)]$ fails.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="fi-q3" data-answer="c">
    <p class="quiz-q">
      3. Why does Jeffreys&rsquo; prior $p_J(\theta) \propto \sqrt{\mathcal{I}(\theta)}$ turn a
      Bernoulli coin&rsquo;s U-shaped $\mathrm{Beta}(\tfrac{1}{2}, \tfrac{1}{2})$ prior into
      a completely flat horizontal line when you reparameterize to $\phi = \arcsin(\sqrt{p})$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because the sine transformation destroys all information in the data, making every $\phi$ equally likely.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because any prior becomes uniform when you plot it in radians instead of probabilities.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because the Jacobian $dp/d\phi = 2\sqrt{p(1-p)}$ cancels the $1/\sqrt{p(1-p)}$ curvature factor exactly, making Fisher information constant ($\mathcal{I}(\phi) = 4$) everywhere.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
