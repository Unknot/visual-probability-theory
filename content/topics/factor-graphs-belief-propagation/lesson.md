<section class="prose">
  <h2><span class="sec-num">01</span>Passing Belief Envelopes on a 5-Node Factor Graph</h2>
  <p>
    In <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>,
    a single observation cut away impossible slices of a 1&times;1 square. Once five binary
    variables $X_1, \dots, X_5 \in \{0, 1\}$ interact, building one giant joint table requires
    $2^5 = 32$ entries&mdash;and for twenty variables, over a million. Fortunately, most real
    systems only couple <em>neighbors</em>: a chain of hidden states (as in
    <a href="#/topic/markov-chains-and-mixing">Markov Chains, Stationary Worlds &amp; Mixing</a>),
    a branching family tree, or the parity checks behind error-correcting codes in
    <a href="#/topic/noisy-channels-mutual-info">Noisy Channels, Mutual Information &amp; Error-Correcting Codes</a>.
  </p>
  <p>
    A <strong>factor graph</strong> draws variables as circles and local compatibility rules as
    squares. Instead of emailing the entire joint table around, each node mails a tiny two-number
    <strong>belief envelope</strong>: variable-to-factor messages $\mu_{x \to f}$ collect
    everything the variable heard from its <em>other</em> neighbors, and factor-to-variable
    messages $\mu_{f \to x}$ filter that envelope through the compatibility tile
    $f(x_i, x_j) = \exp(J\,s_i s_j)$ (with $s_i = 2x_i - 1 \in \{-1, +1\}$).
    Click any variable circle directly on the graph to cycle evidence
    (<strong>Unobserved &rarr; 0 &rarr; 1</strong>), tune coupling $J$, and press
    <strong>Step Forward</strong> or <strong>Run Exact</strong> to watch the envelopes meet:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Sum&ndash;Product Message Passing &mdash; 5-Node Variable/Factor Tree</span>
      <div class="viz-presets" role="group" aria-label="Factor graph topology and message stepping controls">
        <button type="button" class="pill fg1-preset" data-preset="hmm" aria-pressed="true">HMM Chain</button>
        <button type="button" class="pill fg1-preset" data-preset="tree" aria-pressed="false">Branching Tree</button>
        <button type="button" class="pill fg1-act" data-act="back">Step Backward</button>
        <button type="button" class="pill fg1-act" data-act="fwd">Step Forward</button>
        <button type="button" class="pill fg1-act" data-act="exact">Run Exact</button>
        <button type="button" class="pill fg1-act" data-act="reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-fg-tree" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel interactive 5-node bipartite factor graph showing variable circles X1 through X5, square coupling factors, unary evidence factors, and animated sum-product belief envelope packets on the left, paired with belief marginal bars versus exact brute-force marginal markers on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-fg1-bp"></span>BP belief $\hat{p}(X_i = 1)$</span>
        <span class="legend-item"><span class="swatch" id="sw-fg1-ex"></span>Exact brute-force tick</span>
        <span class="legend-item" data-hl="cavity-exclude"><span class="swatch" id="sw-fg1-msg"></span>Active envelope ($\mu_{x \to f} \to \mu_{f \to x}$)</span>
        <span class="legend-item"><span class="swatch" id="sw-fg1-obs"></span>Observed evidence ($0$ or $1$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="fg1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="compat-tile">
        <div class="control-label">
          <span>Pairwise coupling $J$ (positive = agree, negative = oppose)</span>
          <span class="control-val" id="val-fg1-j">0.85</span>
        </div>
        <input id="sl-fg1-j" type="range" min="-1.50" max="1.80" step="0.05" value="0.85" />
      </div>
    </div>
    <div class="eq-bridge" id="fg1-eq"></div>
  </div>

  $$\mu_{x \to f}(x) = \hl{cavity-exclude}{blue}{\prod_{h \in \mathcal{N}(x) \setminus \{f\}} \mu_{h \to x}(x)}, \qquad \mu_{f \to x}(x) = \sum_{\mathbf{x}_{\sim x}} \hl{compat-tile}{amber}{f(x, \mathbf{x}_{\sim x})} \prod_{y \in \mathcal{N}(f) \setminus \{x\}} \mu_{y \to f}(y)$$

  <div class="aha-box">
    <span class="aha-label">Exact Marginals from Purely Local Envelopes</span>
    On the default <strong>HMM Chain</strong> ($J = 0.85$, local biases
    $h = (+0.5, -0.2, +0.3, -0.4, +0.2)$), clamping opposite ends $X_1 = 1$ and $X_5 = 0$
    creates a tug-of-war. Sending all 8 directed edge envelopes yields marginals
    $(1.0000,\; 0.6896,\; 0.5229,\; 0.1692,\; 0.0000)$&mdash;matching the exact brute-force sum
    over all $2^5 = 32$ configurations to $2.8 \times 10^{-17}$ (IEEE 754 machine precision!).
    Switch to <strong>Branching Tree</strong>: the exact same rule routes envelopes from leaves
    into hub $X_2$ and back out to yield $(1.0000,\; 0.5102,\; 0.3575,\; 0.3999,\; 0.0000)$
    with max error $1.1 \times 10^{-16}$. Notice the golden rule: a node <em>never</em> mails
    back information it just received along that same edge (excluding $f$ in $\mathcal{N}(x)\setminus\{f\}$).
    <strong>Zero Lies caveat:</strong> exactness relies on the graph being a <em>tree</em>
    (acyclic)&mdash;no alternative path exists for an envelope to echo back to its sender. And
    unlike directed arrows in <a href="#/topic/causal-dags-confounding">Causal DAGs, Backdoors &amp; do-Calculus</a>
    (previewed there as a future chapter), factor graphs encode undirected statistical
    compatibility, so they answer <em>observational</em> queries $\mathbb{P}(X_i \mid \mathbf{e})$,
    not causal interventions $\mathrm{do}(X_i)$.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact sum&ndash;product BP vs. brute-force on the 5-node HMM chain (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="fg-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="fg-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="fg-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>h &lt;- c(0.5, -0.2, 0.3, -0.4, 0.2); J &lt;- 0.85
Fmat &lt;- outer(c(-1, 1), c(-1, 1), function(a, b) exp(J * a * b))
U &lt;- lapply(1:5, function(i) if (i==1) c(0,1) else if (i==5) c(1,0) else { u &lt;- exp(h[i]*c(-1,1)); u/sum(u) })
fwd &lt;- bwd &lt;- vector("list", 5); fwd[[1]] &lt;- bwd[[5]] &lt;- c(1, 1)
for (i in 1:4) { m &lt;- as.vector(t(Fmat) %*% (U[[i]] * fwd[[i]])); fwd[[i+1]] &lt;- m / sum(m) }
for (i in 5:2) { m &lt;- as.vector(Fmat %*% (U[[i]] * bwd[[i]])); bwd[[i-1]] &lt;- m / sum(m) }
bp &lt;- sapply(1:5, function(i) { b &lt;- U[[i]] * fwd[[i]] * bwd[[i]]; b[2] / sum(b) })
g &lt;- expand.grid(0:1, 0:1, 0:1, 0:1, 0:1)
w &lt;- apply(g, 1, function(x) prod(sapply(1:5, function(i) U[[i]][x[i]+1])) * prod(sapply(1:4, function(i) Fmat[x[i]+1, x[i+1]+1])))
ex &lt;- sapply(1:5, function(i) sum(w[g[[i]] == 1]) / sum(w))
cat(sprintf("BP=%s\nmax_err=%.1e\n", paste(round(bp, 4), collapse=","), max(abs(bp - ex))))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="fg-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import itertools, numpy as np
h, J, s = [0.5, -0.2, 0.3, -0.4, 0.2], 0.85, np.array([-1.0, 1.0])
F = np.exp(J * np.outer(s, s))
U = [np.array([0.,1.]) if i==0 else np.array([1.,0.]) if i==4 else np.exp(h[i]*s)/np.exp(h[i]*s).sum() for i in range(5)]
fwd, bwd = [np.ones(2) for _ in range(5)], [np.ones(2) for _ in range(5)]
for i in range(4): m = F.T @ (U[i] * fwd[i]); fwd[i+1] = m / m.sum()
for i in range(4, 0, -1): m = F @ (U[i] * bwd[i]); bwd[i-1] = m / m.sum()
bp = np.array([(U[i]*fwd[i]*bwd[i])[1] / (U[i]*fwd[i]*bwd[i]).sum() for i in range(5)])
xs = np.array(list(itertools.product([0, 1], repeat=5)))
w = np.prod([U[i][xs[:,i]] for i in range(5)], axis=0) * np.prod([F[xs[:,i], xs[:,i+1]] for i in range(4)], axis=0)
ex = np.array([w[xs[:,i] == 1].sum() / w.sum() for i in range(5)])
print(f"BP={np.round(bp, 4)} max_err={np.max(np.abs(bp - ex)):.1e}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>From $K^N$ Walls to $O(N K^2)$: Unifying Bayes, HMMs &amp; Kalman Filters</h2>
  <p>
    On a 5-variable binary chain, brute force only sums $2^5 = 32$ rows&mdash;barely noticeable
    on a modern laptop. Why did David MacKay call the sum&ndash;product algorithm one of the
    great unifiers of inference (<em>ITILA</em>, Ch.&nbsp;16 &amp; 26)? Because pushing sums
    inside products turns an <strong>exponential wall</strong> $K^N$ into a <strong>linear
    stroll</strong> $2(N - 1)K^2$!
  </p>
  <p>
    Drag the chain length $N$ from 3 to 20 and toggle the number of states $K \in \{2, 3, 4\}$
    per variable. On the log-scale chart, brute-force joint enumeration climbs like a rocket
    while forward&ndash;backward message passing stays nearly flat at the bottom&mdash;solving
    a 20-step DNA chain ($K = 4$) over a <strong>billion times faster</strong>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Complexity Explosion &mdash; Brute-Force $K^N$ vs. Sum&ndash;Product $O(N K^2)$</span>
      <div class="viz-presets" role="group" aria-label="Chain length and state count presets">
        <button type="button" class="pill fg2-preset" data-n="4" data-k="2" aria-pressed="false">Tiny (N=4, K=2)</button>
        <button type="button" class="pill fg2-preset" data-n="10" data-k="2" aria-pressed="true">HMM (N=10, K=2)</button>
        <button type="button" class="pill fg2-preset" data-n="12" data-k="4" aria-pressed="false">DNA (N=12, K=4)</button>
        <button type="button" class="pill fg2-preset" data-n="20" data-k="3" aria-pressed="false">Long (N=20, K=3)</button>
        <button type="button" class="pill fg2-kbtn" data-k="2" aria-pressed="true">K = 2</button>
        <button type="button" class="pill fg2-kbtn" data-k="3" aria-pressed="false">K = 3</button>
        <button type="button" class="pill fg2-kbtn" data-k="4" aria-pressed="false">K = 4</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-fg-complexity" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel complexity comparison showing log-scale curves of brute-force K^N joint table size versus 2(N-1)K^2 sum-product message operations across chain lengths N=3 to 20 on the left, paired with log-scale bar comparison and Bayes, HMM, and Kalman unification cards on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="joint-wall"><span class="swatch" id="sw-fg2-bf"></span>Brute-force joint table ($K^N$)</span>
        <span class="legend-item" data-hl="local-ops"><span class="swatch" id="sw-fg2-bp"></span>Sum&ndash;product ops ($2(N-1)K^2$)</span>
        <span class="legend-item" data-hl="speedup-gap"><span class="swatch" id="sw-fg2-gap"></span>Speedup gap (orders of magnitude)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="fg2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Chain length $N$ (number of variables)</span>
          <span class="control-val" id="val-fg2-n">N = 10</span>
        </div>
        <input id="sl-fg2-n" type="range" min="3" max="20" step="1" value="10" />
      </div>
    </div>
    <div class="eq-bridge" id="fg2-eq"></div>
  </div>

  $$\text{Brute force: } \hl{joint-wall}{crimson}{K^N} \quad\text{vs.}\quad \text{Sum–product: } \hl{local-ops}{teal}{2(N - 1)K^2} = O(N K^2)$$
  $$\text{Speedup} = \hl{speedup-gap}{amber}{\frac{K^N}{2(N - 1)K^2}}$$

  <div class="aha-box">
    <span class="aha-label">One Algorithm, Three Famous Disguises</span>
    Notice at tiny $N = 4, K = 2$, message passing does 24 ops while the entire joint table
    only has 16 rows (speedup $0.67\times$). By $N = 10, K = 2$, it wins $14.2\times$
    ($1{,}024$ vs. $72$). At $N = 12, K = 4$, it saves $4.77 \times 10^4\times$ ($1.68\times 10^7$
    vs. $352$). And at $N = 20, K = 4$, brute force hits $1.10 \times 10^{12}$ entries while
    sum&ndash;product needs only <strong>608</strong> ops&mdash;a speedup of
    <strong>$1.81 \times 10^9\times$</strong>! Best of all, three cornerstones of statistics
    are the exact same message-passing engine: (1) <strong>Bayes scissors</strong>
    (<a href="#/topic/area-and-scissors">Area &amp; Scissors</a>) is a 1-factor graph;
    (2) the <strong>HMM forward&ndash;backward</strong> algorithm (computing exact latent
    responsibilities for the E-step of
    <a href="#/topic/expectation-maximization">Expectation&ndash;Maximization</a>) is
    sum&ndash;product on a discrete chain; and (3) the <strong>Kalman smoother</strong> is
    sum&ndash;product on a continuous Gaussian chain, passing mean-and-precision envelopes instead
    of discrete vectors. <strong>Zero Lies caveat:</strong> exact cost scales exponentially in
    the graph&rsquo;s <em>treewidth</em> $w$ as $O(N K^{w+1})$. On a chain $w = 1$ (cheap!),
    but on a dense $L \times L$ image grid $w = L$, so exact inference becomes intractable even
    with message passing.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Brute-force $K^N$ vs. sum&ndash;product $2(N-1)K^2$ scaling table (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="fg-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="fg-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="fg-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>cases &lt;- list(c(4, 2), c(10, 2), c(12, 4), c(20, 3), c(20, 4))
for (ck in cases) {
  N &lt;- ck[1]; K &lt;- ck[2]
  bf &lt;- K^N; bp &lt;- 2 * (N - 1) * K^2
  cat(sprintf("N=%2d K=%d  joint=%8.2e  BP=%3d  speedup=%.2e\n", N, K, bf, bp, bf / bp))
}</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="fg-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
for N, K in [(4, 2), (10, 2), (12, 4), (20, 3), (20, 4)]:
    bf = float(np.power(float(K), N))
    bp = 2 * (N - 1) * K * K
    print(f"N={N:2d} K={K}  joint={bf:8.2e}  BP={bp:3d}  speedup={bf / bp:.2e}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Zero Lies: Loopy Belief Propagation on a 4-Cycle</h2>
  <p>
    What happens when we refuse to give up message passing on a graph <em>with cycles</em>?
    People run the exact same sum&ndash;product equations anyway and call it
    <strong>Loopy Belief Propagation (LBP)</strong>. Remarkably, LBP powers modern LDPC
    error-correcting decoders (the engine behind
    <a href="#/topic/noisy-channels-mutual-info">Noisy Channels &amp; Error-Correcting Codes</a>)
    and turbo codes&mdash;but without the tree guarantee, envelopes can echo around a loop and
    double-count their own evidence.
  </p>
  <p>
    Watch a 4-variable square $X_1 - X_2 - X_3 - X_4 - X_1$ with mild biases
    $h = (+0.35, -0.15, +0.20, -0.10)$. Compare <strong>Weak Coupling</strong> ($J = 0.25$),
    <strong>Strong Ferromagnetic</strong> ($J = 1.15$, all edges $+J$), and
    <strong>Frustrated Antiferromagnetic</strong> ($J = 1.50$, one flipped edge $-J$ so no
    assignment satisfies all four bonds). Toggle <strong>Loop Edge $f_{41}$</strong> OFF to cut
    the loop back into a tree and watch exactness return immediately&mdash;or lower the
    geometric damping $\alpha$ to calm oscillations:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Loopy Belief Propagation &mdash; Convergence, Overconfidence &amp; Frustration</span>
      <div class="viz-presets" role="group" aria-label="Loopy BP regimes and loop edge toggle">
        <button type="button" class="pill fg3-preset" data-preset="weak" aria-pressed="false">Weak Coupling</button>
        <button type="button" class="pill fg3-preset" data-preset="strong" aria-pressed="true">Strong Ferromagnetic</button>
        <button type="button" class="pill fg3-preset" data-preset="frustrated" aria-pressed="false">Frustrated Loop</button>
        <button type="button" class="pill fg3-loop" id="btn-fg3-loop" aria-pressed="true">Loop Edge f₄₁: ON</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-fg-loopy" class="viz-canvas" style="height: 360px;"
        aria-label="Two-panel loopy belief propagation visualization showing the 4-node square factor graph with toggleable loop edge f41 and marginal comparisons on the left, paired with X1 belief trajectory versus dashed exact marginal and max marginal error over 40 iterations on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="fresh-update"><span class="swatch" id="sw-fg3-bp"></span>Loopy BP $\hat{p}^{(t)}(X_1 = 1)$</span>
        <span class="legend-item"><span class="swatch" id="sw-fg3-ex" style="height:2px;border-top:2px dashed;background:none;"></span>Exact brute-force $p(X_1 = 1)$</span>
        <span class="legend-item"><span class="swatch" id="sw-fg3-err"></span>Max error $\max_i |\hat{p}_i - p_i|$</span>
        <span class="legend-item"><span class="swatch" id="sw-fg3-frust"></span>Frustrated negative bond ($-J$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="fg3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Coupling strength $J$</span>
          <span class="control-val" id="val-fg3-j">1.15</span>
        </div>
        <input id="sl-fg3-j" type="range" min="0.00" max="1.80" step="0.05" value="1.15" />
      </div>
      <div class="control-item" data-hl="msg-inertia">
        <div class="control-label">
          <span>Damping $\alpha$ (geometric blend)</span>
          <span class="control-val" id="val-fg3-alpha">1.00</span>
        </div>
        <input id="sl-fg3-alpha" type="range" min="0.10" max="1.00" step="0.05" value="1.00" />
      </div>
    </div>
    <div class="eq-bridge" id="fg3-eq"></div>
  </div>

  $$\mu^{(t+1)}_{f \to x}(x) \;\propto\; \hl{fresh-update}{amber}{\Bigl(\mu^{\mathrm{new}}_{f \to x}(x)\Bigr)^{\alpha}}\,\hl{msg-inertia}{purple}{\Bigl(\mu^{(t)}_{f \to x}(x)\Bigr)^{1 - \alpha}}, \qquad \alpha \in (0, 1]$$

  <div class="aha-box">
    <span class="aha-label">Echoes Make Loops Overconfident&mdash;and Damping Only Calms the Ringing</span>
    In <strong>Weak Coupling</strong> ($J = 0.25$), echoes fade faster than they return: loopy
    BP estimates $0.6508$ against the exact $0.6498$ (max error just $0.0009$). Push to
    <strong>Strong Ferromagnetic</strong> ($J = 1.15$): each node&rsquo;s positive bias echoes
    around the 4-cycle and returns masquerading as fresh evidence! Exact brute force gives
    $p(X_1 = 1) = 0.6452$, while loopy BP shoots wildly to <strong>$0.8092$</strong>
    (an overconfident $+0.1640$ error). Now click <strong>Loop Edge $f_{41}$: OFF</strong>:
    breaking that single edge drops the max error straight to <strong>$0.0000$</strong>
    ($p(X_1 = 1) = 0.6486$). <strong>Zero Lies caveat:</strong> switch to
    <strong>Frustrated Loop</strong> ($J = 1.50$, one $-J$ edge, skewed start): undamped updates
    ($\alpha = 1.00$) swing by $0.8168$ early and still oscillate by $0.0823$ late. Lowering
    damping to $\alpha = 0.35$ slashes the early swing to $0.3498$, yet the fixed point sits at
    $0.5246$ instead of exact $0.6570$ (error $0.1324$). Damping helps LBP converge&mdash;it
    does <em>not</em> repair the Bethe free-energy approximation bias introduced by a cycle!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Loopy BP vs. exact on the 4-cycle (weak, strong &amp; frustrated) (9 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="fg-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="fg-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="fg-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>h &lt;- c(0.35, -0.15, 0.20, -0.10); ed &lt;- list(c(1,2), c(2,3), c(3,4), c(4,1))
U &lt;- lapply(h, function(hi) { u &lt;- exp(hi * c(-1, 1)); u / sum(u) }); g &lt;- expand.grid(0:1, 0:1, 0:1, 0:1)
lbp &lt;- function(J, sg, al, skew=FALSE) {
  w &lt;- apply(g, 1, function(x) prod(sapply(1:4, function(i) U[[i]][x[i]+1])) * prod(sapply(1:4, function(k) exp(sg[k]*J*c(-1,1)[x[ed[[k]][1]]+1]*c(-1,1)[x[ed[[k]][2]]+1]))))
  ex &lt;- sapply(1:4, function(i) sum(w[g[[i]]==1])/sum(w))
  m &lt;- lapply(1:4, function(k) if (skew) list(c(0.15,0.85), c(0.85,0.15)) else list(c(0.5,0.5), c(0.5,0.5)))
  for (t in 1:40) { nm &lt;- vector("list", 4); for (k in 1:4) { e &lt;- ed[[k]]; Fm &lt;- outer(c(-1,1),c(-1,1),function(a,b) exp(sg[k]*J*a*b))
    v1 &lt;- U[[e[1]]]; v2 &lt;- U[[e[2]]]; for (j in 1:4) if (j!=k) { if (ed[[j]][1]==e[1]) v1&lt;-v1*m[[j]][[1]]; if (ed[[j]][2]==e[1]) v1&lt;-v1*m[[j]][[2]]; if (ed[[j]][1]==e[2]) v2&lt;-v2*m[[j]][[1]]; if (ed[[j]][2]==e[2]) v2&lt;-v2*m[[j]][[2]] }
    n1 &lt;- (as.vector(Fm%*%(v2/sum(v2))))^al * m[[k]][[1]]^(1-al); n2 &lt;- (as.vector(t(Fm)%*%(v1/sum(v1))))^al * m[[k]][[2]]^(1-al); nm[[k]] &lt;- list(n1/sum(n1), n2/sum(n2)) }; m &lt;- nm }
  bp &lt;- sapply(1:4, function(i) { b &lt;- U[[i]]; for (k in 1:4) { if (ed[[k]][1]==i) b&lt;-b*m[[k]][[1]]; if (ed[[k]][2]==i) b&lt;-b*m[[k]][[2]] }; b[2]/sum(b) })
  round(c(exact1 = ex[1], bp1 = bp[1], max_err = max(abs(bp - ex))), 4) }
rbind(weak=lbp(0.25,c(1,1,1,1),1), strong=lbp(1.15,c(1,1,1,1),1), frust=lbp(1.5,c(1,1,1,-1),0.35,TRUE))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="fg-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import itertools, numpy as np
s, ed = np.array([-1., 1.]), [(0,1), (1,2), (2,3), (3,0)]
U = [np.exp(hi*s)/np.exp(hi*s).sum() for hi in [0.35, -0.15, 0.20, -0.10]]
xs = np.array(list(itertools.product([0, 1], repeat=4)))
def lbp(J, sg, al, skew=False):
    w = np.prod([U[i][xs[:,i]] for i in range(4)], 0) * np.prod([np.exp(sg[k]*J*s[xs[:,u]]*s[xs[:,v]]) for k,(u,v) in enumerate(ed)], 0)
    ex = np.array([w[xs[:,i]==1].sum()/w.sum() for i in range(4)])
    m = [[np.array([.15,.85]), np.array([.85,.15])] if skew else [np.full(2,.5), np.full(2,.5)] for _ in ed]
    for _ in range(40):
        nm = []
        for k, (u, v) in enumerate(ed):
            Fm = np.exp(sg[k]*J*np.outer(s, s)); vu, vv = U[u].copy(), U[v].copy()
            for j, (a, b) in enumerate(ed):
                if j != k: vu *= m[j][0] if a==u else m[j][1] if b==u else 1; vv *= m[j][0] if a==v else m[j][1] if b==v else 1
            n1 = ((Fm @ (vv/vv.sum()))**al) * (m[k][0]**(1-al)); n2 = ((Fm.T @ (vu/vu.sum()))**al) * (m[k][1]**(1-al))
            nm.append([n1/n1.sum(), n2/n2.sum()])
        m = nm
    bp = np.array([(b := U[i]*np.prod([m[k][0] if a==i else m[k][1] if c==i else np.ones(2) for k,(a,c) in enumerate(ed)],0))[1]/b.sum() for i in range(4)])
    return np.round([ex[0], bp[0], np.max(np.abs(bp - ex))], 4)
for name, args in [("weak",(0.25,[1,1,1,1],1.0)), ("strong",(1.15,[1,1,1,1],1.0)), ("frust",(1.5,[1,1,1,-1],0.35,True))]: print(name, lbp(*args))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="fg-q1" data-answer="b">
    <p class="quiz-q">
      1. Why must a variable node exclude the incoming message $\mu_{f \to x}(x)$ when computing
      its outgoing message $\mu_{x \to f}(x) = \prod_{h \in \mathcal{N}(x) \setminus \{f\}} \mu_{h \to x}(x)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because multiplying by $\mu_{f \to x}(x)$ would cause probabilities to exceed $1$ and break normalization.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        To avoid echoing factor $f$&rsquo;s own evidence straight back to $f$, which would double-count that factor and ruin exact marginals even on a tree.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because sum&ndash;product messages are only allowed to travel strictly forward from $X_1$ to $X_N$, never backward.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="fg-q2" data-answer="c">
    <p class="quiz-q">
      2. A hidden Markov chain has length $N = 20$ with $K = 4$ discrete states per step.
      Roughly how does exact sum&ndash;product message passing compare with building the full
      joint probability table $K^N$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It saves about a factor of $2$, because the forward and backward passes only halve the table.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It is only an approximation on a chain, trading accuracy for a $100\times$ speedup.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It gives <em>exact</em> marginals using $2(N-1)K^2 = 608$ ops instead of $4^{20} \approx 1.10 \times 10^{12}$ joint entries&mdash;a speedup of nearly two billion times.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="fg-q3" data-answer="a">
    <p class="quiz-q">
      3. On our strongly coupled 4-cycle ($J = 1.15$, all edges $+J$), loopy belief propagation
      converges to $\hat{p}(X_1 = 1) = 0.8092$ while the exact marginal is $0.6452$. What fixes
      that error completely?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Removing the cycle edge $f_{41}$ (turning the graph back into a tree), whereas damping $\alpha$ alone only stabilizes iterations without removing the loop&rsquo;s overconfident bias.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Running loopy BP for 10,000 iterations instead of 40 so the echo cancels itself out.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Setting damping to $\alpha = 0.10$, which always forces loopy BP to converge to the exact brute-force marginal on any graph.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
