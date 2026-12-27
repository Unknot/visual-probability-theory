<section class="prose">
  <h2><span class="sec-num">01</span>Hamming Noise Spheres &amp; Why Capacity Is a Hard Wall</h2>
  <p>
    In <a href="#/topic/noisy-channels-mutual-info">Noisy Channels &amp; Error-Correcting Codes</a>,
    we quoted Shannon&rsquo;s capacity $C = 1 - H_2(f)$ for a Binary Symmetric Channel with
    per-bit flip probability $f$. Why can&rsquo;t a clever engineer push the message rate $R$
    even slightly past $C$? David MacKay (<em>ITILA</em>, Ch.&nbsp;9&ndash;11) gives an
    unforgettable volume-packing proof: in blocklength $N$, there are $2^N$ possible binary
    strings. When you send any codeword, the noisy channel flips roughly $Nf$ bits, puffing
    a <strong>Hamming noise sphere</strong> around it holding about $2^{N H_2(f)}$ likely
    received strings.
  </p>
  <p>
    To decode without confusion, the spheres around all $2^{NR}$ chosen codewords must not
    overlap inside the $2^N$ ambient box&mdash;meaning
    $2^{NR} \cdot 2^{N H_2(f)} \le 2^N$, or simply $R + H_2(f) \le 1$. Switch between
    <strong>Below C (Clean)</strong>, <strong>Near Capacity</strong>, and
    <strong>Past C (Collision!)</strong> below to watch the noise bubbles puff and abruptly
    collide as $R$ crosses $1 - H_2(f)$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Hamming Noise Sphere Packing vs. Shannon Ceiling $C = 1 - H_2(f)$</span>
      <div class="viz-presets" role="group" aria-label="Sphere packing presets">
        <button type="button" class="pill sp-preset" data-preset="clean" aria-pressed="true">Below C (Clean)</button>
        <button type="button" class="pill sp-preset" data-preset="edge" aria-pressed="false">Near Capacity</button>
        <button type="button" class="pill sp-preset" data-preset="crash" aria-pressed="false">Past C (Collision!)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-spheres" class="viz-canvas" style="height: 335px;"
        aria-label="Two-panel sphere-packing visualization showing 2D schematic codeword centers surrounded by expanding noise spheres on the left, paired with the log-volume budget bar N(R + H2(f)) versus ambient ceiling N and capacity curve C(f) on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="noise-sphere"><span class="swatch" id="sw-sp-ok"></span>Non-overlapping noise spheres</span>
        <span class="legend-item" data-hl="rate-gap"><span class="swatch" id="sw-sp-col"></span>Colliding spheres ($R > C$)</span>
        <span class="legend-item" data-hl="ambient-space"><span class="swatch" id="sw-sp-amb"></span>Ambient ceiling $N$ bits</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="sp-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="rate-gap">
        <div class="control-label">
          <span>Message rate $R$ (bits/use)</span>
          <span class="control-val" id="val-sp-r">R = 0.38</span>
        </div>
        <input id="sl-sp-r" type="range" min="0.10" max="0.90" step="0.02" value="0.38" />
      </div>
      <div class="control-item" data-hl="noise-sphere">
        <div class="control-label">
          <span>Channel flip rate $f$</span>
          <span class="control-val" id="val-sp-f">f = 0.10</span>
        </div>
        <input id="sl-sp-f" type="range" min="0.02" max="0.28" step="0.01" value="0.10" />
      </div>
      <div class="control-item" data-hl="ambient-space">
        <div class="control-label">
          <span>Blocklength $N$</span>
          <span class="control-val" id="val-sp-n">N = 64</span>
        </div>
        <input id="sl-sp-n" type="range" min="16" max="256" step="16" value="64" />
      </div>
    </div>
    <div class="eq-bridge" id="sp-eq"></div>
  </div>

  $$\underbrace{2^{N R}}_{\text{codewords}} \cdot \underbrace{\hl{noise-sphere}{teal}{2^{N H_2(f)}}}_{\text{sphere volume}} \;\le\; \hl{ambient-space}{blue}{2^{N}} \quad\iff\quad \hl{rate-gap}{crimson}{R} \;\le\; 1 - H_2(f) = C$$

  <div class="aha-box">
    <span class="aha-label">Exponents Turn Gentle Nudges into Cliff Collisions</span>
    At flip rate $f = 0.10$, each noise ball swallows $H_2(0.10) = 0.469$ bits of
    exponent, leaving $C = \mathbf{0.531}$ bits/use of packing room. Push $R$ to just
    $0.62$ with blocklength $N = 64$, and the combined volume exponent hits
    $64 \times (0.62 + 0.469) = 69.7$ bits inside a $64$-bit box&mdash;meaning the noise
    balls must cram into <strong>$2^{5.7} \approx 52\times$ too little space!</strong>
    <strong>Zero Lies caveat:</strong> this flat 2D box is a geometric analogy whose disc
    areas scale with the exact Hamming volume ratio $2^{N(R + H_2(f) - 1)}$; in true
    $N$-dimensional binary space, spheres pack <em>even more thinly</em> on their outer
    shells, just like the soap bubbles in
    <a href="#/topic/sampling-high-dimensions">Monte Carlo in High Dimensions</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Hamming sphere-packing volume ratio &amp; BSC capacity (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="csp-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="csp-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="csp-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>H2 &lt;- function(f) ifelse(f &lt;= 0 | f &gt;= 1, 0, -f*log2(f) - (1-f)*log2(1-f))
N &lt;- 64; f &lt;- 0.10; C &lt;- 1 - H2(f)
pack &lt;- function(R) { gap &lt;- N * (R + H2(f) - 1)
  c(R = R, C = round(C, 4), log2_ratio = round(gap, 2), overcrowd = round(2^gap, 2)) }
rbind(below = pack(0.38), edge = pack(0.53), past = pack(0.62))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="csp-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
H2 = lambda f: 0.0 if f &lt;= 0 or f &gt;= 1 else -(f*math.log2(f) + (1-f)*math.log2(1-f))
N, f = 64, 0.10
C = 1 - H2(f)
for name, R in (("below", 0.38), ("edge", 0.53), ("past", 0.62)):
    gap = N * (R + H2(f) - 1)
    print(f"{name:5s} R={R:.2f} C={C:.4f} log2_ratio={gap:+.2f} ratio={2**gap:.2f}x")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Jaynes&rsquo; Entropy Concentration Theorem: Why MaxEnt Wins Nearly Every Sequence</h2>
  <p>
    In <a href="#/topic/entropy-kl-divergence">Entropy, Cross-Entropy &amp; KL Divergence</a>,
    you saw that Jaynes&rsquo; Maximum Entropy distribution $p^*$ beats any single rival on
    a loaded die. Wait: what about <em>all</em> the other empirical histograms $\hat{\mathbf{p}}$
    that satisfy the exact same constraint&mdash;could millions of slightly lower-entropy
    distributions band together and outnumber the MaxEnt peak?
  </p>
  <p>
    In 1979, E.&nbsp;T. Jaynes proved the stunning <strong>Entropy Concentration Theorem</strong>
    (<em>Probability Theory</em>, Ch.&nbsp;11): among all $N$-roll sequences sharing $k$
    linear constraints on an $m$-sided die, the entropy deficit in nats obeys
    $2N\bigl(H_{\mathrm{nat,max}} - H_{\mathrm{nat}}(\hat{\mathbf{p}})\bigr) \approx \chi^2_{m - k - 1}$.
    Below, we enumerate <em>every exact integer composition</em> of a 4-sided die
    ($m = 4, k = 1$ mean constraint $\mu = 3.0$, so $\mathrm{df} = 2$). Drag $N$ from
    <strong>12</strong> to <strong>160</strong> to watch 99.6% of all allowed sequences
    pile into a razor-thin spike within 0.05 bits of the ceiling $H_{\max} = 1.8523$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Exact Entropy Concentration &mdash; 4-Sided Die ($\mu = 3.0$)</span>
      <div class="viz-presets" role="group" aria-label="Sample size presets for entropy concentration">
        <button type="button" class="pill jc-preset" data-n="12" aria-pressed="false">Small (N=12)</button>
        <button type="button" class="pill jc-preset" data-n="48" aria-pressed="true">Medium (N=48)</button>
        <button type="button" class="pill jc-preset" data-n="160" aria-pressed="false">Razor Spike (N=160)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-jaynes-conc" class="viz-canvas" style="height: 335px;"
        aria-label="Two-panel Entropy Concentration visualization showing exact multiplicity mass across empirical entropy H on the left jamming against the MaxEnt ceiling H_max, paired with the rescaled deficit 2N(Hmax - H) matching the universal chi-squared df=2 curve on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="conc-spike"><span class="swatch" id="sw-jc-mass"></span>Exact sequence multiplicity mass</span>
        <span class="legend-item" data-hl="maxent-ceiling"><span class="swatch" id="sw-jc-max"></span>MaxEnt ceiling $H_{\max} = 1.852$ b</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="jc-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="conc-spike">
        <div class="control-label">
          <span>Number of rolls $N$ (exact enumeration)</span>
          <span class="control-val" id="val-jc-n">N = 48</span>
        </div>
        <input id="sl-jc-n" type="range" min="12" max="160" step="4" value="48" />
      </div>
      <div class="control-item" data-hl="maxent-ceiling">
        <div class="control-label">
          <span>Pinned mean $\mu = \mathbb{E}[X]$</span>
          <span class="control-val" id="val-jc-mu">&mu; = 3.00</span>
        </div>
        <input id="sl-jc-mu" type="range" min="1.75" max="3.50" step="0.25" value="3.00" />
      </div>
    </div>
    <div class="eq-bridge" id="jc-eq"></div>
  </div>

  $$2N\,\Bigl(\hl{maxent-ceiling}{amber}{H_{\mathrm{nat,max}}} - \hl{conc-spike}{teal}{H_{\mathrm{nat}}(\hat{\mathbf{p}})}\Bigr) \;\xrightarrow{\,N \to \infty\,}\; \chi^2_{m - k - 1}, \qquad \mathrm{df} = 4 - 1 - 1 = 2$$

  <div class="aha-box">
    <span class="aha-label">Not Just One Winner &mdash; Almost the Entire Universe Hugs $H_{\max}$</span>
    For our 4-sided die pinned to mean $\mu = 3.0$, exact enumeration shows how violently
    multiplicity concentrates: at $N = 12$, only <strong>20.7%</strong> of valid sequences
    land within $0.05$ bits of $H_{\max} = 1.8523$ (where the finite grid still lags the
    smooth $\chi^2_2$ approximation of $34.0\%$). By $N = 48$, that jumps to
    <strong>81.5%</strong> (matching $\chi^2_2$: $81.1\%$). By $N = 160$, a staggering
    <strong>99.6%</strong> of all constrained sequences crowd inside that razor-thin
    $0.05$-bit band right against the MaxEnt wall&mdash;meaning you can almost never observe
    a low-entropy distribution unless a hidden constraint is actively shaping the data!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact 4-sided die concentration vs. $\chi^2_2$ bound (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="csp-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="csp-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="csp-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>conc &lt;- function(N, mu = 3.0, dH = 0.05) {
  S &lt;- round(mu * N); f &lt;- 1:4
  lam &lt;- uniroot(function(l) { w &lt;- exp(-l*f); sum(f*w/sum(w)) - mu }, c(-5, 5))$root
  pme &lt;- exp(-lam*f); pme &lt;- pme / sum(pme); hmax &lt;- -sum(pme * log2(pme))
  hs &lt;- c(); lw &lt;- c()
  for (n1 in 0:N) for (n2 in 0:(N-n1)) { n4 &lt;- S - 3*N + 2*n1 + n2; n3 &lt;- N - n1 - n2 - n4
    if (n3 &gt;= 0 &amp;&amp; n4 &gt;= 0) { q &lt;- c(n1,n2,n3,n4)/N
      hs &lt;- c(hs, -sum(ifelse(q&gt;0, q*log2(q), 0))); lw &lt;- c(lw, lgamma(N+1)-sum(lgamma(c(n1,n2,n3,n4)+1))) } }
  pr &lt;- exp(lw - max(lw)); pr &lt;- pr / sum(pr)
  c(N = N, exact = round(sum(pr[hmax - hs &lt;= dH]), 4), chi2 = round(pchisq(2*N*log(2)*dH, 2), 4)) }
t(sapply(c(12, 48, 160), conc))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="csp-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
def conc(N, mu=3.0, dH=0.05):
    S = round(mu * N); lo, hi = -5.0, 5.0
    for _ in range(60):
        mid = 0.5*(lo+hi); ws = [math.exp(-mid*k) for k in range(1,5)]; m = sum(k*w for k,w in zip(range(1,5),ws))/sum(ws)
        lo, hi = (mid, hi) if m &gt; mu else (lo, mid)
    ws = [math.exp(-0.5*(lo+hi)*k) for k in range(1,5)]; pme = [w/sum(ws) for w in ws]
    hmax = -sum(p*math.log2(p) for p in pme); hs, lw = [], []
    for n1 in range(N+1):
        for n2 in range(N-n1+1):
            n4 = S - 3*N + 2*n1 + n2; n3 = N - n1 - n2 - n4
            if n3 &gt;= 0 and n4 &gt;= 0:
                hs.append(-sum((c/N)*math.log2(c/N) for c in (n1,n2,n3,n4) if c&gt;0))
                lw.append(math.lgamma(N+1) - sum(math.lgamma(c+1) for c in (n1,n2,n3,n4)))
    mw = max(lw); pr = [math.exp(w-mw) for w in lw]; tot = sum(pr)
    return N, round(sum(p for h,p in zip(hs,pr) if hmax-h&lt;=dH)/tot, 4), round(1 - math.exp(-N*math.log(2)*dH), 4)
print([conc(n) for n in (12, 48, 160)])</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Typical-Set Fans &amp; Shannon&rsquo;s Rate&ndash;Distortion Frontier</h2>
  <p>
    What if we flip Shannon&rsquo;s question around: instead of insisting on zero errors,
    how <em>few</em> bits per symbol do we need to compress a fair coin source if we allow a
    chosen bit-error distortion $D \in [0, 0.5]$? Notice the astonishing mirror symmetry:
    for a uniform binary source under Hamming bit-flip distortion, the optimal
    <strong>rate&ndash;distortion function</strong> is the exact same curve as BSC capacity:
    $R(D) = 1 - H_2(D)$!
  </p>
  <p>
    On the left panel below, each transmitted codeword fans into its noisy typical output
    band inside the $2^N$ output set (staying separable when $R < C$ and tangling once
    $R > C$). On the right panel, drag the allowed distortion $D$ to trace the minimum
    possible compression rate $R(D)$&mdash;from lossless $D = 0$ ($1.00$ bit/symbol) down
    to zero-rate random guessing at $D = 0.50$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Typical-Set Output Overlap &amp; Binary Rate&ndash;Distortion $R(D)$</span>
      <div class="viz-presets" role="group" aria-label="Rate-distortion presets">
        <button type="button" class="pill rd-preset" data-d="0.00" aria-pressed="false">Lossless (D=0)</button>
        <button type="button" class="pill rd-preset" data-d="0.11" aria-pressed="true">Half-Rate (D=0.11)</button>
        <button type="button" class="pill rd-preset" data-d="0.25" aria-pressed="false">3-to-1 Lossy (D=0.25)</button>
        <button type="button" class="pill rd-preset" data-d="0.50" aria-pressed="false">Coin Guess (D=0.50)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-rd-overlap" class="viz-canvas" style="height: 325px;"
        aria-label="Two-panel visualization showing bipartite typical-set fan connections from codewords to noisy output bands on the left, paired with Shannon's binary rate-distortion frontier R(D) = 1 - H2(D) separating achievable and impossible regions on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="typical-fan"><span class="swatch" id="sw-rd-fan"></span>Typical-set output fan $\sim 2^{N H_2(D)}$</span>
        <span class="legend-item" data-hl="rd-frontier"><span class="swatch" id="sw-rd-cur"></span>Rate&ndash;distortion limit $R(D) = 1 - H_2(D)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="rd-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="rd-frontier">
        <div class="control-label">
          <span>Allowed bit-error distortion $D$</span>
          <span class="control-val" id="val-rd-d">D = 0.11</span>
        </div>
        <input id="sl-rd-d" type="range" min="0.00" max="0.50" step="0.01" value="0.11" />
      </div>
      <div class="control-item" data-hl="typical-fan">
        <div class="control-label">
          <span>Chosen code rate $R$ (compare to $R(D)$)</span>
          <span class="control-val" id="val-rd-r">R = 0.50</span>
        </div>
        <input id="sl-rd-r" type="range" min="0.05" max="1.00" step="0.05" value="0.50" />
      </div>
    </div>
    <div class="eq-bridge" id="rd-eq"></div>
  </div>

  $$R(D) = \min_{\mathbb{E}[d(X,\hat{X})] \le D} I(X; \hat{X}) = \hl{rd-frontier}{blue}{1 - H_2(D)}, \qquad \text{cover } 2^N \text{ inputs by } \hl{typical-fan}{teal}{2^{N R(D)}} \text{ balls}$$

  <div class="aha-box">
    <span class="aha-label">A Tiny 11% Error Budget Cuts Storage in Half!</span>
    Look at <strong>Half-Rate (D=0.11)</strong>: permitting just 11% bit flips lets you
    throw away <strong>50% of every bit</strong> ($H_2(0.11) = 0.500$, so
    $R(0.11) = \mathbf{0.500}$ bits/symbol)! Allow 25% flips and you need only
    <strong>0.189 bits/symbol</strong>&mdash;nearly <strong>2&times; better</strong> than
    naive 3-bit majority compression (rate $1/3 = 0.333$, distortion $0.25$, marked right
    above the curve!). Notice the exact duality between Sections 01 and 03: channel coding
    <em>packs</em> disjoint noise balls inside $2^N$; lossy compression <em>covers</em> all
    of $2^N$ with overlapping distortion balls.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Binary rate&ndash;distortion $R(D)$ vs. 3-bit majority lossy code (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="csp-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="csp-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="csp-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>H2 &lt;- function(d) ifelse(d &lt;= 0 | d &gt;= 1, 0, -d*log2(d) - (1-d)*log2(1-d))
D &lt;- c(0, 0.05, 0.11, 0.25, 0.50)
out &lt;- data.frame(D = D, R_min = round(1 - H2(D), 4), saving_pct = round(100 * H2(D), 1))
print(out, row.names = FALSE)
# Naive 3-bit majority sends 1 bit per 3 (R=0.333) with exact flip error 2/8 = 0.25
cat("Majority(3): R =", round(1/3, 4), "vs Shannon R(0.25) =", round(1 - H2(0.25), 4), "\n")</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="csp-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
H2 = lambda d: 0.0 if d &lt;= 0 or d &gt;= 1 else -(d*math.log2(d) + (1-d)*math.log2(1-d))
for d in (0.0, 0.05, 0.11, 0.25, 0.50):
    print(f"D={d:.2f}  R(D)={1-H2(d):.4f}  saving={100*H2(d):.1f}%")
print(f"Majority(3): R={1/3:.4f} vs Shannon R(0.25)={1-H2(0.25):.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="csp-q1" data-answer="a">
    <p class="quiz-q">
      1. Over a Binary Symmetric Channel with flip rate $f = 0.10$ ($H_2(0.10) = 0.469$),
      you try to pack codewords of length $N = 64$ at message rate $R = 0.62$ bits/use.
      What happens to the total volume of the Hamming noise spheres?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Total sphere volume hits $2^{64(0.62+0.469)} \approx 2^{69.7}$, overflowing the $2^{64}$ space by over $50\times$ and forcing collisions.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It stays below $2^{64}$ because $R = 0.62 < 1$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Each noise sphere shrinks automatically as $R$ rises, keeping decoding error near zero.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="csp-q2" data-answer="c">
    <p class="quiz-q">
      2. On a 4-sided die constrained to mean $\mu = 3.0$, you increase roll count $N$ from
      $12$ to $160$. What does Jaynes&rsquo; Entropy Concentration Theorem predict about all
      allowed empirical histograms?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        They spread uniformly from $H = 0$ up to $H_{\max}$ regardless of $N$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Their entropy drops toward $0$ because repeated rolls become deterministic.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        They pile into a razor-thin spike next to $H_{\max}$, with $2N(H_{\mathrm{nat,max}} - H_{\mathrm{nat}}(\hat{\mathbf{p}})) \sim \chi^2_2$ ($99.6\%$ within $0.05$ bits at $N = 160$).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="csp-q3" data-answer="b">
    <p class="quiz-q">
      3. Comparing naive 3-bit majority lossy compression ($R = 1/3$, distortion $D = 0.25$)
      against Shannon&rsquo;s binary rate&ndash;distortion curve $R(D) = 1 - H_2(D)$, which
      statement is true?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        3-bit majority beats Shannon&rsquo;s bound because $0.333 < 0.500$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Shannon allows compressing down to $R(0.25) = 0.189$ bits/symbol at the same 25% error rate, so naive 3-bit majority spends nearly twice the minimum bits.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Lossy compression is impossible whenever $D > 0$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
