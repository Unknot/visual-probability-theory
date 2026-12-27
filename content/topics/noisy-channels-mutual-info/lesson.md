<section class="prose">
  <h2><span class="sec-num">01</span>The Parity-Circle Safety Net: Hamming (7,4)</h2>
  <p>
    Every message sent across a real wire, disk, or radio link faces random bit flips.
    Sending each bit three times (a <em>repetition code</em> $R_3$) catches single flips,
    but wastes two-thirds of your pipe. In David MacKay&rsquo;s
    <em>Information Theory, Inference, and Learning Algorithms</em> (Ch.&nbsp;1), there is a
    far cleverer geometry: weave three overlapping <strong>parity circles</strong>&mdash;A,
    B, and C&mdash;around <strong>four data bits</strong> $(s_1, s_2, s_3, s_4)$ and add
    <strong>three parity bits</strong> $(t_1, t_2, t_3)$ in the outer crescents so every
    circle holds an <em>even</em> number of 1s.
  </p>
  <p>
    Click any bit inside the diagram below to corrupt it across the noisy channel (or switch
    to <strong>Edit Data</strong> to change the source message $s_1\ldots s_4$). Watch the
    violated parity circles glow crimson: their <em>exact overlap</em> pins down a single
    flip with surgical precision. Then press <strong>Flip 2 Bits</strong> to watch the
    safety net fail honestly when two errors collide!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">MacKay&rsquo;s Hamming (7,4) Venn Parity-Check Machine</span>
      <div class="viz-presets" role="group" aria-label="Hamming interaction modes and channel actions">
        <button type="button" class="pill nc1-mode" data-mode="flip" aria-pressed="true">Flip Mode</button>
        <button type="button" class="pill nc1-mode" data-mode="edit" aria-pressed="false">Edit Data</button>
        <button type="button" class="pill nc1-act" data-act="flip1">Flip 1 Bit</button>
        <button type="button" class="pill nc1-act" data-act="flip2">Flip 2 Bits</button>
        <button type="button" class="pill nc1-act" data-act="repair">Auto-Repair</button>
        <button type="button" class="pill nc1-act" data-act="newmsg">New Message</button>
        <button type="button" class="pill nc1-act" data-act="reset">Reset Flips</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-nc-hamming" class="viz-canvas" style="height: 360px;"
        aria-label="Interactive two-panel Hamming (7,4) visualization showing MacKay's three overlapping parity circles A, B, and C with clickable data bits s1 to s4 and parity bits t1 to t3 on the left, paired with a parity syndrome ledger and sent-received-repaired codeword strip on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-nc1-ok"></span>Satisfied parity circle (even)</span>
        <span class="legend-item" data-hl="syndrome-vector"><span class="swatch" id="sw-nc1-err"></span>Violated circle / flipped bit</span>
        <span class="legend-item" data-hl="min-distance"><span class="swatch" id="sw-nc1-fix"></span>Decoder target reticle</span>
        <span class="legend-item"><span class="swatch" id="sw-nc1-data"></span>Data bits ($s_1\ldots s_4$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="nc1-readout"></div>
    </div>
    <div class="eq-bridge" id="nc1-eq"></div>
  </div>

  $$\hl{syndrome-vector}{crimson}{\mathbf{z}} = H\mathbf{r} \pmod{2}, \qquad \hl{min-distance}{gold}{d_{\min} = 3}, \qquad R = \frac{4}{7} \approx 0.571$$

  <div class="aha-box">
    <span class="aha-label">One Check, Seven Unique Addresses</span>
    Each of the 7 bit positions occupies a unique non-empty slice of the three circles:
    $t_1, t_2, t_3$ sit in one circle each; $s_1, s_2, s_4$ sit in pairs; and $s_3$ sits in
    all three at the dead center. Flipping $s_1$ breaks <strong>A</strong> and
    <strong>C</strong> while leaving <strong>B</strong> even, producing syndrome
    $\mathbf{z} = (1, 0, 1)$&mdash;an unmistakable fingerprint pointing right back to $s_1$.
    Over a noisy channel with per-bit flip rate $f = 0.05$, sending 4 bare bits leaves an
    18.6% chance that a block arrives damaged; wrapping them in Hamming (7,4) slashes the
    block error probability to <strong>4.4%</strong> (over 4&times; safer!).
    <strong>Zero Lies caveat:</strong> Hamming (7,4) has minimum distance $d_{\min} = 3$, so
    it repairs <em>at most one</em> flip per block. Click <strong>Flip 2 Bits</strong>
    ($s_1$ and $s_2$): their combined syndrome $(1,0,1)\oplus(1,1,0)=(0,1,1)$ points to
    <strong>$s_4$</strong>! The nearest-neighbor decoder dutifully &ldquo;repairs&rdquo;
    $s_4$, turning 2 errors into <strong>3 errors</strong>. Above $f \approx 0.21$
    (at $f = 0.25$, decoded bit error is 26.2% vs. 25.0% uncoded), this miscorrection
    makes Hamming (7,4) strictly <em>worse</em> than sending raw bits!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Hamming (7,4) single-flip repair vs. double-flip miscorrection (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="nc-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="nc-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="nc-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>H &lt;- matrix(c(1,1,1,0,1,0,0, 0,1,1,1,0,1,0, 1,0,1,1,0,0,1), 3, 7, byrow = TRUE)
s &lt;- c(1, 0, 1, 1)
tx &lt;- c(s, (s[1]+s[2]+s[3])%%2, (s[2]+s[3]+s[4])%%2, (s[1]+s[3]+s[4])%%2)
dec &lt;- function(r) { z &lt;- as.vector(H %*% r) %% 2
  if (any(z != 0)) { k &lt;- which(colSums(H == z) == 3); r[k] &lt;- 1 - r[k] }; r }
r1 &lt;- tx; r1[1] &lt;- 1 - r1[1]; r2 &lt;- tx; r2[c(1,2)] &lt;- 1 - r2[c(1,2)]
f &lt;- 0.05; blk_unc &lt;- 1 - (1 - f)^4; blk_ham &lt;- 1 - (1 - f)^7 - 7*f*(1 - f)^6
c(err1 = sum(dec(r1) != tx), err2 = sum(dec(r2) != tx),
  unc = round(blk_unc, 4), ham = round(blk_ham, 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="nc-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
H = np.array([[1,1,1,0,1,0,0], [0,1,1,1,0,1,0], [1,0,1,1,0,0,1]])
s = np.array([1, 0, 1, 1])
tx = np.concatenate([s, [s[[0,1,2]].sum()%2, s[[1,2,3]].sum()%2, s[[0,2,3]].sum()%2]])
def dec(r):
    r, z = r.copy(), (H @ r) % 2
    if z.any(): r[np.where((H.T == z).all(axis=1))[0][0]] ^= 1
    return r
r1, r2 = tx.copy(), tx.copy(); r1[0] ^= 1; r2[[0, 1]] ^= 1; f = 0.05
print(f"err1={(dec(r1)!=tx).sum()} err2={(dec(r2)!=tx).sum()} unc={1-(1-f)**4:.4f} ham={1-(1-f)**7-7*f*(1-f)**6:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>The Noisy Pipe: Binary Symmetric Channels &amp; Shannon&rsquo;s Ceiling</h2>
  <p>
    Building directly on <a href="#/topic/entropy-kl-divergence">Entropy, Cross-Entropy &amp; KL Divergence</a>,
    picture a single bit traveling through a <strong>Binary Symmetric Channel (BSC)</strong>:
    with probability $1 - f$ it arrives intact along a straight wire, and with flip
    probability $f$ it crosses over into its opposite. Every time you receive $Y$, your
    remaining uncertainty about $X$ is the binary entropy of the noise,
    $H(X \mid Y) = H_2(f)$.
  </p>
  <p>
    The surviving signal per channel use is the <strong>mutual information</strong>
    $I(X; Y) = H(Y) - H_2(f)$. Drag the flip rate $f$ and the input bias
    $p_1 = \mathbb{P}(X = 1)$ below. Notice how biasing the input pulls $I(X; Y)$ below
    <strong>Shannon&rsquo;s channel capacity</strong> $C_{\mathrm{BSC}}(f) = 1 - H_2(f)$,
    and compare the horizontal rate lines for <strong>Hamming (7,4)</strong> ($4/7$) and
    <strong>Repetition $R_3$</strong> ($1/3$) against the curved ceiling:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Binary Symmetric Channel Pipe &amp; Capacity Curve</span>
      <div class="viz-presets" role="group" aria-label="BSC channel presets">
        <button type="button" class="pill nc2-preset" data-f="0.02" data-p1="0.50" aria-pressed="false">Clean (f=0.02)</button>
        <button type="button" class="pill nc2-preset" data-f="0.09" data-p1="0.50" aria-pressed="false">Hamming Limit (f=0.09)</button>
        <button type="button" class="pill nc2-preset" data-f="0.10" data-p1="0.50" aria-pressed="true">Typical (f=0.10)</button>
        <button type="button" class="pill nc2-preset" data-f="0.50" data-p1="0.50" aria-pressed="false">Pure Static (f=0.50)</button>
        <button type="button" class="pill nc2-preset" data-f="0.10" data-p1="0.15" aria-pressed="false">Biased Input (p&#8321;=0.15)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-nc-bsc" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel Binary Symmetric Channel visualization showing input-output crossover wires scaled by probability flow and a stacked entropy bar on the left, paired with Shannon capacity C(f) = 1 - H2(f), current mutual information I(X;Y), and Hamming (7,4) and repetition R3 rate lines on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="bsc-capacity"><span class="swatch" id="sw-nc2-cap"></span>Shannon capacity $C_{\mathrm{BSC}}(f)$</span>
        <span class="legend-item" data-hl="bsc-mutual-info"><span class="swatch" id="sw-nc2-mi"></span>Active $I(X; Y)$ (depends on $p_1$)</span>
        <span class="legend-item" data-hl="noise-entropy"><span class="swatch" id="sw-nc2-noise"></span>Noise crossover / lost $H(X \mid Y)$</span>
        <span class="legend-item"><span class="swatch" id="sw-nc2-rate"></span>Code rates ($4/7$ and $1/3$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="nc2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="noise-entropy">
        <div class="control-label">
          <span>Channel flip rate $f$</span>
          <span class="control-val" id="val-nc2-f">0.10</span>
        </div>
        <input id="sl-nc2-f" type="range" min="0.00" max="0.50" step="0.01" value="0.10" />
      </div>
      <div class="control-item" data-hl="bsc-mutual-info">
        <div class="control-label">
          <span>Input bias $p_1 = \mathbb{P}(X = 1)$</span>
          <span class="control-val" id="val-nc2-p1">0.50</span>
        </div>
        <input id="sl-nc2-p1" type="range" min="0.02" max="0.98" step="0.01" value="0.50" />
      </div>
    </div>
    <div class="eq-bridge" id="nc2-eq"></div>
  </div>

  $$\hl{bsc-mutual-info}{teal}{I(X; Y)} = H(X) - H(X \mid Y) = H(Y) - \hl{noise-entropy}{amber}{H_2(f)} \;\le\; \hl{bsc-capacity}{blue}{C_{\mathrm{BSC}}(f)} = 1 - H_2(f)$$

  <div class="aha-box">
    <span class="aha-label">Capacity Is a Hard Cliff, Not a Guideline</span>
    Even with a moderate 10% flip rate ($f = 0.10$), binary noise eats $H_2(0.10) = 0.469$
    bits out of every bit you transmit, capping the channel at
    <strong>$C = 0.531$ bits/use</strong>. Switch to <strong>Biased Input</strong>
    ($p_1 = 0.15$): sending mostly zeros shrinks $H(X)$ to 0.610 bits and drops mutual
    information to just <strong>0.291 bits/use</strong>&mdash;wasting 0.240 bits of free
    capacity on every wire tick! Meanwhile, Hamming (7,4) runs at rate $R = 4/7 \approx 0.571$,
    which crosses Shannon&rsquo;s ceiling at <strong>$f = 0.0876$</strong>; repetition $R_3$
    ($R = 1/3 \approx 0.333$) crosses at <strong>$f = 0.1740$</strong>. Above those
    crossovers, <em>no</em> error-correcting code of that rate&mdash;not even one designed
    by aliens with infinite compute&mdash;can keep errors vanishingly small.
    <strong>Zero Lies caveat:</strong> Shannon&rsquo;s theorem promises arbitrarily reliable
    communication for any rate $R < C$, <em>not</em> with tiny 7-bit blocks! At
    $f = 0.05$, $C = 0.714 > 4/7$, yet Hamming (7,4) still drops 4.4% of blocks. Approaching
    Shannon&rsquo;s cliff takes long block lengths and modern message-passing codes, previewed
    in <a href="#/topic/factor-graphs-belief-propagation">Factor Graphs &amp; Belief Propagation</a>.
    (Also note the symmetry: $f = 1.0$ flips <em>every</em> bit deterministically, restoring
    $C = 1$ simply by relabeling 0&harr;1.)
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; BSC capacity, biased mutual information &amp; rate ceilings (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="nc-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="nc-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="nc-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>H2 &lt;- function(p) ifelse(p &lt;= 0 | p &gt;= 1, 0, -p*log2(p) - (1-p)*log2(1-p))
f &lt;- 0.10; p1 &lt;- 0.15; q1 &lt;- p1*(1 - f) + (1 - p1)*f
C_bsc &lt;- 1 - H2(f); I_bias &lt;- H2(q1) - H2(f)
f_ham &lt;- uniroot(function(x) 1 - H2(x) - 4/7, c(1e-4, 0.49))$root
f_rep &lt;- uniroot(function(x) 1 - H2(x) - 1/3, c(1e-4, 0.49))$root
c(C_f10 = round(C_bsc, 4), I_p15 = round(I_bias, 4),
  f_ham = round(f_ham, 4), f_rep = round(f_rep, 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="nc-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
H2 = lambda p: 0.0 if p &lt;= 0 or p &gt;= 1 else -(p*np.log2(p) + (1-p)*np.log2(1-p))
f, p1 = 0.10, 0.15; q1 = p1*(1 - f) + (1 - p1)*f
grid = np.linspace(1e-4, 0.499, 50000); cap = np.array([1 - H2(x) for x in grid])
f_ham = grid[np.argmin(np.abs(cap - 4/7))]
f_rep = grid[np.argmin(np.abs(cap - 1/3))]
print(f"C_f10={1-H2(f):.4f} I_p15={H2(q1)-H2(f):.4f} f_ham={f_ham:.4f} f_rep={f_rep:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Joint Tables &amp; Information Venn: $I(X; Y) = D_{\mathrm{KL}}(P_{XY} \parallel P_X P_Y)$</h2>
  <p>
    In <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>,
    two variables were independent when their joint table factored cleanly as a flat product:
    $p(x, y) = p(x)\,p(y)$. Mutual information measures <em>how many bits of surprise</em>
    separate the true joint distribution $P_{XY}$ from that independent product&mdash;it is
    literally the KL divergence $D_{\mathrm{KL}}(P_{XY} \parallel P_X P_Y)$!
  </p>
  <p>
    Click any cell in the joint matrix on the left to boost its probability mass, or drag the
    <strong>Independence Mix $\alpha$</strong> slider to smoothly blend the active table toward
    $P_X P_Y$ while keeping both marginals <em>completely frozen</em>. Watch the two entropy
    circles on the right glide apart until they barely kiss at $I(X; Y) = 0$&mdash;then click
    <strong>Symmetric XOR (r=0)</strong> to see a jaw-dropping counterexample to linear correlation:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Joint Matrix $P_{XY}$ &amp; Information Venn Explorer</span>
      <div class="viz-presets" role="group" aria-label="Joint distribution presets">
        <button type="button" class="pill nc3-preset" data-preset="noisy" aria-pressed="true">Noisy Copy (2&times;2)</button>
        <button type="button" class="pill nc3-preset" data-preset="indep" aria-pressed="false">Independent (2&times;2)</button>
        <button type="button" class="pill nc3-preset" data-preset="perm" aria-pressed="false">Deterministic Perm. (3&times;3)</button>
        <button type="button" class="pill nc3-preset" data-preset="xor" aria-pressed="false">Symmetric XOR (r=0)</button>
        <button type="button" class="pill nc3-act" id="btn-nc3-reset">Reset Cells</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-nc-venn" class="viz-canvas" style="height: 355px;"
        aria-label="Two-panel mutual information visualization showing a clickable 2x2 or 3x3 joint probability matrix with marginal sums on the left, paired with two dynamically overlapping entropy circles for H(X), H(Y), conditional entropies H(X|Y) and H(Y|X), and mutual information I(X;Y) plus a stacked decomposition bar on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-nc3-hx"></span>$H(X \mid Y)$ (X alone)</span>
        <span class="legend-item" data-hl="kl-mutual-info"><span class="swatch" id="sw-nc3-mi"></span>$I(X; Y)$ (shared bits)</span>
        <span class="legend-item"><span class="swatch" id="sw-nc3-hy"></span>$H(Y \mid X)$ (Y alone)</span>
        <span class="legend-item" data-hl="pmi-surprise"><span class="swatch" id="sw-nc3-neg"></span>Negative PMI cell ($p < p_x p_y$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="nc3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="kl-mutual-info">
        <div class="control-label">
          <span>Independence Mix $\alpha$ (blend toward $P_X P_Y$)</span>
          <span class="control-val" id="val-nc3-alpha">0.00</span>
        </div>
        <input id="sl-nc3-alpha" type="range" min="0.00" max="1.00" step="0.02" value="0.00" />
      </div>
    </div>
    <div class="eq-bridge" id="nc3-eq"></div>
  </div>

  $$I(X; Y) = \hl{kl-mutual-info}{teal}{D_{\mathrm{KL}}(P_{XY} \parallel P_X P_Y)} = \sum_{x, y} p(x, y)\,\hl{pmi-surprise}{crimson}{\log_2 \frac{p(x, y)}{p(x)\,p(y)}} \;\ge\; 0$$

  <div class="aha-box">
    <span class="aha-label">Zero Mutual Information Truly Means Independence</span>
    Because KL divergence is zero if and only if the two distributions match everywhere,
    $I(X; Y) = 0 \iff X \perp\!\!\!\perp Y$&mdash;no loopholes! Contrast that with linear
    Pearson correlation, foreshadowed in
    <a href="#/topic/covariance-and-correlation">Covariance &amp; Correlation as Shadow Geometry</a>.
    Click <strong>Symmetric XOR (r=0)</strong>: mass sits equally on the four diamond
    cells $\{(-1,0),(0,-1),(0,1),(1,0)\}$ obeying $|X| + |Y| = 1$. Its marginals are
    symmetric around zero so linear correlation is <strong>$r = 0.000$</strong>, yet
    learning $X = 0$ forces $Y \in \{-1, +1\}$ while learning $X = \pm 1$ guarantees
    $Y = 0$&mdash;unlocking a full <strong>$I(X; Y) = 1.000$ bit</strong> of nonlinear
    dependence! Notice also that dragging $\alpha$ from 0 to 0.5 freezes both marginals
    ($H(X) = H(Y) = 1.500$) while pulling the Venn circles apart to $I = 0.189$ bits.
    <strong>Zero Lies caveat:</strong> On finite data, plugging raw empirical counts into
    $I(X; Y)$ suffers a systematic <em>positive bias</em> (approximately
    $\frac{(|\mathcal{X}|-1)(|\mathcal{Y}|-1)}{2n\ln 2}$ bits): random sampling noise makes
    truly independent columns appear slightly dependent unless corrected.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Mutual information = KL(P_XY || P_X P_Y) vs. Pearson r (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="nc-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="nc-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="nc-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>mi &lt;- function(P, v = c(-1, 0, 1)) {
  px &lt;- rowSums(P); py &lt;- colSums(P); Q &lt;- outer(px, py)
  I &lt;- sum(P[P &gt; 0] * log2(P[P &gt; 0] / Q[P &gt; 0]))
  mx &lt;- sum(px*v); my &lt;- sum(py*v)
  r &lt;- sum(P * outer(v - mx, v - my)) / sqrt(sum(px*(v-mx)^2) * sum(py*(v-my)^2))
  c(I = round(I, 4), r = round(r, 4)) }
P_copy &lt;- matrix(c(0.45,0.05, 0.05,0.45), 2, 2); P_xor &lt;- matrix(c(0,.25,0, .25,0,.25, 0,.25,0), 3, 3)
rbind(noisy_copy = mi(P_copy, c(0, 1)), diamond_xor = mi(P_xor))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="nc-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
def mi(P, v=np.array([-1, 0, 1])):
    px, py = P.sum(axis=1), P.sum(axis=0); Q, m = np.outer(px, py), P &gt; 0
    I = float(np.sum(P[m] * np.log2(P[m] / Q[m])))
    mx, my = px @ v, py @ v
    r = float(np.sum(P * np.outer(v - mx, v - my)) / np.sqrt((px @ (v-mx)**2) * (py @ (v-my)**2)))
    return round(I, 4), round(r, 4)
print("noisy_copy:", mi(np.array([[0.45,0.05],[0.05,0.45]]), np.array([0,1])))
print("diamond_xor:", mi(np.array([[0,0.25,0],[0.25,0,0.25],[0,0.25,0]])))</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="nc-q1" data-answer="b">
    <p class="quiz-q">
      1. In MacKay&rsquo;s 3-circle Hamming (7,4) code, you send a valid codeword and two
      bits&mdash;$s_1$ and $s_2$&mdash;both get flipped by the channel. What does the
      single-error nearest-neighbor decoder do?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It detects that all three circles are even and outputs the original codeword untouched.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Their syndromes add to $\mathbf{z} = (0, 1, 1)$, so it mistakenly flips $s_4$ and produces 3 bit errors instead of 2.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It repairs both $s_1$ and $s_2$ simultaneously because $d_{\min} = 3$ corrects up to 3 bit flips.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="nc-q2" data-answer="c">
    <p class="quiz-q">
      2. A Binary Symmetric Channel has flip rate $f = 0.10$ (so $C_{\mathrm{BSC}} = 0.531$
      bits/use). If a transmitter sends biased bits with $p_1 = \mathbb{P}(X = 1) = 0.15$
      instead of fair coins $p_1 = 0.50$, what happens to the mutual information $I(X; Y)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It rises above 0.531 bits/use because fewer 1s means fewer crossovers can happen.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It stays fixed at 0.531 bits/use because channel capacity depends only on $f$, never on input bias.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It drops from 0.531 to 0.291 bits/use because the noise $H_2(0.10) = 0.469$ stays the same while output entropy $H(Y)$ shrinks.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="nc-q3" data-answer="a">
    <p class="quiz-q">
      3. In the 3&times;3 <strong>Symmetric XOR</strong> table ($|X| + |Y| = 1$ with equal
      probability $1/4$ on each diamond cell), linear Pearson correlation is $r = 0.000$.
      What is the mutual information $I(X; Y)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        $I(X; Y) = 1.000$ bit, because knowing whether $X = 0$ immediately narrows $Y$ from three values to one or two.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $I(X; Y) = 0.000$ bits, because zero correlation always guarantees statistical independence.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $I(X; Y) = -1.000$ bits, because the off-diagonal cells carry negative association.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
