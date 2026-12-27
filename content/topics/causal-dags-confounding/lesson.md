<section class="prose">
  <h2><span class="sec-num">01</span>Traffic Valves: Forks, Chains &amp; Colliders</h2>
  <p>
    Correlation lives on a flat scatter plot; causation lives on a directed graph. In
    <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>
    and <a href="#/topic/joint-marginal-landscapes">Joint, Marginal &amp; Conditional 2D Landscapes</a>,
    conditioning always sliced away outcomes to reveal the distribution inside a stripe.
    A <strong>causal directed acyclic graph (DAG)</strong> turns those slices into a traffic
    network: information flows between treatment $X$ and outcome $Y$ through just
    <em>three</em> possible 3-node junctions&mdash;and conditioning on the middle node $Z$
    behaves like a valve whose open/shut direction reverses on the third!
  </p>
  <p>
    Click between <strong>Fork</strong> ($X \leftarrow Z \rightarrow Y$),
    <strong>Chain</strong> ($X \rightarrow Z \rightarrow Y$), and
    <strong>Collider</strong> ($X \rightarrow Z \leftarrow Y$). Then toggle
    <strong>Condition on Z</strong> (or click node <strong>Z</strong> directly on the graph)
    to slice the right-hand scatter cloud along $|Z - z_0| < 0.30$ and watch the valve
    flip live:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">3-Node Triad Traffic-Valve Simulator</span>
      <div class="viz-presets" role="group" aria-label="Causal triad structure and conditioning toggle">
        <button type="button" class="pill dag1-triad" data-triad="fork" aria-pressed="true">Fork (X &larr; Z &rarr; Y)</button>
        <button type="button" class="pill dag1-triad" data-triad="chain" aria-pressed="false">Chain (X &rarr; Z &rarr; Y)</button>
        <button type="button" class="pill dag1-triad" data-triad="collider" aria-pressed="false">Collider (X &rarr; Z &larr; Y)</button>
        <button type="button" class="pill" id="btn-dag1-cond" aria-pressed="false">Condition on Z: OFF</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-dag-triad" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel causal triad simulator showing animated probability-flow particles moving through a Fork, Chain, or Collider DAG with a traffic-valve indicator on node Z on the left, paired with a live X versus Y scatter cloud and conditional slice regression line on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-dag1-flow"></span>Open flow / active correlation</span>
        <span class="legend-item"><span class="swatch" id="sw-dag1-block"></span>Blocked valve / zero flow</span>
        <span class="legend-item" data-hl="coll-rho"><span class="swatch" id="sw-dag1-cond"></span>Conditioned slice $|Z - z_0| < 0.30$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="dag1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Slice value $z_0$ (when conditioning on $Z$)</span>
          <span class="control-val" id="val-dag1-z0">z₀ = 1.00</span>
        </div>
        <input id="sl-dag1-z0" type="range" min="-2.0" max="2.0" step="0.1" value="1.0" />
      </div>
      <div class="control-item" data-hl="collider-signal">
        <div class="control-label">
          <span>Arrow coupling strength $a$</span>
          <span class="control-val" id="val-dag1-a">0.80</span>
        </div>
        <input id="sl-dag1-a" type="range" min="0.2" max="1.0" step="0.05" value="0.80" />
      </div>
    </div>
    <div class="eq-bridge" id="dag1-eq"></div>
  </div>

  $$\text{Collider: } X, Y \stackrel{\text{i.i.d.}}{\sim} \mathcal{N}(0, 1), \quad Z = \hl{collider-signal}{amber}{aX + aY} + \varepsilon_Z \;\implies\; \hl{coll-rho}{crimson}{\rho(X, Y \mid Z)} = -\frac{a^2}{a^2 + \hl{noise-damp}{purple}{\sigma_{\varepsilon}^2}}$$

  <div class="aha-box">
    <span class="aha-label">One Valve Rule Explains Every Correlation Mystery</span>
    Switch through all three triads and notice the symmetry: on a <strong>Fork</strong>
    (common cause, the engine behind <a href="#/topic/simpsons-paradox">Simpson&rsquo;s Paradox</a>),
    conditioning on $Z$ <em>closes</em> the non-causal valve so $r(X, Y)$ plunges from $+0.728$
    to $+0.057$. On a <strong>Chain</strong> (mediator), conditioning on $Z$ <em>closes</em>
    the causal pipe, collapsing $r(X, Y)$ from $+0.733$ to $+0.060$. On a
    <strong>Collider</strong> (common effect, foreshadowing
    <a href="#/topic/missing-data-and-selection-bias">Missing Data &amp; Collider Selection Bias</a>),
    the valve starts <em>shut</em> ($r = -0.002$), yet conditioning on $Z$ blasts it wide
    open&mdash;&ldquo;explaining away&rdquo; invents a phantom correlation of $r = -0.812$
    out of pure independence! If two independent ingredients ($X$ talent, $Y$ luck) combine
    to pass a gate ($Z$ admission), learning that an admitted person lacks talent immediately
    tells you they got lucky. <strong>Zero Lies caveat:</strong> $d$-separation guarantees
    <em>structural</em> independence, not that every open path produces a nonzero sample
    correlation&mdash;two opposing open paths can cancel by coincidence (a violation of
    <em>faithfulness</em>), and undirected graph views like
    <a href="#/topic/factor-graphs-belief-propagation">Factor Graphs &amp; Belief Propagation</a>
    absorb colliders into coupled &ldquo;moralized&rdquo; factor cliques rather than hiding them.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Conditioning closes forks &amp; chains, opens colliders (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="dag-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="dag-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="dag-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 10000
z_f &lt;- rnorm(n); x_f &lt;- 0.85*z_f + rnorm(n,0,0.52); y_f &lt;- 0.85*z_f + rnorm(n,0,0.52)
x_ch &lt;- rnorm(n); z_ch &lt;- 0.85*x_ch + rnorm(n,0,0.52); y_ch &lt;- 0.85*z_ch + rnorm(n,0,0.52)
x_co &lt;- rnorm(n); y_co &lt;- rnorm(n); z_co &lt;- 0.80*x_co + 0.80*y_co + rnorm(n,0,0.35)
sf &lt;- abs(z_f) &lt; 0.25; sch &lt;- abs(z_ch) &lt; 0.25; sco &lt;- abs(z_co - 1.0) &lt; 0.25
c(fork_all = round(cor(x_f,y_f),3), fork_cond = round(cor(x_f[sf],y_f[sf]),3),
  chain_all = round(cor(x_ch,y_ch),3), chain_cond = round(cor(x_ch[sch],y_ch[sch]),3),
  coll_all = round(cor(x_co,y_co),3), coll_cond = round(cor(x_co[sco],y_co[sco]),3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="dag-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng, n = np.random.default_rng(42), 10000
zf = rng.standard_normal(n); xf = 0.85*zf + rng.normal(0,0.52,n); yf = 0.85*zf + rng.normal(0,0.52,n)
xch = rng.standard_normal(n); zch = 0.85*xch + rng.normal(0,0.52,n); ych = 0.85*zch + rng.normal(0,0.52,n)
xco, yco = rng.standard_normal(n), rng.standard_normal(n); zco = 0.80*xco + 0.80*yco + rng.normal(0,0.35,n)
r = lambda a, b: float(np.corrcoef(a, b)[0, 1])
sf, sch, sco = np.abs(zf) &lt; 0.25, np.abs(zch) &lt; 0.25, np.abs(zco - 1.0) &lt; 0.25
print(f"fork {r(xf,yf):.3f}-&gt;{r(xf[sf],yf[sf]):.3f}  chain {r(xch,ych):.3f}-&gt;{r(xch[sch],ych[sch]):.3f}  coll {r(xco,yco):.3f}-&gt;{r(xco[sco],yco[sco]):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Backdoor Paths &amp; Graph Surgery: $\mathrm{do}(X)$</h2>
  <p>
    Seeing ($X = x$) and <em>doing</em> ($\mathrm{do}(X = x)$) are different operations.
    When you merely observe someone with high $X$, all upstream causes that nudged $X$ also
    tagged along&mdash;traveling backward through arrows into $X$ to contaminate $Y$.
    Judea Pearl&rsquo;s <strong>do-operator</strong> performs literal <em>graph surgery</em>:
    reach into the DAG with scissors and <strong>snip every incoming arrow into $X$</strong>,
    leaving every outgoing causal pipe intact.
  </p>
  <p>
    Explore four classic 4&ndash;5 node DAGs below&mdash;every preset shares the exact same
    true total causal effect $\tau = 0.60$. Click candidate nodes directly on the canvas (or
    use their toggle pills) to build an adjustment set $\mathbf{S}$, then hit
    <strong>Apply do(X)</strong> to watch the incoming arrows get physically snipped:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Backdoor Paths &amp; Graph Surgery $\mathrm{do}(X)$</span>
      <div class="viz-presets" role="group" aria-label="Causal graph presets and graph surgery controls">
        <button type="button" class="pill dag2-preset" data-preset="classic" aria-pressed="true">Classic Confounder</button>
        <button type="button" class="pill dag2-preset" data-preset="mbias" aria-pressed="false">M-Bias Trap</button>
        <button type="button" class="pill dag2-preset" data-preset="frontdoor" aria-pressed="false">Front-Door</button>
        <button type="button" class="pill dag2-preset" data-preset="rct" aria-pressed="false">Randomized Exp.</button>
        <button type="button" class="pill" id="btn-dag2-do" aria-pressed="false">Apply do(X)</button>
        <button type="button" class="pill" id="btn-dag2-reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-dag-surgery" class="viz-canvas" style="height: 365px;"
        aria-label="Interactive two-panel causal graph surgery canvas showing a 4 or 5 node DAG with clickable adjustment nodes, open backdoor paths, and scissor-cut incoming arrows when do(X) is applied on the left, paired with a bar chart comparing naive, adjusted, and true causal effect on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="do-intervention"><span class="swatch" id="sw-dag2-causal"></span>Causal path ($X \to \cdots \to Y$)</span>
        <span class="legend-item"><span class="swatch" id="sw-dag2-backdoor"></span>Open backdoor / opened collider</span>
        <span class="legend-item"><span class="swatch" id="sw-dag2-cut"></span>Blocked / snipped by $\mathrm{do}(X)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="dag2-readout"></div>
      <div class="viz-presets" id="dag2-node-pills" role="group" aria-label="Toggle adjustment nodes"></div>
    </div>
    <div class="eq-bridge" id="dag2-eq"></div>
  </div>

  $$\hl{do-intervention}{teal}{\mathbb{P}(Y \mid \mathrm{do}(X = x))} = \sum_{z} \mathbb{P}(Y \mid X = x, Z = z)\,\hl{confounder-weight}{amber}{\mathbb{P}(Z = z)}$$

  <div class="aha-box">
    <span class="aha-label">Never &ldquo;Control for Everything&rdquo;</span>
    Every preset destroys one lazy regression habit. In <strong>Classic Confounder</strong>,
    naive regression reports $1.323$ (more than double the true $0.600$!); adjusting for
    $Z$ alone nails $0.606$, whereas blindly adding the mediator $M$ blocks the indirect
    pipe $X \to M \to Y$ and chops the estimate down to $0.258$ (<em>overcontrol bias</em>).
    In the <strong>M-Bias Trap</strong>, the pre-treatment node $C$ looks harmless, yet it is
    a collider on $X \leftarrow U_1 \rightarrow C \leftarrow U_2 \rightarrow Y$: leaving $C$
    alone hits the exact $0.592 \approx 0.600$, while conditioning on $C$ blasts open the
    M-path and drags the estimate down to $0.183$! And in <strong>Front-Door</strong>,
    unobserved $U$ makes backdoor adjustment impossible&mdash;yet chaining
    $X \to M$ with $M \to Y \mid X$ recovers $0.589 \approx 0.600$ cleanly.
    <strong>Zero Lies caveat:</strong> the backdoor formula above requires two hidden
    assumptions beyond the graph&mdash;<em>no unmeasured confounders</em> along open backdoors,
    and <em>positivity</em> ($\mathbb{P}(X = x \mid Z = z) > 0$ so every stratum actually
    contains both treated and untreated units to slice).
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Classic confounder: naive vs. adjust $Z$ vs. overcontrol $M$ (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="dag-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="dag-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="dag-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 10000
Z &lt;- rnorm(n); X &lt;- 0.8*Z + rnorm(n, 0, 0.6)
M &lt;- 0.7*X + rnorm(n, 0, 0.5)
Y &lt;- 0.25*X + 0.5*M + 0.9*Z + rnorm(n, 0, 0.5)
c(true_tau = 0.25 + 0.7*0.5,
  naive = round(unname(coef(lm(Y ~ X))[2]), 3),
  adj_Z = round(unname(coef(lm(Y ~ X + Z))[2]), 3),
  adj_ZM = round(unname(coef(lm(Y ~ X + Z + M))[2]), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="dag-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng, n = np.random.default_rng(42), 10000
Z = rng.standard_normal(n); X = 0.8*Z + rng.normal(0, 0.6, n)
M = 0.7*X + rng.normal(0, 0.5, n)
Y = 0.25*X + 0.5*M + 0.9*Z + rng.normal(0, 0.5, n)
fit = lambda *cols: float(np.linalg.lstsq(np.column_stack([np.ones(n), *cols]), Y, rcond=None)[0][1])
print(f"true={0.25+0.7*0.5:.3f} naive={fit(X):.3f} adj_Z={fit(X,Z):.3f} adj_ZM={fit(X,Z,M):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Randomization vs. Observational Adjustment (Zero Lies)</h2>
  <p>
    Backdoor adjustment feels like magic until you meet the one arrow it can never block:
    an <strong>unobserved confounder $U$</strong> that you never measured (genetic resilience,
    hidden motivation, unlogged severity). You can adjust for every observed covariate $Z$ in
    your database and still miss the true causal effect $\tau = 0.50$ by a mile.
  </p>
  <p>
    A <strong>randomized controlled trial (RCT)</strong> solves the problem physically instead
    of statistically. Flipping a fair coin to assign $X$ makes the graph surgery
    $\mathrm{do}(X)$ happen in the real world&mdash;severing <em>every</em> incoming arrow
    into $X$, observed <em>and</em> unobserved alike! Drag <strong>Unobserved confounding
    $\gamma_U$</strong> below and watch observational adjustment stall miles from $\tau = 0.50$
    while the RCT estimate stays anchored straight on target:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Observational Adjustment vs. Randomized Coin Flip</span>
      <div class="viz-presets" role="group" aria-label="Study design comparison controls">
        <button type="button" class="pill dag3-mode" data-mode="compare" aria-pressed="true">Compare Both</button>
        <button type="button" class="pill dag3-mode" data-mode="obs" aria-pressed="false">Observational</button>
        <button type="button" class="pill dag3-mode" data-mode="rct" aria-pressed="false">RCT Coin Flip</button>
        <button type="button" class="pill" id="btn-dag3-reseed">Re-flip RCT</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-dag-rct" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel comparison between an observational study with an unobserved confounder U and a randomized controlled trial whose coin flip severs both Z and U arrows into X on the left, paired with a forest plot showing 95 percent confidence intervals relative to the true causal effect tau equal to 0.50 on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-dag3-naive"></span>Obs. Naive</span>
        <span class="legend-item"><span class="swatch" id="sw-dag3-adj"></span>Obs. Adjusted for $Z$</span>
        <span class="legend-item" data-hl="rct-diff"><span class="swatch" id="sw-dag3-rct"></span>RCT (Coin-flip $\mathrm{do}(X)$)</span>
        <span class="legend-item" data-hl="ate-causal"><span class="swatch" id="sw-dag3-true"></span>True causal $\tau = 0.50$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="dag3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Unobserved confounding strength $\gamma_U$</span>
          <span class="control-val" id="val-dag3-u">0.75</span>
        </div>
        <input id="sl-dag3-u" type="range" min="0.00" max="1.20" step="0.05" value="0.75" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Sample size $n$ (shrinks SE, never hidden bias!)</span>
          <span class="control-val" id="val-dag3-n">n = 400</span>
        </div>
        <input id="sl-dag3-n" type="range" min="100" max="1200" step="50" value="400" />
      </div>
    </div>
    <div class="eq-bridge" id="dag3-eq"></div>
  </div>

  $$\hl{ate-causal}{blue}{\mathbb{E}[Y \mid \mathrm{do}(X = 1)] - \mathbb{E}[Y \mid \mathrm{do}(X = 0)]} \;\stackrel{\text{RCT}}{=}\; \hl{rct-diff}{teal}{\mathbb{E}[Y \mid X = 1] - \mathbb{E}[Y \mid X = 0]}$$

  <div class="aha-box">
    <span class="aha-label">Big Data Cannot Cure Hidden Bias</span>
    Crank the sample size slider from $n = 100$ all the way to $n = 1{,}200$ at
    $\gamma_U = 0.75$. The <strong>RCT</strong> confidence bar tightens happily around the
    true $\tau = 0.50$. Meanwhile, the <strong>Observational (Adjusted for $Z$)</strong> bar
    tightens around the <em>wrong</em> number (1.28 instead of 0.50)&mdash;giving you a
    razor-sharp, ultra-confident lie! That is why randomization powers
    <a href="#/topic/ab-testing-and-power">A/B Testing, Power &amp; Minimum Detectable Effects</a>:
    it turns $\mathrm{do}(X)$ from an assumption into engineering. <strong>Zero Lies caveat:</strong>
    even a gold-standard RCT is vulnerable <em>after</em> randomization. If patients who feel
    both healthier and treated selectively drop out of follow-up, analyzing only survivors
    conditions on a post-treatment collider&mdash;re-introducing bias from the exact trap
    explored in
    <a href="#/topic/missing-data-and-selection-bias">Missing Data &amp; Collider Selection Bias</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Unobserved confounder $U$ defeats adjustment; RCT wins (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="dag-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="dag-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="dag-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 10000
Z &lt;- rnorm(n); U &lt;- rnorm(n)
Xo &lt;- 0.6*Z + 0.75*U + rnorm(n, 0, 0.5); Yo &lt;- 0.5*Xo + 0.6*Z + 0.85*U + rnorm(n, 0, 0.5)
Xr &lt;- rbinom(n, 1, 0.5); Yr &lt;- 0.5*Xr + 0.6*Z + 0.85*U + rnorm(n, 0, 0.5)
c(true_tau = 0.50,
  obs_naive = round(unname(coef(lm(Yo ~ Xo))[2]), 3),
  obs_adjZ = round(unname(coef(lm(Yo ~ Xo + Z))[2]), 3),
  rct_diff = round(unname(coef(lm(Yr ~ Xr))[2]), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="dag-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng, n = np.random.default_rng(42), 10000
Z, U = rng.standard_normal(n), rng.standard_normal(n)
Xo = 0.6*Z + 0.75*U + rng.normal(0, 0.5, n); Yo = 0.5*Xo + 0.6*Z + 0.85*U + rng.normal(0, 0.5, n)
Xr = rng.binomial(1, 0.5, n); Yr = 0.5*Xr + 0.6*Z + 0.85*U + rng.normal(0, 0.5, n)
ols = lambda y, *cols: float(np.linalg.lstsq(np.column_stack([np.ones(n), *cols]), y, rcond=None)[0][1])
print(f"true=0.500 obs_naive={ols(Yo,Xo):.3f} obs_adjZ={ols(Yo,Xo,Z):.3f} rct_diff={ols(Yr,Xr):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="dag-q1" data-answer="b">
    <p class="quiz-q">
      1. Suppose two independent variables $X$ and $Y$ both feed into a common effect $Z$
      ($X \to Z \leftarrow Y$). What happens to the association between $X$ and $Y$ when you
      filter your dataset to keep only observations where $Z \approx 1$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        They remain independent because no arrow points from $X$ to $Y$ or from $Y$ to $X$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        A spurious association appears because conditioning on the collider $Z$ blasts open the previously blocked path between $X$ and $Y$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It eliminates confounding bias, just like adjusting for a fork confounder.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="dag-q2" data-answer="c">
    <p class="quiz-q">
      2. In the <strong>M-Bias Trap</strong>
      ($X \leftarrow U_1 \rightarrow C \leftarrow U_2 \rightarrow Y$, with causal arrow
      $X \rightarrow Y$), you want to estimate the total causal effect of $X$ on $Y$ without
      measuring $U_1$ or $U_2$. Which adjustment set is unbiased?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Adjust for $C$, because $C$ occurs before treatment $X$ in time.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        No adjustment set works; you must always randomize whenever $U_1$ and $U_2$ are unobserved.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Adjust for nothing ($\mathbf{S} = \emptyset$): the M-shaped backdoor path is already blocked at collider $C$, so conditioning on $C$ would create bias.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="dag-q3" data-answer="a">
    <p class="quiz-q">
      3. In an observational study with an unmeasured confounder $U$ affecting both $X$ and
      $Y$, why does collecting $n = 1{,}000{,}000$ rows fail to fix the bias of
      $\mathbb{E}[Y \mid X, Z]$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Larger $n$ shrinks sampling variance ($\mathrm{SE} \propto 1/\sqrt{n}$) around the wrong target, while the open backdoor $X \leftarrow U \rightarrow Y$ creates persistent bias independent of sample size.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because linear regression cannot fit datasets with more than one confounder.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It actually fixes the bias via the Law of Large Numbers once $n$ exceeds 10,000.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
