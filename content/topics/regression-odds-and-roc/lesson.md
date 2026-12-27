<section class="prose">
  <h2><span class="sec-num">9.1</span>Sliding a Bell Past a Cliff: Logistic Regression &amp; the Divide-by-4 Rule</h2>
  <p>
    How do you predict a binary outcome ($Y = 0$ or $Y = 1$) from a continuous feature $x$?
    Imagine an unseen <strong>latent stress score</strong>
    $Y^* = \beta_0 + \beta_1 x + \varepsilon$, where the noise $\varepsilon$ follows the
    symmetric <strong>Logistic$(0, 1)$</strong> bell (a slightly heavier-tailed cousin of
    the Normal bell whose CDF is the sigmoid $\sigma(z) = (1 + e^{-z})^{-1}$; see
    <a href="#/topic/distribution-stories">The Zoo Isn&rsquo;t Random: Stories Behind the Classic Distributions</a>
    and <a href="#/topic/periodic-table-limit-laws">The Periodic Table of Limit Laws</a>).
    Whenever stress crosses the cliff at $Y^* > 0$, event $Y = 1$ fires!
  </p>
  <p>
    Slide $x$ below to push that latent bell past the cliff. The shaded area to the right
    of 0 traces out the exact <strong>logistic S-curve</strong>&mdash;and notice that its
    steepest slope always happens right at the midpoint ($p = 0.5$), where it equals
    <strong>$\beta_1 / 4$</strong>. Click <strong>Complete Sep. ($\beta_1 = 8$)</strong> to
    see why unregularized logistic regression breaks when classes separate cleanly:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Latent Stress Bell Past Cliff &rarr; Logistic S-Curve &amp; Divide-by-4 Slope</span>
      <div class="viz-presets" role="group" aria-label="Logistic slope presets">
        <button type="button" class="pill lat-preset" data-b1="0.8" data-b0="0.0" data-x="0.6">Gentle (&beta;&#8321;=0.8)</button>
        <button type="button" class="pill lat-preset" data-b1="2.0" data-b0="0.0" data-x="0.4">Steep (&beta;&#8321;=2.0)</button>
        <button type="button" class="pill lat-preset" data-b1="1.2" data-b0="-2.0" data-x="1.6">Shifted (&beta;&#8320;=-2)</button>
        <button type="button" class="pill lat-preset" data-b1="8.0" data-b0="0.0" data-x="0.2">Complete Sep. (&beta;&#8321;=8)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-latent" class="viz-canvas" style="height: 325px;"
        aria-label="Dual panel showing a sliding Logistic latent stress bell crossing a cliff at 0 on the left, tracing out the Logistic S-curve with local tangent slope and Divide-by-4 midpoint slope on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="sigmoid-prob"><span class="swatch" id="sw-lat-area"></span>$\mathbb{P}(Y^* > 0) = p(x)$</span>
        <span class="legend-item"><span class="swatch" id="sw-lat-curve"></span>Logistic S-curve $\sigma(\beta_0 + \beta_1 x)$</span>
        <span class="legend-item" data-hl="divide-by-four"><span class="swatch" id="sw-lat-tan" style="height:2px;border-top:2px dashed;background:none;"></span>Divide-by-4 slope ($\beta_1/4$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="lat-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Feature value $x$</span>
          <span class="control-val" id="val-lat-x">x = 0.6</span>
        </div>
        <input id="sl-lat-x" type="range" min="-4.0" max="4.0" step="0.2" value="0.6" />
      </div>
      <div class="control-item" data-hl="divide-by-four">
        <div class="control-label">
          <span>Slope $\beta_1$</span>
          <span class="control-val" id="val-lat-b1">&beta;&#8321; = 1.2</span>
        </div>
        <input id="sl-lat-b1" type="range" min="0.2" max="8.0" step="0.2" value="1.2" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Intercept $\beta_0$</span>
          <span class="control-val" id="val-lat-b0">&beta;&#8320; = 0.0</span>
        </div>
        <input id="sl-lat-b0" type="range" min="-3.0" max="3.0" step="0.5" value="0.0" />
      </div>
    </div>
    <div class="eq-bridge" id="lat-eq"></div>
  </div>

  $$\hl{sigmoid-prob}{teal}{\mathbb{P}(Y = 1 \mid x)} \;=\; \frac{1}{1 + e^{-(\beta_0 + \beta_1 x)}}, \qquad \max_x \frac{dp}{dx} \;=\; \hl{divide-by-four}{amber}{\frac{\beta_1}{4}}$$

  <div class="aha-box">
    <span class="aha-label">Why Straight Lines Break &mdash; &amp; The Complete-Separation Caveat</span>
    A straight line $a + bx$ happily predicts impossible probabilities like &minus;0.2 or 1.3.
    The S-curve solves that by squeezing linear predictors smoothly into $(0, 1)$, fitting
    coefficients by maximum likelihood from
    <a href="#/topic/likelihood-and-surprise">Turning Probability Backwards: Likelihood, Surprise &amp; Information</a>.
    Because $\frac{dp}{dx} = \beta_1 p(1 - p)$ peaks when $p = 0.5$ (where $p(1-p) = 1/4$),
    dividing $\beta_1$ by 4 gives an instant upper bound on the probability jump from a
    one-unit increase in $x$. Watch the caveat on <strong>Complete Sep. ($\beta_1 = 8$)</strong>:
    if a single threshold cleanly separates all zeros from all ones, the MLE drives
    $\beta_1 \to +\infty$ into a vertical step&mdash;calling for shrinkage in
    <a href="#/topic/regularization-ridge-lasso">Ridge vs. Lasso Regularization</a>.
    For $K$ competing classes instead of 2, this S-curve generalizes straight into
    <a href="#/topic/cross-entropy-softmax">Softmax &amp; Cross-Entropy in Classifiers</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Latent Logistic cliff &amp; Divide-by-4 slope (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ro-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ro-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ro-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(9); b0 &lt;- 0; b1 &lt;- 1.2; xs &lt;- c(-1, 0, 1)
eps &lt;- rlogis(50000)                                    # Logistic(0, 1) noise
sim_p &lt;- sapply(xs, function(x) mean(b0 + b1 * x + eps &gt; 0))
exact &lt;- plogis(b0 + b1 * xs)
slope_mid &lt;- (plogis(b1 * 0.01) - plogis(-b1 * 0.01)) / 0.02
c(sim = round(sim_p, 3), exact = round(exact, 3),
  slope_mid = round(slope_mid, 3), b1_over_4 = b1 / 4)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ro-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(9); b0, b1 = 0.0, 1.2
sig = lambda z: 1.0 / (1.0 + np.exp(-z))
u = rng.random(50000); eps = np.log(u / (1.0 - u))      # Logistic(0, 1) noise
xs = np.array([-1.0, 0.0, 1.0])
sim_p = np.array([(b0 + b1 * x + eps &gt; 0).mean() for x in xs])
slope_mid = (sig(b1 * 0.01) - sig(-b1 * 0.01)) / 0.02
print(f"sim={np.round(sim_p,3)} exact={np.round(sig(b0+b1*xs),3)} slope={slope_mid:.3f} b1/4={b1/4:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">9.2</span>The Log-Odds Ledger: Turning Multiplication Into Addition</h2>
  <p>
    In probability space, evidence combines awkwardly because probabilities are trapped
    inside $[0, 1]$. Switch to <strong>odds</strong> ($\frac{p}{1 - p}$) and Bayes&rsquo;
    rule multiplies by likelihood ratios. Take $\log$ once more&mdash;moving to
    <strong>log-odds</strong> (the <em>logit</em>)&mdash;and multiplication transforms into
    simple <strong>brick-by-brick addition</strong>.
  </p>
  <p>
    Drag the base log-odds $\beta_0$ and two evidence clues ($\Delta_1, \Delta_2$) below
    to watch all three scales move in lockstep: an additive <strong>log-odds ledger</strong>,
    multiplicative <strong>odds</strong>, and a bounded <strong>probability bar</strong>
    showing how hard it becomes to budge $p$ near 0 or 1:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Synchronized Evidence Ledger &mdash; Log-Odds, Odds &amp; Probability</span>
      <div class="viz-presets" role="group" aria-label="Evidence ledger presets">
        <button type="button" class="pill led-preset" data-b0="-2.2" data-d1="1.6" data-d2="1.2">Rare + Two Clues</button>
        <button type="button" class="pill led-preset" data-b0="0.0" data-d1="1.4" data-d2="1.4">Balanced Start</button>
        <button type="button" class="pill led-preset" data-b0="-4.0" data-d1="2.2" data-d2="0.8">Very Rare (p&lt;2%)</button>
        <button type="button" class="pill led-preset" data-b0="-0.4" data-d1="2.2" data-d2="-2.0">Conflicting Clues</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ledger" class="viz-canvas" style="height: 295px;"
        aria-label="Three synchronized horizontal bands showing additive log-odds evidence bricks, multiplicative odds factors, and the nonlinear probability shift on the 0 to 1 bar"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="base-log-odds"><span class="swatch" id="sw-led-base"></span>Base log-odds $\beta_0$</span>
        <span class="legend-item"><span class="swatch" id="sw-led-pos"></span>Positive clue ($\Delta > 0$)</span>
        <span class="legend-item"><span class="swatch" id="sw-led-neg"></span>Negative clue ($\Delta < 0$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="led-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="base-log-odds">
        <div class="control-label">
          <span>Base prior $\beta_0$ (log-odds)</span>
          <span class="control-val" id="val-led-b0">&beta;&#8320; = -2.2</span>
        </div>
        <input id="sl-led-b0" type="range" min="-4.6" max="2.0" step="0.2" value="-2.2" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Clue 1 ($\Delta_1 = \beta_1 x_1$)</span>
          <span class="control-val" id="val-led-d1">&Delta;&#8321; = +1.6</span>
        </div>
        <input id="sl-led-d1" type="range" min="-3.0" max="3.0" step="0.2" value="1.6" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Clue 2 ($\Delta_2 = \beta_2 x_2$)</span>
          <span class="control-val" id="val-led-d2">&Delta;&#8322; = +1.2</span>
        </div>
        <input id="sl-led-d2" type="range" min="-3.0" max="3.0" step="0.2" value="1.2" />
      </div>
    </div>
    <div class="eq-bridge" id="led-eq"></div>
  </div>

  $$\log\frac{p}{1 - p} \;=\; \hl{base-log-odds}{blue}{\beta_0} + \beta_1 x_1 + \beta_2 x_2 \quad\Longleftrightarrow\quad \frac{p}{1 - p} \;=\; \hl{base-log-odds}{blue}{e^{\beta_0}}\cdot \hl{odds-multipliers}{teal}{e^{\beta_1 x_1}\cdot e^{\beta_2 x_2}}$$

  <div class="aha-box">
    <span class="aha-label">Jaynes&rsquo; Evidence Ledger: Decibels &amp; Additive Bayes Updates</span>
    In <em>Probability Theory: The Logic of Science</em> (Ch.&nbsp;4), E.&nbsp;T. Jaynes
    highlights how natural the logit scale is for human reasoning: measuring evidence in
    <strong>decibels</strong> ($10\log_{10}\frac{p}{1-p}$) turns Bayes&rsquo; rule from
    <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>
    into a running balance sheet where every independent clue simply adds or subtracts
    points&mdash;exactly the linear geometry of
    <a href="#/topic/linear-regression-geometry">Linear Regression as Orthogonal Shadow Projection</a>,
    just mapped onto log-odds instead of raw outcomes.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Additive log-odds vs. multiplicative odds (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ro-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ro-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ro-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>p0 &lt;- 0.10; lr1 &lt;- 10; lr2 &lt;- 5                         # 2 positive clues
odds_post &lt;- (p0 / (1 - p0)) * lr1 * lr2                # multiplicative odds
logit_post &lt;- qlogis(p0) + log(lr1) + log(lr2)          # additive log-odds
p_from_odds  &lt;- odds_post / (1 + odds_post)
p_from_logit &lt;- plogis(logit_post)
c(odds = round(odds_post, 2), db = round(10 * log10(odds_post), 2),
  p_odds = round(p_from_odds, 4), p_logit = round(p_from_logit, 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ro-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
p0, lr1, lr2 = 0.10, 10.0, 5.0                          # 2 positive clues
odds_post = (p0 / (1 - p0)) * lr1 * lr2                 # multiplicative odds
logit_post = math.log(p0 / (1 - p0)) + math.log(lr1) + math.log(lr2)
p_from_odds  = odds_post / (1 + odds_post)
p_from_logit = 1.0 / (1.0 + math.exp(-logit_post))
print(f"odds={odds_post:.2f} db={10*math.log10(odds_post):.2f} p_odds={p_from_odds:.4f} p_logit={p_from_logit:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">9.3</span>The Sweeping Gate: Thresholds, ROC/AUC &amp; the Rare Base-Rate Trap</h2>
  <p>
    A logistic model outputs a probability or score $S$&mdash;not yet a decision. To act,
    you must place a <strong>cutoff gate $\tau$</strong> between two overlapping score
    bells: Negatives $\mathcal{N}(0, 1)$ and Positives $\mathcal{N}(d', 1)$.
    <strong>Drag the vertical gate $\tau$ directly</strong> on the bell plot below to watch
    the confusion counts ($\mathrm{TP}, \mathrm{FP}, \mathrm{FN}, \mathrm{TN}$) and
    operating point sweep along the curve. Then click <strong>Rare (1%)</strong> and toggle
    between <strong>ROC Curve</strong> and <strong>Precision&ndash;Recall</strong>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Sweeping Decision Gate &mdash; Score Bells, ROC/AUC &amp; Precision&ndash;Recall</span>
      <div class="viz-presets" role="group" aria-label="Classification view and presets">
        <button type="button" class="pill roc-view" data-view="roc" aria-pressed="true">ROC Curve</button>
        <button type="button" class="pill roc-view" data-view="pr" aria-pressed="false">Precision&ndash;Recall</button>
        <button type="button" class="pill roc-preset" data-pi="0.50" data-d="2.0" data-tau="1.0">Balanced (50%)</button>
        <button type="button" class="pill roc-preset" data-pi="0.01" data-d="2.5" data-tau="1.5">Rare (1%)</button>
        <button type="button" class="pill roc-preset" data-pi="0.50" data-d="0.8" data-tau="0.4">Noisy (d&prime;=0.8)</button>
        <button type="button" class="pill roc-preset" data-pi="0.20" data-d="3.2" data-tau="1.6">Sharp (d&prime;=3.2)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-roc" class="viz-canvas" style="height: 335px;"
        aria-label="Dual panel showing overlapping Negative and Positive Gaussian score bells with a draggable threshold gate and confusion counts on the left, paired with either the ROC curve and AUC or the Precision-Recall curve on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-roc-neg"></span>Negatives $\mathcal{N}(0, 1)$</span>
        <span class="legend-item" data-hl="bell-separation"><span class="swatch" id="sw-roc-pos"></span>Positives $\mathcal{N}(d', 1)$</span>
        <span class="legend-item" data-hl="false-alarm-flood"><span class="swatch" id="sw-roc-fp"></span>False alarms ($\mathrm{FP}$)</span>
        <span class="legend-item"><span class="swatch" id="sw-roc-gate" style="height:2px;border-top:2px dashed;background:none;"></span>Threshold gate $\tau$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="roc-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Threshold gate $\tau$ (drag on plot!)</span>
          <span class="control-val" id="val-roc-tau">&tau; = 1.2</span>
        </div>
        <input id="sl-roc-tau" type="range" min="-2.5" max="5.0" step="0.1" value="1.2" />
      </div>
      <div class="control-item" data-hl="bell-separation">
        <div class="control-label">
          <span>Separation $d'$</span>
          <span class="control-val" id="val-roc-d">d&prime; = 2.2</span>
        </div>
        <input id="sl-roc-d" type="range" min="0.2" max="3.6" step="0.2" value="2.2" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Base rate / prevalence $\pi$</span>
          <span class="control-val" id="val-roc-pi">&pi; = 50%</span>
        </div>
        <input id="sl-roc-pi" type="range" min="0.01" max="0.50" step="0.01" value="0.50" />
      </div>
    </div>
    <div class="eq-bridge" id="roc-eq"></div>
  </div>

  $$\mathrm{PPV} \;=\; \frac{\pi\,\mathrm{TPR}}{\pi\,\mathrm{TPR} + \hl{false-alarm-flood}{crimson}{(1 - \pi)\,\mathrm{FPR}}}, \qquad \mathrm{AUC} \;=\; \hl{auc-ranking}{blue}{\mathbb{P}(S_+ > S_-)} \;=\; \Phi\!\left(\hl{bell-separation}{amber}{\frac{d'}{\sqrt{2}}}\right)$$

  <div class="aha-box">
    <span class="aha-label">Why High ROC AUC Can Still Flood You With False Alarms</span>
    Look closely when you click <strong>Rare (1%)</strong>: the model separates classes
    superbly ($d' = 2.5 \implies \mathrm{AUC} \approx 0.96$)! Yet because 99% of cases are
    negative, even a modest $\mathrm{FPR} \approx 6.7\%$ generates <em>far more</em> false
    positives than true positives&mdash;crushing Precision ($\mathrm{PPV}$) down near 11%,
    the exact Bayes base-rate trap from
    <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>!
    Notice that the <strong>ROC curve never moves</strong> when prevalence $\pi$ changes,
    whereas the <strong>Precision&ndash;Recall curve</strong> immediately exposes the false-alarm
    flood. Choosing the right $\tau$ is therefore always a cost decision, identical to the
    overlapping-bell tradeoff in
    <a href="#/topic/ab-testing-and-power">A/B Testing, Power &amp; Minimum Detectable Effects</a>.
    Under asymmetric mistake costs $C_{\mathrm{FP}}$ and $C_{\mathrm{FN}}$, David MacKay
    (<em>Information Theory, Inference, and Learning Algorithms</em>, Ch.&nbsp;36) shows
    that the Bayes-optimal gate fires whenever posterior odds clear the cost ratio
    $\frac{p}{1 - p} > \frac{C_{\mathrm{FP}}}{C_{\mathrm{FN}}}$&mdash;which drops
    straight onto our additive log-odds ledger as $\eta > \log\frac{C_{\mathrm{FP}}}{C_{\mathrm{FN}}}$.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact AUC &amp; rare base-rate PPV collapse (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ro-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ro-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ro-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(19); d &lt;- 2.5; tau &lt;- 1.5
tpr &lt;- pnorm(tau, mean = d, lower.tail = FALSE)
fpr &lt;- pnorm(tau, mean = 0, lower.tail = FALSE)
ppv &lt;- function(pi) (pi * tpr) / (pi * tpr + (1 - pi) * fpr)
auc_mc &lt;- mean(rnorm(20000, mean = d) &gt; rnorm(20000, mean = 0))
c(TPR = round(tpr, 3), FPR = round(fpr, 3), PPV_50 = round(ppv(0.5), 3),
  PPV_1 = round(ppv(0.01), 3), AUC_exact = round(pnorm(d / sqrt(2)), 3), AUC_mc = round(auc_mc, 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ro-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
rng = np.random.default_rng(19); d, tau = 2.5, 1.5
phi = lambda z: 0.5 * math.erfc(-z / math.sqrt(2))
tpr, fpr = 1.0 - phi(tau - d), 1.0 - phi(tau)
ppv = lambda pi: (pi * tpr) / (pi * tpr + (1 - pi) * fpr)
auc_mc = (rng.normal(d, 1.0, 20000) &gt; rng.normal(0.0, 1.0, 20000)).mean()
print(f"TPR={tpr:.3f} FPR={fpr:.3f} PPV_50={ppv(0.5):.3f} PPV_1={ppv(0.01):.3f} AUC={phi(d/math.sqrt(2)):.3f} MC={auc_mc:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">9.4</span>Check Your Intuition</h2>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      1. A logistic regression reports slope $\beta_1 = 0.8$ on predictor $x$. By the
      <strong>Divide-by-4 rule</strong>, what is the <em>maximum</em> increase in
      probability $\mathbb{P}(Y = 1 \mid x)$ from increasing $x$ by 1 unit?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Always $+0.80$ (+80 percentage points) everywhere along the curve.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        At most $+0.20$ (+20 percentage points), occurring near $p = 0.5$ (and smaller near 0 or 1).
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        At most $+0.08$ (+8 percentage points), occurring only when $p$ is close to 1.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="c">
    <p class="quiz-q">
      2. You deploy a disease detector with $\mathrm{AUC} = 0.96$ from a balanced lab
      dataset ($\pi = 50\%$) into a clinic where only <strong>1%</strong> of patients
      have the disease ($\pi = 1\%$). What happens to the <strong>ROC curve</strong> and
      to <strong>Precision ($\mathrm{PPV}$)</strong>?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Both ROC AUC and Precision plunge sharply because the score bells overlap more.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Both stay unchanged because the classifier&rsquo;s weights didn&rsquo;t change.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The ROC curve stays identical, while Precision plunges because false positives from the 99% negative majority swamp the few true positives.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
