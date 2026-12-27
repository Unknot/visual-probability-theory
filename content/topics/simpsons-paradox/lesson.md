<section class="prose">
  <h2><span class="sec-num">01</span>Hidden Walls &amp; Lurking Slabs: How Two Winning Bars Collapse Into a Loss</h2>
  <p>
    In <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>,
    you saw how slicing a unit square by a subgroup reveals conditional probabilities. Now imagine
    two treatments&mdash;<strong>A</strong> and <strong>B</strong>&mdash;tested across two
    hidden slabs of different difficulty (say, <em>small</em> vs. <em>large</em> kidney stones).
    Inside the <strong>Small</strong> slab, Treatment A wins. Inside the <strong>Large</strong>
    slab, Treatment A <em>still</em> wins. Now knock down the hidden wall and collapse the two
    tilted bars into a single pooled average. Impossible as it sounds, Treatment A suddenly loses
    overall!
  </p>
  <p>
    Explore this live below. Pick one of the classic datasets&mdash;<strong>Kidney Stones</strong>
    (Charig et&nbsp;al., 1986), <strong>UC Berkeley (Depts A &amp; F)</strong>
    (Bickel et&nbsp;al., 1975), <strong>Hospital Triage</strong>, or
    <strong>Balanced No-Paradox</strong>&mdash;then drag the <strong>A-share in hard slab
    $w_A$</strong> slider. On the right, watch the <strong>Baker&ndash;Kramer vector-addition
    diagram</strong> turn each subgroup into a slope arrow $(n_z, s_z)$ whose tilt is its
    success rate $s_z / n_z$, and add the two arrows tip-to-tail to reveal the pooled diagonal:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Pooled vs. Stratified Slabs &amp; Baker&ndash;Kramer Vector Addition</span>
      <div class="viz-presets" role="group" aria-label="Simpson's paradox dataset presets and animation control">
        <button type="button" class="pill sp1-preset" data-preset="kidney" aria-pressed="true">Kidney Stones</button>
        <button type="button" class="pill sp1-preset" data-preset="berkeley" aria-pressed="false">UC Berkeley (A &amp; F)</button>
        <button type="button" class="pill sp1-preset" data-preset="triage" aria-pressed="false">Hospital Triage</button>
        <button type="button" class="pill sp1-preset" data-preset="balanced" aria-pressed="false">Balanced No-Paradox</button>
        <button type="button" class="pill sp1-anim" id="btn-sp1-anim" aria-pressed="false">Animate Collapse</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-sp-slabs" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel Simpson's paradox visualization showing stratified and collapsed pooled unit-square bar slabs for Treatment A and Treatment B on the left, paired with a Baker-Kramer vector-addition parallelogram on the right demonstrating how unequal slab widths flip the pooled slope even when every subgroup slope favors A"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-sp1-a"></span><span id="lbl-sp1-a">Open Surg (A)</span></span>
        <span class="legend-item"><span class="swatch" id="sw-sp1-b"></span><span id="lbl-sp1-b">PCNL (B)</span></span>
        <span class="legend-item" data-hl="pooled-rate"><span class="swatch" id="sw-sp1-pool" style="height:2px;border-top:2px dashed;background:none;"></span>Pooled sum slope</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="sp1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="slab-weight">
        <div class="control-label">
          <span>Share of Group A in harder slab $w_A = \mathbb{P}(Z = 2 \mid X = A)$</span>
          <span class="control-val" id="val-sp1-wa">0.751</span>
        </div>
        <input id="sl-sp1-wa" type="range" min="0.05" max="0.95" step="0.005" value="0.751" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Wall collapse (0 = stratified, 1 = pooled average)</span>
          <span class="control-val" id="val-sp1-mix">0.00</span>
        </div>
        <input id="sl-sp1-mix" type="range" min="0" max="1" step="0.02" value="0" />
      </div>
    </div>
    <div class="eq-bridge" id="sp1-eq"></div>
  </div>

  $$\begin{aligned}
  \hl{pooled-rate}{crimson}{\mathbb{P}(Y = 1 \mid X = x)} &= \sum_{z \in \{1, 2\}} \hl{stratum-rate}{teal}{\mathbb{P}(Y = 1 \mid X = x, Z = z)} \\
  &\qquad\quad \times \hl{slab-weight}{gold}{\mathbb{P}(Z = z \mid X = x)} \\
  &= (1 - w_x)\,r_{x,1} + \hl{slab-weight}{gold}{w_x}\,r_{x,2}
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">Unequal Denominators Bend the Diagonal</span>
    In <strong>Kidney Stones</strong>, open surgery (A) outperforms percutaneous treatment (B) on
    <em>small</em> stones ($81/87 = 93.1\%$ vs. $234/270 = 86.7\%$) and on <em>large</em> stones
    ($192/263 = 73.0\%$ vs. $55/80 = 68.8\%$). Yet A gets assigned large, difficult stones
    $75.1\%$ of the time ($w_A = 0.751$), while B sees large stones only $22.9\%$ of the time
    ($w_B = 0.229$). On the Baker&ndash;Kramer diagram, A&rsquo;s two arrows are each steeper than
    B&rsquo;s matching arrows&mdash;yet A travels most of its horizontal run along the flatter
    large-stone vector, dragging its pooled diagonal down to $78.0\%$ vs. B&rsquo;s $82.6\%$!
    Drag $w_A$ below the crossover threshold $w_A^* = 0.524$ and the reversal vanishes instantly.
    The exact same geometry drives <strong>UC Berkeley (Depts A &amp; F)</strong>, where women
    have higher admission rates inside both Dept&nbsp;A ($82.4\%$ vs. $62.1\%$) and Dept&nbsp;F
    ($7.0\%$ vs. $5.9\%$), yet men lead pooled ($44.6\%$ vs. $25.2\%$). <strong>Zero Lies
    caveat:</strong> a reversal is mathematically <em>impossible</em> when slab weights match
    ($w_A = w_B$, as in <strong>Balanced No-Paradox</strong>, where A leads $83.1\%$ vs.
    $77.7\%$), or when $Z$ does not strongly change the baseline outcome rate $r_1 - r_2$.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Kidney Stones rates &amp; crossover weight $w_A^*$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="sp-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="sp-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="sp-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>A_ok &lt;- c(81, 192); A_n &lt;- c(87, 263)
