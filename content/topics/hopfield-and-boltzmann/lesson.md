<section class="prose">
  <h2><span class="sec-num">01</span>Associative Memory Recall &amp; Monotonic Lyapunov Descent</h2>
  <p>
    How can a network of tiny binary switches ($x_i \in \{-1, +1\}$) retrieve a whole
    picture from a noisy fragment? In <em>ITILA</em> (Ch.&nbsp;42), David MacKay stores
    $K$ memories $\boldsymbol{\xi}^{(1)}, \dots, \boldsymbol{\xi}^{(K)}$ using Hebb&rsquo;s
    wiring rule: $W_{ij} = \tfrac{1}{N}\sum_{\mu} \xi_i^{(\mu)}\xi_j^{(\mu)}$ (with zero
    self-weights $W_{ii} = 0$). Each stored letter literally carves a valley into the
    network&rsquo;s <strong>Lyapunov energy landscape</strong>
    $E(\mathbf{x}) = -\tfrac{1}{2}\mathbf{x}^\top W \mathbf{x}$.
  </p>
  <p>
    Here our $7 \times 7$ ($N = 49$) Hopfield grid stores three orthogonal-ish glyphs:
    <strong>H</strong>, <strong>T</strong>, and <strong>X</strong> (pairwise overlaps
    $-0.06, +0.10, +0.18$; all three are exact fixed points with energies $-23.35, -23.92,
    -24.08$). Click any pixel below to corrupt it&mdash;or hit <strong>Corrupt 20%</strong>&mdash;and
    step asynchronously or click <strong>Recall All</strong> to watch $E(\mathbf{x})$ drop
    strictly downhill without ever ticking upward:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Hopfield 7&times;7 Associative Recall &amp; Energy Descent</span>
      <div class="viz-presets" role="group" aria-label="Hopfield pattern presets and recall controls">
        <button type="button" class="pill hop-pat" data-pat="H" aria-pressed="true">Load H</button>
        <button type="button" class="pill hop-pat" data-pat="T" aria-pressed="false">Load T</button>
        <button type="button" class="pill hop-pat" data-pat="X" aria-pressed="false">Load X</button>
        <button type="button" class="pill hop-act" id="btn-hop-corrupt">Corrupt 20%</button>
        <button type="button" class="pill hop-act" id="btn-hop-step">Step 1 Update</button>
        <button type="button" class="pill hop-act" id="btn-hop-run">Recall All</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-hopfield" class="viz-canvas" style="height: 340px;"
        aria-label="Two-panel Hopfield network visualization showing a clickable 7x7 binary pixel grid storing H, T, and X on the left, paired with the monotonic Lyapunov energy descent curve and pattern overlap bars on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="hop-grid"><span class="swatch" id="sw-hop-on"></span>Active pixel ($+1$) &mdash; click to flip!</span>
        <span class="legend-item" data-hl="lyapunov-energy"><span class="swatch" id="sw-hop-en"></span>Lyapunov energy $E(t)$ (never rises)</span>
        <span class="legend-item" data-hl="memory-overlap"><span class="swatch" id="sw-hop-ov"></span>Overlap $m_\mu = \tfrac{1}{N}\mathbf{x}^\top\boldsymbol{\xi}^{(\mu)}$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="hop-readout"></div>
    </div>
    <div class="eq-bridge" id="hop-eq"></div>
  </div>

  $$\hl{lyapunov-energy}{teal}{E(\mathbf{x}) = -\tfrac{1}{2}\mathbf{x}^\top W \mathbf{x}}, \qquad \hl{hop-grid}{blue}{x_i \leftarrow \mathrm{sgn}\!\Bigl(\sum_{j \ne i} W_{ij} x_j\Bigr)}, \qquad \hl{memory-overlap}{amber}{m_\mu = \frac{1}{N}\mathbf{x}^\top \boldsymbol{\xi}^{(\mu)}}$$

  <div class="aha-box">
    <span class="aha-label">Content-Addressable Memory Needs No Lookup Index</span>
    Every asynchronous flip aligns $x_i$ with its local field $h_i = \sum_j W_{ij}x_j$,
    changing energy by $\Delta E = -2 x_i h_i \le 0$. Because the energy is bounded below,
    the network acts like the discrete twin of
    <a href="#/topic/gradient-descent-and-sgd">Gradient Descent &amp; SGD</a>: it
    <em>must</em> settle into a local valley&mdash;snapping a scrambled <strong>H</strong>,
    <strong>T</strong>, or <strong>X</strong> back to crisp perfection. Notice one subtle
    symmetry: because $E(-\mathbf{x}) = E(\mathbf{x})$, every stored memory also creates
    an upside-down inverted twin valley $-\boldsymbol{\xi}^{(\mu)}$!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify Hopfield 7&times;7 attractors H, T, X &amp; energy (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="hb-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="hb-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="hb-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>H &lt;- c(1,-1,-1,-1,-1,-1,1, 1,-1,-1,-1,-1,-1,1, 1,-1,-1,-1,-1,-1,1, 1,1,1,1,1,1,1, 1,-1,-1,-1,-1,-1,1, 1,-1,-1,-1,-1,-1,1, 1,-1,-1,-1,-1,-1,1)
Tp &lt;- c(1,1,1,1,1,1,1, -1,-1,-1,1,-1,-1,-1, -1,-1,-1,1,-1,-1,-1, -1,-1,-1,1,-1,-1,-1, -1,-1,-1,1,-1,-1,-1, -1,-1,-1,1,-1,-1,-1, -1,-1,-1,1,-1,-1,-1)
X &lt;- c(1,-1,-1,-1,-1,-1,1, -1,1,-1,-1,-1,1,-1, -1,-1,1,-1,1,-1,-1, -1,-1,-1,1,-1,-1,-1, -1,-1,1,-1,1,-1,-1, -1,1,-1,-1,-1,1,-1, 1,-1,-1,-1,-1,-1,1)
P &lt;- cbind(H, Tp, X); W &lt;- (P %*% t(P)) / nrow(P); diag(W) &lt;- 0
for (nm in c("H","Tp","X")) { v &lt;- get(nm); nxt &lt;- ifelse(as.vector(W %*% v) &gt;= 0, 1, -1)
  cat(nm, "stable=", all(nxt==v), "E=", round(-0.5*as.numeric(t(v)%*%W%*%v), 3), "\n") }</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="hb-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>H = [1,-1,-1,-1,-1,-1,1, 1,-1,-1,-1,-1,-1,1, 1,-1,-1,-1,-1,-1,1, 1,1,1,1,1,1,1, 1,-1,-1,-1,-1,-1,1, 1,-1,-1,-1,-1,-1,1, 1,-1,-1,-1,-1,-1,1]
T = [1,1,1,1,1,1,1, -1,-1,-1,1,-1,-1,-1, -1,-1,-1,1,-1,-1,-1, -1,-1,-1,1,-1,-1,-1, -1,-1,-1,1,-1,-1,-1, -1,-1,-1,1,-1,-1,-1, -1,-1,-1,1,-1,-1,-1]
X = [1,-1,-1,-1,-1,-1,1, -1,1,-1,-1,-1,1,-1, -1,-1,1,-1,1,-1,-1, -1,-1,-1,1,-1,-1,-1, -1,-1,1,-1,1,-1,-1, -1,1,-1,-1,-1,1,-1, 1,-1,-1,-1,-1,-1,1]
pats, N = [("H", H), ("T", T), ("X", X)], len(H)
W = [[0.0 if i==j else sum(p[i]*p[j] for _, p in pats)/N for j in range(N)] for i in range(N)]
for nm, v in pats:
    ok = all((1 if sum(W[i][j]*v[j] for j in range(N)) &gt;= 0 else -1) == v[i] for i in range(N))
    E = -0.5 * sum(v[i]*W[i][j]*v[j] for i in range(N) for j in range(N))
    print(f"{nm}: stable={ok} E={E:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>The $\sim 0.14N$ Capacity Cliff: Memories Melting into Ghost Attractors</h2>
  <p>
    How many random $N$-bit patterns can you cram into one Hopfield weight matrix before
    crosstalk destroys the valleys? In 1985, Amit, Gutfreund, and Sompolinsky (and MacKay,
    <em>ITILA</em> Ch.&nbsp;42) uncovered a dramatic <strong>phase transition</strong> at
    critical load $\alpha_c = K/N \approx \mathbf{0.138}$ (roughly <strong>7 patterns</strong>
    for $N = 49$!).
  </p>
  <p>
    Slide the memory count $K$ from <strong>3 (Safe)</strong> through <strong>7 (Cliff)</strong>
    up to <strong>14 (Meltdown)</strong> below. The left chart tracks exact seeded recall
    overlap $|m|$ across 20 random trials per load; the right gallery shows a real target
    pattern, its 5-pixel-corrupted cue, and the <strong>final converged state</strong>&mdash;watching
    clean recall dissolve into a mottled spurious ghost state once $\alpha > 0.14$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Hopfield Storage Capacity ($N = 49$) &amp; Ghost Attractors</span>
      <div class="viz-presets" role="group" aria-label="Hopfield capacity load presets">
        <button type="button" class="pill hc-preset" data-k="3" aria-pressed="true">Safe (K=3)</button>
        <button type="button" class="pill hc-preset" data-k="7" aria-pressed="false">Near Cliff (K=7)</button>
        <button type="button" class="pill hc-preset" data-k="10" aria-pressed="false">Overload (K=10)</button>
        <button type="button" class="pill hc-preset" data-k="14" aria-pressed="false">Meltdown (K=14)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-hop-cap" class="viz-canvas" style="height: 335px;"
        aria-label="Two-panel Hopfield capacity phase transition showing mean recall overlap dropping sharply past alpha equals 0.138 on the left, paired with target, corrupted input, and converged ghost-attractor 7x7 grids for the chosen memory load on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="alpha-cliff"><span class="swatch" id="sw-hc-cliff"></span>Critical load $\alpha_c \approx 0.138$ ($K \approx 6.8$)</span>
        <span class="legend-item" data-hl="ghost-state"><span class="swatch" id="sw-hc-ov"></span>Mean overlap $|m|$ &amp; converged state</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="hc-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="alpha-cliff">
        <div class="control-label">
          <span>Stored random memories $K$ ($N = 49$)</span>
          <span class="control-val" id="val-hc-k">K = 3 (&alpha; = 0.061)</span>
        </div>
        <input id="sl-hc-k" type="range" min="1" max="15" step="1" value="3" />
      </div>
    </div>
    <div class="eq-bridge" id="hc-eq"></div>
  </div>

  $$\alpha = \frac{K}{N}, \qquad \hl{alpha-cliff}{crimson}{\alpha_c \approx 0.138}, \qquad \hl{ghost-state}{amber}{|m| = \frac{1}{N}\bigl|\mathbf{x}_{\mathrm{final}}^\top \boldsymbol{\xi}^{(1)}\bigr|}$$

  <div class="aha-box">
    <span class="aha-label">Interference Turns Sharp Valleys into Overlapping Slush</span>
    In our seeded $N = 49$ experiment (5 pixels flipped out of 49), loads $K = 3$ and
    $K = 5$ hit <strong>100% perfect recall</strong> ($|m| = 1.000$). Right at the cliff
    $K = 7$ ($\alpha = 0.143$), cracks appear ($90\%$ perfect). Push past $\alpha_c$ to
    $K = 10$ ($\alpha = 0.204$) and perfect recall drops to <strong>50%</strong>; by
    $K = 14$ ($\alpha = 0.286$), <strong>0%</strong> of runs recover the original memory
    cleanly ($|m| = 0.653$), trapped instead in spurious <strong>ghost mixtures</strong>
    blending bits of multiple patterns together!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Seeded Hopfield capacity cliff at N = 49 (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="hb-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="hb-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="hb-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); N &lt;- 49
for (K in c(3, 5, 7, 10, 14)) {
  ovs &lt;- replicate(20, { M &lt;- matrix(sample(c(-1,1), N*K, TRUE), N, K)
    W &lt;- (M %*% t(M)) / N; diag(W) &lt;- 0; x &lt;- M[,1]; idx &lt;- sample(N, 5); x[idx] &lt;- -x[idx]
    for (s in 1:4) for (i in 1:N) x[i] &lt;- if (sum(W[i,]*x) &gt;= 0) 1 else -1
    abs(sum(x * M[,1])) / N })
  cat("K=", K, "alpha=", round(K/N,3), "mean_|m|=", round(mean(ovs),3), "perfect=", mean(ovs==1), "\n") }</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="hb-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import random
rng = random.Random(42); N = 49
for K in (3, 5, 7, 10, 14):
    ovs = []
    for _ in range(20):
        M = [[rng.choice((-1, 1)) for _ in range(N)] for _ in range(K)]
        W = [[0.0 if i==j else sum(M[m][i]*M[m][j] for m in range(K))/N for j in range(N)] for i in range(N)]
        x = M[0][:]; flips = rng.sample(range(N), 5)
        for i in flips: x[i] *= -1
        for _ in range(4):
            for i in range(N): x[i] = 1 if sum(W[i][j]*x[j] for j in range(N)) &gt;= 0 else -1
        ovs.append(abs(sum(a*b for a,b in zip(x, M[0]))) / N)
    print(f"K={K:2d} alpha={K/N:.3f} mean_|m|={sum(ovs)/20:.3f} perfect={sum(o==1 for o in ovs)/20:.2f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Boltzmann Machines: Temperature $T$ &amp; Stochastic Gibbs Sampling</h2>
  <p>
    A Hopfield network runs at <em>zero temperature</em> ($T = 0$): it always rolls
    downhill and freezes forever in the first valley it enters. Now add thermal jitter!
    In a <strong>Boltzmann machine</strong> (<em>ITILA</em>, Ch.&nbsp;43), each binary
    unit samples $+1$ probabilistically via the logistic sigmoid of its local field scaled
    by temperature $T$:
    $\mathbb{P}(x_i = +1 \mid \mathbf{x}_{-i}) = \sigma(2 h_i / T)$. That single tweak turns
    a deterministic optimizer into a Markov chain (see
    <a href="#/topic/markov-chains-and-mixing">Markov Chains &amp; Mixing</a>) whose
    stationary equilibrium is the exact <strong>MaxEnt Boltzmann distribution</strong>
    from <a href="#/topic/entropy-kl-divergence">Entropy &amp; KL Divergence</a>:
    $\mathbb{P}(\mathbf{x}) = e^{-E(\mathbf{x})/T} / Z(T)$.
  </p>
  <p>
    Because our 4-unit symmetric machine has only $2^4 = 16$ possible states, we can display
    <em>all 16 exact probabilities</em> side-by-side against live empirical Gibbs samples!
    Dial $T$ from <strong>Frozen (0.4)</strong> through <strong>Warm (1.0)</strong> to
    <strong>Hot Gas (5.0)</strong> and run Gibbs sweeps to watch the amber sample bars lock
    onto the exact teal Boltzmann profile:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">4-Unit Boltzmann Machine &mdash; Exact $e^{-E/T}/Z$ vs. Live Gibbs</span>
      <div class="viz-presets" role="group" aria-label="Boltzmann temperature presets and Gibbs controls">
        <button type="button" class="pill bz-temp" data-t="0.4" aria-pressed="false">Frozen (T=0.4)</button>
        <button type="button" class="pill bz-temp" data-t="1.0" aria-pressed="true">Warm (T=1.0)</button>
        <button type="button" class="pill bz-temp" data-t="2.5" aria-pressed="false">Hot (T=2.5)</button>
        <button type="button" class="pill bz-temp" data-t="5.0" aria-pressed="false">Gas (T=5.0)</button>
        <button type="button" class="pill bz-act" id="btn-bz-200">+200 Steps</button>
        <button type="button" class="pill bz-act" id="btn-bz-auto">Auto-Sample</button>
        <button type="button" class="pill bz-act" id="btn-bz-reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-boltzmann" class="viz-canvas" style="height: 340px;"
        aria-label="Two-panel Boltzmann machine visualization comparing all 16 exact Boltzmann state probabilities against live Gibbs sample frequencies sorted by energy on the left, paired with a live 4-node undirected coupling diagram highlighting the current binary state on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="boltz-prob"><span class="swatch" id="sw-bz-ex"></span>Exact Boltzmann $\mathbb{P}(\mathbf{x}) = e^{-E/T}/Z$</span>
        <span class="legend-item" data-hl="gibbs-freq"><span class="swatch" id="sw-bz-mc"></span>Empirical Gibbs frequency</span>
        <span class="legend-item" data-hl="temp-knob"><span class="swatch" id="sw-bz-cur"></span>Active state / coupling edges</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="bz-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="temp-knob">
        <div class="control-label">
          <span>Temperature $T$ (controls thermal tunneling)</span>
          <span class="control-val" id="val-bz-t">T = 1.00</span>
        </div>
        <input id="sl-bz-t" type="range" min="0.25" max="5.00" step="0.05" value="1.00" />
      </div>
    </div>
    <div class="eq-bridge" id="bz-eq"></div>
  </div>

  $$\hl{boltz-prob}{teal}{\mathbb{P}(\mathbf{x}) = \frac{1}{Z(T)}\exp\!\left(-\frac{E(\mathbf{x})}{\hl{temp-knob}{crimson}{T}}\right)}, \qquad \hl{gibbs-freq}{amber}{\mathbb{P}(x_i = +1 \mid \mathbf{x}_{-i}) = \frac{1}{1 + e^{-2 h_i / T}}}$$

  <div class="aha-box">
    <span class="aha-label">Temperature Tunes the Tradeoff Between Freezing and Exploration</span>
    At <strong>Frozen ($T = 0.4$)</strong>, the two twin ground valleys
    <code>[++&minus;&minus;]</code> and <code>[&minus;&minus;++]</code> ($E_{\min} = -2.8$)
    swallow <strong>99.6%</strong> of all mass (<strong>0.498</strong> each, entropy
    $H = 1.048$ bits)&mdash;and a local Gibbs chain can stay stuck inside one valley for
    thousands of ticks! Warm up to <strong>$T = 1.0$</strong> ($H = 2.448$ bits, ground
    states $0.379$ each) and the chain hops gracefully across ridges. Push to
    <strong>Gas ($T = 5.0$)</strong> and energy barely matters ($H = 3.951$ bits, almost
    the flat maximum $\log_2 16 = 4.000$ bits). That exact insight&mdash;cool slowly from
    hot exploration to cold precision&mdash;drives simulated annealing and modern energy
    samplers from <a href="#/topic/sampling-high-dimensions">Monte Carlo in High Dimensions</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact 4-unit Boltzmann partition function $Z(T)$ &amp; entropy (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="hb-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="hb-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="hb-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>W &lt;- matrix(c(0,.6,-.4,-.4, .6,0,-.4,-.4, -.4,-.4,0,.6, -.4,-.4,.6,0), 4, 4, TRUE)
S &lt;- as.matrix(expand.grid(c(-1,1), c(-1,1), c(-1,1), c(-1,1)))
E &lt;- apply(S, 1, function(s) -0.5 * as.numeric(t(s) %*% W %*% s))
for (Temp in c(0.4, 1.0, 2.5, 5.0)) {
  w &lt;- exp(-E / Temp); p &lt;- w / sum(w)
  cat("T=", Temp, "Z=", round(sum(w),2), "p_gs=", round(max(p),4),
      "E_avg=", round(sum(p*E),3), "H=", round(-sum(p*log2(p)),3), "\n") }</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="hb-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import itertools, math
W = [[0,.6,-.4,-.4],[.6,0,-.4,-.4],[-.4,-.4,0,.6],[-.4,-.4,.6,0]]
E = [-0.5 * sum(s[i]*W[i][j]*s[j] for i in range(4) for j in range(4))
     for s in itertools.product((-1, 1), repeat=4)]
for T in (0.4, 1.0, 2.5, 5.0):
    ws = [math.exp(-e / T) for e in E]; Z = sum(ws); ps = [w / Z for w in ws]
    H = -sum(p * math.log2(p) for p in ps)
    print(f"T={T:3.1f} Z={Z:7.2f} p_gs={max(ps):.4f} E_avg={sum(p*e for p,e in zip(ps,E)):+.3f} H={H:.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="hb-q1" data-answer="b">
    <p class="quiz-q">
      1. During asynchronous Hopfield recall with symmetric zero-diagonal weights $W$
      ($x_i \leftarrow \mathrm{sgn}(\sum_j W_{ij} x_j)$), what can happen to the Lyapunov
      energy $E(\mathbf{x}) = -\tfrac{1}{2}\mathbf{x}^\top W \mathbf{x}$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It oscillates upward and downward randomly forever.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It can only stay flat or decrease ($\Delta E \le 0$), guaranteeing convergence to a local minimum attractor.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It grows exponentially toward $+\infty$ after storing more than two memories.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="hb-q2" data-answer="a">
    <p class="quiz-q">
      2. For a Hopfield network with $N = 49$ neurons storing random bipolar patterns, what
      happens as memory count $K$ crosses the critical capacity $\alpha_c = K/N \approx 0.14$
      (around $K = 7$ patterns)?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Cross-talk melts the crisp memory valleys into spurious ghost blends, crashing perfect recall toward $0\%$ by $K = 14$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Recall accuracy jumps to $100\%$ permanently for any $K < 2^N$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The network automatically doubles its neuron count $N$ to fit new memories.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="hb-q3" data-answer="c">
    <p class="quiz-q">
      3. In our 4-unit Boltzmann machine ($16$ total states, two ground valleys at
      $E_{\min} = -2.8$), what happens to the exact entropy $H(T)$ as temperature $T$ climbs
      from $0.4$ to $5.0$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It collapses to $0.000$ bits because heat locks the units into one state.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It stays frozen at $1.000$ bit regardless of $T$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It rises from $1.048$ bits (nearly trapped in the 2 ground states) to $3.951$ bits (nearly uniform across all $16$ states, max $\log_2 16 = 4.000$).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
