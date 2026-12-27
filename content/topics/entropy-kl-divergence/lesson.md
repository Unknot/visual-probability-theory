<section class="prose">
  <h2><span class="sec-num">01</span>The Wrong Codebook Tax: Entropy, Cross-Entropy &amp; KL Divergence</h2>
  <p>
    In <a href="#/topic/likelihood-and-surprise">Turning Probability Backwards: Likelihood, Surprise &amp; Information</a>,
    we measured the surprise of a single outcome with probability $p$ as $-\log_2 p$ bits&mdash;the
    ideal number of yes/no questions needed to identify that outcome. Now take the
    balance-beam average from
    <a href="#/topic/expectation-balance-beam">Random Variables as Mass &amp; Expectation as a Balance Beam</a>
    over an entire source distribution $P$. The resulting average question count is the
    <strong>Shannon entropy</strong> $H(P)$.
  </p>
  <p>
    If you instead compress messages from true source $P$ using a codebook tailored to a
    mistaken belief $Q$, each symbol $x$ costs $-\log_2 q(x)$ bits instead of $-\log_2 p(x)$.
    Drag the model bars $Q$ directly on the left canvas (or adjust the sliders below) to
    watch <strong>cross-entropy</strong> split cleanly into true entropy plus the
    <strong>KL divergence</strong> compression tax&mdash;then click <strong>Near-Zero Trap</strong>
    and toggle <strong>Swap $Q \parallel P$</strong> to see why KL divergence is brutally asymmetric:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Code-Length Tax &mdash; $H(P) + D_{\mathrm{KL}}(P \parallel Q) = H(P, Q)$</span>
      <div class="viz-presets" role="group" aria-label="KL divergence direction and distribution presets">
        <button type="button" class="pill cb-dir" data-dir="pq" aria-pressed="true">Forward $P \parallel Q$</button>
        <button type="button" class="pill cb-dir" data-dir="qp" aria-pressed="false">Swap $Q \parallel P$</button>
        <button type="button" class="pill cb-preset" data-preset="uniform">Uniform Q</button>
        <button type="button" class="pill cb-preset" data-preset="matched">Matched (KL = 0)</button>
        <button type="button" class="pill cb-preset" data-preset="reversed">Overconfident Miss</button>
        <button type="button" class="pill cb-preset" data-preset="trap">Near-Zero Trap</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-codebook" class="viz-canvas" style="height: 325px;"
        aria-label="Interactive two-panel visualization comparing true distribution P and belief distribution Q with draggable Q bars on the left, paired with a stacked code-length bar showing Shannon entropy H(P) plus KL divergence tax D_KL(P || Q) equaling cross-entropy H(P, Q) and its reverse direction on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="shannon-entropy"><span class="swatch" id="sw-cb-p"></span>Truth $P$ / Optimal $H(P)$</span>
        <span class="legend-item"><span class="swatch" id="sw-cb-q"></span>Model $Q$ (drag bars!) / $H(Q)$</span>
        <span class="legend-item" data-hl="kl-tax"><span class="swatch" id="sw-cb-kl"></span>Compression tax $D_{\mathrm{KL}}$ (wasted bits)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="cb-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Truth skew $P$ (A heavy &harr; flat)</span>
          <span class="control-val" id="val-cb-skew">1.40</span>
        </div>
        <input id="sl-cb-skew" type="range" min="0.00" max="2.60" step="0.05" value="1.40" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Model tilt $Q$ (aligned &harr; reversed)</span>
          <span class="control-val" id="val-cb-shift">0.00</span>
        </div>
        <input id="sl-cb-shift" type="range" min="-2.60" max="2.60" step="0.05" value="0.00" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Rare-symbol belief $q_D$ (try 0.01!)</span>
          <span class="control-val" id="val-cb-tail">0.25</span>
        </div>
        <input id="sl-cb-tail" type="range" min="0.01" max="0.60" step="0.01" value="0.25" />
      </div>
    </div>
    <div class="eq-bridge" id="cb-eq"></div>
  </div>

  $$H(P, Q) \;=\; -\sum_{x} p(x)\log_2 q(x) \;=\; \hl{shannon-entropy}{blue}{\underbrace{-\sum_{x} p(x)\log_2 p(x)}_{H(P)}} \;+\; \hl{kl-tax}{crimson}{\underbrace{\sum_{x} p(x)\log_2 \frac{p(x)}{q(x)}}_{D_{\mathrm{KL}}(P \parallel Q) \;\ge\; 0}}$$

  <div class="aha-box">
    <span class="aha-label">Why KL Is Asymmetric &mdash; &amp; Why ML Minimizes Cross-Entropy</span>
    By <strong>Gibbs&rsquo; inequality</strong>, $D_{\mathrm{KL}}(P \parallel Q) \ge 0$ with
    equality if and only if $Q = P$: no codebook beats the true distribution on average.
    Yet $D_{\mathrm{KL}}(P \parallel Q)$ is <em>not</em> a symmetric distance! In
    <strong>Near-Zero Trap</strong>, $P$ puts weight $p_D = 0.10$ on symbol $D$ while $Q$
    gives it $q_D = 0.01$. Forward $D_{\mathrm{KL}}(P \parallel Q)$ pays a massive
    bankruptcy term $0.10 \log_2(10) \approx 0.33$ extra bits just on $D$ (making it
    <strong>mass-covering</strong>: $Q$ refuses to zero out anything $P$ can produce).
    Reverse $D_{\mathrm{KL}}(Q \parallel P)$ weights that mismatch by tiny $q_D = 0.01$,
    barely noticing (making it <strong>mode-seeking</strong>). Notice one more bridge:
    because true data entropy $H(P)$ does not depend on model parameters $\theta$,
    minimizing cross-entropy $H(P, Q_\theta)$&mdash;equivalently, maximizing average
    log-likelihood&mdash;automatically minimizes $D_{\mathrm{KL}}(P \parallel Q_\theta)$,
    the engine behind <a href="#/topic/cross-entropy-softmax">Softmax &amp; Cross-Entropy in Classifiers</a>.
    Remember the <strong>Zero Lies</strong> caveat: ideal code lengths $-\log_2 p(x)$ can
    be fractional; single-symbol prefix-free Huffman trees round lengths up to integers
    (costing up to 1 extra bit per symbol), whereas block/arithmetic coding in the next
    section approaches $H(P)$ arbitrarily closely.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify $H(P) + D_{\mathrm{KL}}(P \parallel Q) = H(P, Q)$ &amp; asymmetry (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ekl-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ekl-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ekl-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>P &lt;- c(0.40, 0.30, 0.20, 0.10)
Q &lt;- c(0.49, 0.30, 0.20, 0.01)            # near-zero trap on symbol D
H_P   &lt;- -sum(P * log2(P))
H_PQ  &lt;- -sum(P * log2(Q))                # cross-entropy (bits)
kl_PQ &lt;-  sum(P * log2(P / Q))            # forward (mass-covering)
kl_QP &lt;-  sum(Q * log2(Q / P))            # reverse (mode-seeking)
c(H_P = round(H_P, 4), kl_PQ = round(kl_PQ, 4), H_PQ = round(H_PQ, 4),
  check = round(H_P + kl_PQ - H_PQ, 8), kl_QP = round(kl_QP, 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ekl-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
P = np.array([0.40, 0.30, 0.20, 0.10])
Q = np.array([0.49, 0.30, 0.20, 0.01])    # near-zero trap on symbol D
H_P   = -np.sum(P * np.log2(P))
H_PQ  = -np.sum(P * np.log2(Q))           # cross-entropy (bits)
kl_PQ =  np.sum(P * np.log2(P / Q))       # forward (mass-covering)
kl_QP =  np.sum(Q * np.log2(Q / P))       # reverse (mode-seeking)
print(f"H(P)={H_P:.4f} KL(P||Q)={kl_PQ:.4f} H(P,Q)={H_PQ:.4f} gap={H_P+kl_PQ-H_PQ:.1e} KL(Q||P)={kl_QP:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Typical Sets &amp; Arithmetic Coding: MacKay&rsquo;s $[0, 1]$ Interval Zoom</h2>
  <p>
    How can a message really take <em>fractional</em> bits&mdash;say, 0.72 bits per coin
    flip when $\mathbb{P}(\text{1}) = 0.80$? In
    <em>Information Theory, Inference, and Learning Algorithms</em> (Ch.&nbsp;4 &amp; 6),
    David MacKay answers with a mesmerizing geometric picture (and his predictive typing
    interface, <strong>Dasher</strong>): map every sequence of symbols to a nested
    sub-interval inside $[0, 1]$. Each <code>1</code> takes a slice of fraction $p$;
    each <code>0</code> takes the remaining $1 - p$. After $d$ symbols, a typical sequence
    sits inside a tiny interval of width $\approx 2^{-d H(p)}$, so pinpointing it takes
    only $\approx d H(p)$ binary splits.
  </p>
  <p>
    Step through a sequence on the left zoom cascade (click <strong>Append 1</strong>,
    <strong>Append 0</strong>, or <strong>All-1s</strong>) and compare it to the
    <strong>Typical Set</strong> on the right&mdash;where almost all probability mass lives,
    even though the single most likely string (<code>111&hellip;1</code>) is nowhere inside it:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">MacKay&rsquo;s Dasher Zoom &amp; Typical Set of $n$ Coin Flips</span>
      <div class="viz-presets" role="group" aria-label="Source bias and arithmetic coding controls">
        <button type="button" class="pill typ-preset" data-p="0.50">Fair (p=0.50)</button>
        <button type="button" class="pill typ-preset" data-p="0.80">Biased (p=0.80)</button>
        <button type="button" class="pill typ-preset" data-p="0.92">Rare (p=0.92)</button>
        <button type="button" class="pill typ-act" data-act="one">Append 1</button>
        <button type="button" class="pill typ-act" data-act="zero">Append 0</button>
        <button type="button" class="pill typ-act" data-act="draw">Draw Typical</button>
        <button type="button" class="pill typ-act" data-act="all1">All-1s</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-typical" class="viz-canvas" style="height: 335px;"
        aria-label="Dual panel showing a 5-level arithmetic coding interval zoom inside [0, 1] on the left and the Binomial probability mass versus per-symbol self-information curve highlighting the typical set on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="typical-set-size"><span class="swatch" id="sw-typ-band"></span>Typical band ($|{-}\frac{1}{n}\log_2 \mathbb{P}(\mathbf{x}) - H| \le 0.12$)</span>
        <span class="legend-item"><span class="swatch" id="sw-typ-bar"></span>Symbol <code>1</code> slice / atypical tail</span>
        <span class="legend-item" data-hl="sample-surprise"><span class="swatch" id="sw-typ-surp" style="height:2px;border-top:2px dashed;background:none;"></span>Avg surprise $-\tfrac{1}{n}\log_2 \mathbb{P}(\mathbf{x})$ vs. $H(p)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="typ-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Source probability $p = \mathbb{P}(1)$</span>
          <span class="control-val" id="val-typ-p">p = 0.80</span>
        </div>
        <input id="sl-typ-p" type="range" min="0.05" max="0.95" step="0.01" value="0.80" />
      </div>
      <div class="control-item" data-hl="typical-set-size">
        <div class="control-label">
          <span>Sequence length $n$ (typical-set panel)</span>
          <span class="control-val" id="val-typ-n">n = 24</span>
        </div>
        <input id="sl-typ-n" type="range" min="6" max="60" step="1" value="24" />
      </div>
    </div>
    <div class="eq-bridge" id="typ-eq"></div>
  </div>

  $$\mathbf{x} \in T_\epsilon^{(n)} \;\iff\; \left| \hl{sample-surprise}{crimson}{-\frac{1}{n}\log_2 \mathbb{P}(\mathbf{x})} - \hl{shannon-entropy}{blue}{H(p)} \right| \le \epsilon, \qquad \hl{typical-set-size}{teal}{\bigl|T_\epsilon^{(n)}\bigr| \;\approx\; 2^{\,n H(p)}}$$

  <div class="aha-box">
    <span class="aha-label">The Most Likely String Is Atypical! (MacKay, Ch.&nbsp;4)</span>
    With $p = 0.80$ and $n = 24$ flips, the single string with the <em>highest</em>
    probability is all-<code>1</code>s ($0.80^{24} \approx 0.0047$). Yet its probability of
    ever showing up is less than half a percent! Why? Because there is only <strong>1</strong>
    way to land 24 ones, while there are $\binom{24}{19} = 42{,}504$ ways to land 19 ones
    and 5 zeros. Every one of those typical strings has nearly the same surprise
    ($-\frac{1}{n}\log_2 \mathbb{P}(\mathbf{x}) \approx H(p) = 0.722$ bits/flip), so you
    never need to waste codeword labels on all $2^{24} = 16.7$ million strings&mdash;just
    the $\approx 2^{24 \times 0.722} \approx 164{,}000$ typical ones! In arithmetic coding,
    nested $[0, 1]$ slices do that indexing automatically without ever building a giant
    lookup table. <strong>Zero Lies caveat:</strong> at small finite $n$, the typical band
    is fuzzy (mass leaks gently into neighboring counts) and only sharpens to a razor cliff
    as $n \to \infty$ via the law of large numbers from
    <a href="#/topic/lln-and-clt">The Law of Large Numbers &amp; the CLT Microscope</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Typical set mass vs. single most likely string (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ekl-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ekl-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ekl-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>n &lt;- 24; p &lt;- 0.80; eps &lt;- 0.12; k &lt;- 0:n
H_p  &lt;- -(p * log2(p) + (1 - p) * log2(1 - p))
surp &lt;- -(k * log2(p) + (n - k) * log2(1 - p)) / n
typ  &lt;- abs(surp - H_p) &lt;= eps
mass &lt;- sum(dbinom(k[typ], n, p))
cnt  &lt;- sum(choose(n, k[typ]))
c(H_bits = round(H_p, 3), all_1s = round(p^n, 4), typ_mass = round(mass, 3),
  typ_count = round(cnt), approx_2_nH = round(2^(n * H_p)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ekl-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
n, p, eps = 24, 0.80, 0.12; k = np.arange(n + 1)
H_p   = -(p * np.log2(p) + (1 - p) * np.log2(1 - p))
surp  = -(k * np.log2(p) + (n - k) * np.log2(1 - p)) / n
typ   = np.abs(surp - H_p) &lt;= eps
coefs = np.array([math.comb(n, int(j)) for j in k])
mass  = np.sum(coefs[typ] * p**k[typ] * (1 - p)**(n - k[typ]))
print(f"H={H_p:.3f} all_1s={p**n:.4f} typ_mass={mass:.3f} count={coefs[typ].sum()} 2^(nH)={2**(n*H_p):.0f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Jaynes&rsquo; Maximum Entropy: &ldquo;Honest Ignorance&rdquo; on a Loaded Die</h2>
  <p>
    Flip entropy around from <em>compression</em> to <em>inference</em>. Suppose someone
    hands you a 6-sided die and tells you only one fact: across many rolls, the average
    face is $\mathbb{E}[X] = 4.5$ instead of 3.5. Countless probability tables share
    that exact mean&mdash;putting 50/50 weight on faces 3 and 6 gives 4.5, and so does a
    smooth upward ramp. Which distribution is the most honest?
  </p>
  <p>
    In <em>Probability Theory: The Logic of Science</em> (Ch.&nbsp;11), E.&nbsp;T. Jaynes
    answers with the <strong>Principle of Maximum Entropy (MaxEnt)</strong>: pick the
    distribution that maximizes $H(p)$ subject to your known constraints, because it can be
    realized in overwhelmingly more micro-sequences $W \approx e^{N H(p)}$ while smuggling
    in zero unstated assumptions. Switch between constraint modes below and watch the
    canonical shapes of probability emerge right out of a 6-sided die:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Jaynes&rsquo; MaxEnt Loaded Die &amp; Multiplicity Concentration</span>
      <div class="viz-presets" role="group" aria-label="MaxEnt constraint modes and presets">
        <button type="button" class="pill me-mode" data-mode="none" aria-pressed="false">None &rarr; Uniform</button>
        <button type="button" class="pill me-mode" data-mode="mean" aria-pressed="true">Mean $\mu$ &rarr; Exp</button>
        <button type="button" class="pill me-mode" data-mode="meanvar" aria-pressed="false">Mean+Var &rarr; Normal</button>
        <button type="button" class="pill me-preset" data-preset="jaynes45">Jaynes $\mu=4.5$</button>
        <button type="button" class="pill me-preset" data-preset="decay">Decay $\mu=2.2$</button>
        <button type="button" class="pill me-preset" data-preset="bell">Bell ($\mu=3.5, \sigma^2=1.2$)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-maxent" class="viz-canvas" style="height: 325px;"
        aria-label="Two-panel Maximum Entropy loaded-die toy showing optimal face probabilities with smooth Uniform, Exponential/Boltzmann, or Normal envelope compared to a rival distribution with the exact same constraints on the left, and a log-multiplicity bar chart with the astronomical ratio exp(N times delta H) on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="multiplicity-ratio"><span class="swatch" id="sw-me-max"></span>MaxEnt die $p^*$ (max multiplicity)</span>
        <span class="legend-item" data-hl="maxent-kernel"><span class="swatch" id="sw-me-env" style="height:2px;border-top:2px dashed;background:none;"></span>Smooth shape (Uniform / Boltzmann / Normal)</span>
        <span class="legend-item"><span class="swatch" id="sw-me-rival"></span>Rival die (same constraints, lower $H$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="me-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Pinned mean $\mu = \mathbb{E}[X]$</span>
          <span class="control-val" id="val-me-mu">&mu; = 4.50</span>
        </div>
        <input id="sl-me-mu" type="range" min="1.50" max="5.50" step="0.05" value="4.50" />
      </div>
      <div class="control-item" id="ctrl-me-var">
        <div class="control-label">
          <span>Pinned variance $\sigma^2 = \mathrm{Var}(X)$</span>
          <span class="control-val" id="val-me-var">&sigma;&sup2; = 1.20</span>
        </div>
        <input id="sl-me-var" type="range" min="0.40" max="5.80" step="0.05" value="1.20" />
      </div>
      <div class="control-item" data-hl="multiplicity-ratio">
        <div class="control-label">
          <span>Number of rolls $N$ (multiplicity ratio)</span>
          <span class="control-val" id="val-me-n">N = 100</span>
        </div>
        <input id="sl-me-n" type="range" min="20" max="500" step="20" value="100" />
      </div>
    </div>
    <div class="eq-bridge" id="me-eq"></div>
  </div>

  $$p^*(k) \;=\; \frac{1}{Z(\lambda)}\hl{maxent-kernel}{blue}{\exp\!\bigl(-\lambda_1 k - \lambda_2 k^2\bigr)}, \qquad \hl{multiplicity-ratio}{teal}{\frac{W(p^*)}{W(q)}} \;\approx\; \exp\!\Bigl(N\,\bigl[\hl{entropy-gap}{amber}{H_{\mathrm{nat}}(p^*) - H_{\mathrm{nat}}(q)}\bigr]\Bigr)$$

  <div class="aha-box">
    <span class="aha-label">One Principle Generates the Distribution Zoo</span>
    Every classic shape in
    <a href="#/topic/distribution-stories">The Zoo Isn&rsquo;t Random: Stories Behind the Classic Distributions</a>
    appears automatically as a state of &ldquo;honest ignorance&rdquo; under minimal constraints:
    no constraint yields <strong>Uniform</strong>; pinning the mean $\mu$ yields the
    <strong>Boltzmann / Exponential</strong> ramp $p^*(k) \propto e^{-\lambda_1 k}$ (which is
    why energy-constrained molecules follow Boltzmann statistics in physics!); and pinning
    both mean $\mu$ and variance $\sigma^2$ yields a discrete <strong>Normal bell</strong>
    $p^*(k) \propto e^{-\lambda_1 k - \lambda_2 k^2}$&mdash;the remarkable dual of the
    Central Limit Theorem in
    <a href="#/topic/convolution-and-clt">What Really Is a Convolution?</a> (try setting
    $\sigma^2 > 2.92$ at $\mu = 3.5$ to see a surprise: on a bounded 6-sided die, forcing
    higher variance than Uniform flips $\lambda_2$ negative and turns MaxEnt U-shaped!).
    Notice too that maximizing $H(p)$ is mathematically identical to minimizing
    $D_{\mathrm{KL}}(p \parallel \text{Uniform})$. <strong>Zero Lies caveat:</strong> MaxEnt
    only respects the constraints you explicitly feed it; if hidden physical forces or
    correlations act on the die, the true frequency distribution will diverge from $p^*$,
    which is precisely how Jaynes turns a mismatch into scientific discovery.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Jaynes&rsquo; MaxEnt loaded die ($\mu = 4.5$) &amp; multiplicity ratio (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ekl-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ekl-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ekl-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>faces &lt;- 1:6; mu &lt;- 4.5; N &lt;- 100
p_of &lt;- function(lam) { w &lt;- exp(-lam * faces); w / sum(w) }
lam  &lt;- uniroot(function(l) sum(faces * p_of(l)) - mu, c(-3, 3))$root
p_me &lt;- p_of(lam); p_rv &lt;- c(0, 0, 0.5, 0, 0, 0.5)   # same mean 4.5!
H_nat &lt;- function(p) -sum(ifelse(p &gt; 0, p * log(p), 0))
dH &lt;- H_nat(p_me) - H_nat(p_rv)
c(lam = round(lam, 4), mean = round(sum(faces * p_me), 4),
  H_me_bits = round(H_nat(p_me) / log(2), 3), log10_ratio = round(N * dH / log(10), 1))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ekl-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
faces, mu, N = np.arange(1, 7), 4.5, 100
p_of = lambda l: (w := np.exp(-l * faces)) / w.sum()
lo, hi = -3.0, 3.0
for _ in range(50):
    mid = 0.5 * (lo + hi)
    lo, hi = (mid, hi) if (faces @ p_of(mid)) &gt; mu else (lo, mid)
p_me, p_rv = p_of(0.5 * (lo + hi)), np.array([0, 0, 0.5, 0, 0, 0.5])
H_nat = lambda p: -np.sum(np.where(p &gt; 0, p * np.log(np.maximum(p, 1e-15)), 0.0))
print(f"lam={0.5*(lo+hi):.4f} H_me={H_nat(p_me)/np.log(2):.3f}b log10(W*/W)={N*(H_nat(p_me)-H_nat(p_rv))/np.log(10):.1f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      1. True data $P$ puts probability 0.10 on rare event $D$, while your model $Q$
      predicts $q_D = 0.01$ (and agrees closely on all other symbols). Why is forward
      $D_{\mathrm{KL}}(P \parallel Q)$ much larger than reverse $D_{\mathrm{KL}}(Q \parallel P)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because $D_{\mathrm{KL}}(Q \parallel P)$ can be negative, canceling out the mismatch on event $D$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Forward KL weights the huge log ratio $\log_2(p_D / q_D)$ by $p_D = 0.10$ (punishing missing mass harshly), whereas reverse KL weights the flip side by tiny $q_D = 0.01$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because Shannon entropy $H(P)$ is strictly smaller than cross-entropy $H(Q, P)$ only in the forward direction.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="a">
    <p class="quiz-q">
      2. A 6-sided die is known only to average $\mathbb{E}[X] = 4.5$ over many rolls.
      Why does Jaynes&rsquo; Maximum Entropy principle select the smooth Boltzmann ramp
      $p^*(k) \propto e^{-\lambda k}$ over putting 50/50 mass on faces 3 and 6?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Both match $\mathbb{E}[X] = 4.5$, but the Boltzmann ramp has far higher entropy and therefore realizes overwhelmingly more roll sequences ($e^{N \Delta H}$ times more) without adding unstated assumptions.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Putting 50/50 mass on faces 3 and 6 has a higher entropy, which would overfit the data.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because the single most probable roll sequence of length $N$ consists entirely of 6s, which lies inside the typical set.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