B_ok &lt;- c(234, 55); B_n &lt;- c(270, 80)
rA &lt;- A_ok / A_n; rB &lt;- B_ok / B_n
pA &lt;- sum(A_ok) / sum(A_n); pB &lt;- sum(B_ok) / sum(B_n)
wA_star &lt;- (pB - rA[1]) / (rA[2] - rA[1])
cat(sprintf("A: %.3f, %.3f | pool %.3f\n", rA[1], rA[2], pA))
cat(sprintf("B: %.3f, %.3f | pool %.3f | wA*=%.3f\n", rB[1], rB[2], pB, wA_star))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="sp-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
A_ok, A_n = np.array([81, 192]), np.array([87, 263])
B_ok, B_n = np.array([234, 55]), np.array([270, 80])
rA, rB = A_ok / A_n, B_ok / B_n
pA, pB = A_ok.sum() / A_n.sum(), B_ok.sum() / B_n.sum()
wA_star = (pB - rA[0]) / (rA[1] - rA[0])
print(f"A: {rA[0]:.3f}, {rA[1]:.3f} | pool {pA:.3f} | B: {rB[0]:.3f}, {rB[1]:.3f} | pool {pB:.3f} | wA*={wA_star:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Continuous Regression Cloud Reversal: When Every Cluster Climbs Yet the Line Drops</h2>
  <p>
    Simpson&rsquo;s paradox is not just a quirky $2 \times 2$ table trick. It strikes continuous
    data too&mdash;turning a positive trend inside every single cohort into a negative slope once
    you erase the group colors and fit one pooled ordinary least squares (OLS) line!
  </p>
  <p>
    Connecting <a href="#/topic/covariance-and-correlation">Covariance &amp; Correlation as Shadow
    Geometry</a> and <a href="#/topic/linear-regression-geometry">Linear Regression as Orthogonal
    Shadow Projection</a>, the Law of Total Covariance splits total covariance into two pieces:
    average covariance <em>within</em> each group, plus covariance <em>between</em> group centers.
    Below, three clusters of 40 points each share the exact same strictly positive within-group
    slope $\beta_W = +0.850$. Drag <strong>Between-group vertical step $\Delta y$</strong> upward
    from $-2.6$ toward $+2.0$ and watch the pooled slope balance beam on the right tip smoothly
    past zero:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Continuous Cloud Reversal &amp; Variance-Weighted Slope Balance</span>
      <div class="viz-presets" role="group" aria-label="Regression cloud reversal presets">
        <button type="button" class="pill sp2-preset" data-preset="paradox" aria-pressed="true">Paradox (&Delta;y=&minus;2.6)</button>
        <button type="button" class="pill sp2-preset" data-preset="flat" aria-pressed="false">Flat Pooled (crossover)</button>
        <button type="button" class="pill sp2-preset" data-preset="aligned" aria-pressed="false">Aligned (&Delta;y=+2.0)</button>
        <button type="button" class="pill sp2-preset" data-preset="tight" aria-pressed="false">Tight X (&Delta;x=0.6)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-sp-reg" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel continuous Simpson's paradox visualization showing three grouped scatter clusters each with a positive within-group OLS regression line alongside a thick dashed pooled OLS line that flips from negative to positive on the left, paired with a variance-weighted slope balance beam showing how within-group and between-group slopes average into the pooled slope on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-sp2-g1"></span>Group 1</span>
        <span class="legend-item"><span class="swatch" id="sw-sp2-g2"></span>Group 2</span>
        <span class="legend-item"><span class="swatch" id="sw-sp2-g3"></span>Group 3</span>
        <span class="legend-item"><span class="swatch" id="sw-sp2-pool" style="height:2px;border-top:2px dashed;background:none;"></span>Pooled OLS ($\beta_{\mathrm{pool}}$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="sp2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="between-slope">
        <div class="control-label">
          <span>Between-group vertical step $\Delta y$ (drag negative to flip!)</span>
          <span class="control-val" id="val-sp2-dy">&minus;2.60</span>
        </div>
        <input id="sl-sp2-dy" type="range" min="-4.2" max="2.6" step="0.05" value="-2.6" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Horizontal cluster spacing $\Delta x$</span>
          <span class="control-val" id="val-sp2-dx">2.00</span>
        </div>
        <input id="sl-sp2-dx" type="range" min="0.2" max="3.0" step="0.05" value="2.0" />
      </div>
    </div>
    <div class="eq-bridge" id="sp2-eq"></div>
  </div>

  $$\begin{aligned}
  \mathrm{Cov}(X, Y) &= \hl{within-slope}{blue}{\mathbb{E}[\mathrm{Cov}(X, Y \mid Z)]} + \hl{between-slope}{amber}{\mathrm{Cov}(\mathbb{E}[X \mid Z],\,\mathbb{E}[Y \mid Z])} \\
  \beta_{\mathrm{pool}} &= \hl{within-slope}{blue}{\frac{S_{XX}^{\mathrm{W}}}{S_{XX}^{\mathrm{T}}}\,\beta_W} + \hl{between-slope}{amber}{\frac{S_{XX}^{\mathrm{B}}}{S_{XX}^{\mathrm{T}}}\,\beta_B}
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">A Lever Arm That Overpowers Every Cluster</span>
    Notice the exact weights on the balance beam! At $\Delta x = 2.0$ and $\Delta y = -2.6$,
    within-group $X$-variance accounts for only $S_{XX}^{\mathrm{W}} / S_{XX}^{\mathrm{T}} = 0.203$
    ($20.3\%$) of the total spread, whereas the gap between cluster centers supplies
    $S_{XX}^{\mathrm{B}} / S_{XX}^{\mathrm{T}} = 0.797$ ($79.7\%$). So the negative between-group
    slope ($\beta_B = -1.300$) pulls the pooled OLS line all the way from $+0.850$ down to
    $\beta_{\mathrm{pool}} = -0.863$! Shrink $\Delta x$ in <strong>Tight X</strong>
    ($\Delta x = 0.6$): now between-group leverage collapses and the positive within-group slope dominates
    even though the vertical staircase is still steep. <strong>Zero Lies caveat:</strong> this
    exact two-term decomposition holds when all clusters share the same within-group slope
    $\beta_W$ (otherwise $S_{XX}^{\mathrm{W}} \beta_W$ is the $S_{XX,g}$-weighted average of
    individual cluster slopes). And when the sign flips, the pooled line tells you nothing about
    whether group membership is a <em>cause</em> or a <em>nuisance</em>&mdash;that requires the
    causal arrow in Stage&nbsp;03.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Within-group vs. pooled OLS slope reversal (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="sp-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="sp-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="sp-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 40; g &lt;- rep(1:3, each = n)
x0 &lt;- rnorm(3 * n, 0, 0.8); e0 &lt;- rnorm(3 * n, 0, 0.55)
x &lt;- x0 + c(-2, 0, 2)[g]
y &lt;- 0.85 * x0 + c(2.6, 0, -2.6)[g] + e0
b_within &lt;- coef(lm(y ~ x + factor(g)))[2]
b_pool &lt;- coef(lm(y ~ x))[2]
xm &lt;- tapply(x, g, mean); ym &lt;- tapply(y, g, mean)
cat(sprintf("within=%.3f  between=%.3f  pool=%.3f\n", b_within, coef(lm(ym ~ xm))[2], b_pool))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="sp-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng, n = np.random.default_rng(42), 40
g = np.repeat([0, 1, 2], n)
x0, e0 = rng.normal(0, 0.8, 3 * n), rng.normal(0, 0.55, 3 * n)
x = x0 + np.array([-2.0, 0.0, 2.0])[g]
y = 0.85 * x0 + np.array([2.6, 0.0, -2.6])[g] + e0
b_pool = np.cov(x, y, ddof=0)[0, 1] / np.var(x)
bw = np.mean([np.cov(x[g == k], y[g == k], ddof=0)[0, 1] / np.var(x[g == k]) for k in range(3)])
print(f"within={bw:.3f}  pool={b_pool:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Why Geometry Alone Cannot Decide: Identical Numbers, Opposite Answers</h2>
  <p>
    Here is the single most important lesson in modern statistics&mdash;and the exact reason
    probability theory needed causal graphs. Suppose a colleague hands you the spotless
    $2 \times 2 \times 2$ table below ($N = 400$ patients, $200$ in Treatment&nbsp;A and $200$
    in Treatment&nbsp;B). Inside $Z = 0$, A beats B ($95.0\%$ vs. $90.0\%$). Inside $Z = 1$,
    A beats B ($70.0\%$ vs. $60.0\%$). Pooled, B beats A ($84.0\%$ vs. $75.0\%$).
  </p>
  <p>
    Should you prescribe <strong>Treatment&nbsp;A</strong> or <strong>Treatment&nbsp;B</strong>?
    <em>Nobody on Earth can answer from the table alone!</em> Toggle between the two causal
    stories below&mdash;notice that <strong>not a single cell count changes</strong>&mdash;and
    switch the analysis toggle between <strong>Stratified (condition on $Z$)</strong> and
    <strong>Pooled (ignore $Z$)</strong> to see which number answers the interventional question
    $\mathbb{P}(Y = 1 \mid \mathrm{do}(X))$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Identical $2 \times 2 \times 2$ Table &mdash; Confounder vs. Mediator</span>
      <div class="viz-presets" role="group" aria-label="Causal story and conditioning toggles">
        <button type="button" class="pill sp3-story" data-story="confounder" aria-pressed="true">Story 1: Confounder (Z &rarr; X)</button>
        <button type="button" class="pill sp3-story" data-story="mediator" aria-pressed="false">Story 2: Mediator (X &rarr; Z)</button>
        <button type="button" class="pill sp3-adj" data-adj="stratified" aria-pressed="true">Adjust for Z (Stratified)</button>
        <button type="button" class="pill sp3-adj" data-adj="pooled" aria-pressed="false">Ignore Z (Pooled)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-sp-causal" class="viz-canvas" style="height: 365px;"
        aria-label="Two-panel causal paradox diagram showing the 3-node directed acyclic graph for Confounder versus Mediator with blocked or open paths on the left, paired with the identical 2x2x2 numerical table and resulting causal decision verdict bar chart comparing Treatment A and Treatment B on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-sp3-a"></span>Treatment A</span>
        <span class="legend-item"><span class="swatch" id="sw-sp3-b"></span>Treatment B</span>
        <span class="legend-item"><span class="swatch" id="sw-sp3-ok"></span>Valid causal answer</span>
        <span class="legend-item"><span class="swatch" id="sw-sp3-bad"></span>Biased / wrong choice</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="sp3-readout"></div>
    </div>
    <div class="eq-bridge" id="sp3-eq"></div>
  </div>

  $$\begin{aligned}
  \text{Confounder } (X \leftarrow Z \to Y): &\quad \hl{do-effect}{teal}{\mathbb{P}(Y = 1 \mid \mathrm{do}(X))} \\
  &= \hl{backdoor-adj}{gold}{\sum_z \mathbb{P}(Y = 1 \mid X, Z = z)\,\mathbb{P}(Z = z)} \\[6pt]
  \text{Mediator } (X \to Z \to Y): &\quad \hl{do-effect}{teal}{\mathbb{P}(Y = 1 \mid \mathrm{do}(X))} = \mathbb{P}(Y = 1 \mid X)
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">Zero Lies: Never Stratify Blindly!</span>
    Two identical contingency tables yield <em>exact opposite</em> medical decisions solely
    because of when $Z$ occurs in time. When $Z$ is <strong>baseline disease severity</strong>
    (<em>before</em> treatment, Story&nbsp;1: a <strong>fork / confounder</strong>
    $X \leftarrow Z \to Y$), doctors gave Treatment&nbsp;A to sicker patients ($160/200 = 80\%$ severe vs.
    $40/200 = 20\%$ for B). You <em>must</em> stratify on $Z$ to close the backdoor path:
    $\mathbb{P}(Y = 1 \mid \mathrm{do}(A)) = 82.5\%$ beats
    $\mathbb{P}(Y = 1 \mid \mathrm{do}(B)) = 75.0\%$, so <strong>choose A</strong>.
    When $Z$ is a <strong>toxic side-effect / blood-pressure drop</strong> (<em>caused by</em>
    treatment, Story&nbsp;2: a <strong>chain / mediator</strong> $X \to Z \to Y$), conditioning on
    $Z$ uses Bayes scissors to erase the very harm Treatment&nbsp;A creates! Keep the pooled rate:
    $\mathbb{P}(Y = 1 \mid \mathrm{do}(B)) = 84.0\%$ beats
    $\mathbb{P}(Y = 1 \mid \mathrm{do}(A)) = 75.0\%$, so <strong>choose B</strong>.
    <strong>Zero Lies caveat:</strong> neither pooled nor stratified is universally safe; in
    <a href="#/topic/causal-dags-confounding">Causal DAGs, Backdoors &amp; do-Calculus</a>
    you will see the third triad&mdash;a <strong>collider</strong> ($X \to Z \leftarrow Y$)&mdash;and in
    <a href="#/topic/missing-data-and-selection-bias">Missing Data &amp; Collider Selection
    Bias</a> you will watch conditioning on a collider <em>invent</em> fake paradoxes out of
    thin air.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact opposite causal estimates from one $2 \times 2 \times 2$ table (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="sp-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="sp-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="sp-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>A_ok &lt;- c(38, 112); A_n &lt;- c(40, 160)
B_ok &lt;- c(144, 24); B_n &lt;- c(160, 40)
pz &lt;- (A_n + B_n) / sum(A_n + B_n)
pooled &lt;- c(A = sum(A_ok) / sum(A_n), B = sum(B_ok) / sum(B_n))
adjusted &lt;- c(A = sum((A_ok / A_n) * pz), B = sum((B_ok / B_n) * pz))
cat(sprintf("Pooled: A=%.3f B=%.3f | Adjusted: A=%.3f B=%.3f\n", pooled[1], pooled[2], adjusted[1], adjusted[2]))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="sp-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
A_ok, A_n = np.array([38, 112]), np.array([40, 160])
B_ok, B_n = np.array([144, 24]), np.array([160, 40])
pz = (A_n + B_n) / (A_n + B_n).sum()
pA, pB = A_ok.sum() / A_n.sum(), B_ok.sum() / B_n.sum()
aA, aB = np.sum((A_ok / A_n) * pz), np.sum((B_ok / B_n) * pz)
print(f"Pooled: A={pA:.3f} B={pB:.3f} | Adjusted: A={aA:.3f} B={aB:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="sp-q1" data-answer="b">
    <p class="quiz-q">
      1. In the Baker&ndash;Kramer vector-addition diagram for Kidney Stones, Treatment A has a
      steeper slope than Treatment B inside <em>both</em> Small stones ($93.1\%$ vs. $86.7\%$) and
      Large stones ($73.0\%$ vs. $68.8\%$). Under what condition is a pooled reversal strictly
      <strong>impossible</strong>?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Whenever the total sample size $N_A + N_B$ exceeds 500 patients.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Whenever both treatments share the same slab weights across subgroups ($\mathbb{P}(Z = z \mid X = A) = \mathbb{P}(Z = z \mid X = B)$, i.e., $w_A = w_B$).
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Whenever Subgroup 1 has a higher success rate than Subgroup 2.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="sp-q2" data-answer="a">
    <p class="quiz-q">
      2. In Stage&nbsp;02, three equal-sized clusters each have positive within-group OLS slope
      $\beta_W = +0.850$, while the cluster centers step downward with between-group slope
      $\beta_B = -1.300$. Why does the pooled OLS line tilt strongly negative
      ($\beta_{\mathrm{pool}} = -0.863$)?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because $\beta_{\mathrm{pool}}$ is the $S_{XX}$-weighted average of $\beta_W$ and $\beta_B$, and the between-group variance share ($79.7\%$) outweighs the within-group share ($20.3\%$).
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because least squares subtracts the cluster means automatically before fitting a pooled line.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because adding more clusters always reverses the sign of the correlation coefficient.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="sp-q3" data-answer="c">
    <p class="quiz-q">
      3. In Stage&nbsp;03, suppose $Z$ is an acute blood-pressure drop <em>caused by</em> the drug
      that subsequently lowers recovery ($X \to Z \to Y$), using the exact table where A beats B
      within both strata ($95\%$ vs. $90\%$ and $70\%$ vs. $60\%$) while B beats A pooled ($84\%$
      vs. $75\%$). Which decision maximizes total patient recovery
      $\mathbb{P}(Y = 1 \mid \mathrm{do}(X))$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Choose Treatment A because conditioning on $Z$ is always more accurate than pooling.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It is strictly impossible to decide even after knowing $Z$ is a mediator.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Choose Treatment B using the pooled rate ($84.0\%$ vs. $75.0\%$), because stratifying on a mediator blocks the causal side-effect pathway $X \to Z \to Y$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
