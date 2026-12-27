<section class="prose">
  <h2><span class="sec-num">01</span>Integer-Bit Trees vs. Continuous Rulers: Huffman &amp; Arithmetic Coding</h2>
  <p>
    In <a href="#/topic/entropy-kl-divergence">Entropy, Cross-Entropy &amp; KL Divergence</a>,
    we met Shannon&rsquo;s lower bound: no lossless code can beat the average surprise
    $H(p) = -\sum_i p_i \log_2 p_i$ bits per symbol. Yet real-world
    <strong>symbol codes</strong> like David Huffman&rsquo;s classic binary tree must assign
    every letter a whole-number length $\ell_i \in \{1, 2, 3, \dots\}$ bits&mdash;you cannot
    hang a leaf at depth $0.18$!
  </p>
  <p>
    On a skewed source where one symbol <code>A</code> dominates, Huffman wastes nearly a
    full bit on every single <code>A</code>. <strong>Arithmetic coding</strong> escapes the
    integer wall by folding the entire message stream into one nested sub-interval inside
    $[0, 1]$, spending fractional bits per symbol and flushing only once at the end. Switch
    between <strong>Skewed</strong>, <strong>Extreme (88% A)</strong>, and
    <strong>Dyadic (Exact)</strong> below, or press <strong>10-A Burst</strong> to watch
    Huffman pay 10 whole bits while arithmetic coding slips right beside the entropy floor:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Huffman Binary Tree vs. Continuous Arithmetic Interval</span>
      <div class="viz-presets" role="group" aria-label="Source distribution presets and stream controls">
        <button type="button" class="pill ha-preset" data-preset="skewed" aria-pressed="true">Skewed (72% A)</button>
        <button type="button" class="pill ha-preset" data-preset="extreme" aria-pressed="false">Extreme (88% A)</button>
        <button type="button" class="pill ha-preset" data-preset="dyadic" aria-pressed="false">Dyadic (Exact)</button>
        <button type="button" class="pill ha-preset" data-preset="flat" aria-pressed="false">Flat (25% each)</button>
        <button type="button" class="pill ha-act" id="btn-ha-burst">10-A Burst</button>
        <button type="button" class="pill ha-act" id="btn-ha-draw">New Stream</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-huff-arith" class="viz-canvas" style="height: 335px;"
        aria-label="Two-panel compression comparison showing a live Huffman prefix-free binary tree built from symbol probabilities on the left, paired with a cumulative bit-length comparison of Huffman, arithmetic coding, and the Shannon entropy floor for the active symbol stream on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="huff-len"><span class="swatch" id="sw-ha-huff"></span>Huffman tree bits $\sum \ell(x_t)$</span>
        <span class="legend-item" data-hl="arith-width"><span class="swatch" id="sw-ha-arith"></span>Arithmetic bits $-\log_2 w_n$</span>
        <span class="legend-item" data-hl="shannon-floor"><span class="swatch" id="sw-ha-ent"></span>Entropy floor $n H(p)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ha-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="huff-len">
        <div class="control-label">
          <span>Dominant symbol weight $p_A$</span>
          <span class="control-val" id="val-ha-pa">0.72</span>
        </div>
        <input id="sl-ha-pa" type="range" min="0.25" max="0.92" step="0.01" value="0.72" />
      </div>
      <div class="control-item" data-hl="arith-width">
        <div class="control-label">
          <span>Stream length $n$ symbols</span>
          <span class="control-val" id="val-ha-n">n = 10</span>
        </div>
        <input id="sl-ha-n" type="range" min="4" max="20" step="1" value="10" />
      </div>
    </div>
    <div class="eq-bridge" id="ha-eq"></div>
  </div>

  $$\hl{shannon-floor}{teal}{H(p)} \;\le\; \hl{huff-len}{amber}{\mathbb{E}[\ell_{\mathrm{Huff}}]} \;<\; H(p) + 1, \qquad \hl{arith-width}{blue}{L_{\mathrm{arith}}(\mathbf{x}) \approx -\log_2 \prod_{t=1}^n p(x_t) = -\log_2 w_n}$$

  <div class="aha-box">
    <span class="aha-label">One Extra Integer Bit Hurts Most on Boring Streams</span>
    On <strong>Extreme (88% A)</strong>, the true Shannon entropy is just
    <strong>0.705 bits/symbol</strong>, yet Huffman cannot give <code>A</code> a code shorter
    than <strong>1 bit</strong> (codeword <code>0</code>). That pushes its average length to
    <strong>1.180 bits/symbol</strong>&mdash;a staggering <strong>+0.476 bits/symbol
    (67.5% overhead!)</strong> wasted purely on integer rounding. Click
    <strong>10-A Burst</strong>: Huffman still emits <strong>10 bits</strong>, while
    arithmetic coding shrinks $[0, 1]$ to width $0.88^{10} = 0.2785$ and needs only
    $-\log_2(0.2785) = \mathbf{1.84}$ bits (plus $\le 2$ framing bits shared across the
    whole message!). Switch to <strong>Dyadic (Exact)</strong> $(0.50, 0.25, 0.125, 0.125)$
    and the rounding tax vanishes to <strong>0.000 bits</strong> because every $-\log_2 p_i$
    is already an integer.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Huffman rounding tax vs. arithmetic coding width (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cha-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cha-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cha-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>lens &lt;- c(1, 2, 3, 3)  # optimal Huffman lengths for sorted 4-symbol sources
cases &lt;- list(skewed = c(0.72, 0.16, 0.08, 0.04),
              extreme = c(0.88, 0.06, 0.04, 0.02),
              dyadic = c(0.50, 0.25, 0.125, 0.125))
row &lt;- function(p) { H &lt;- -sum(p * log2(p)); L &lt;- sum(p * lens)
  c(H = round(H, 4), L_huff = round(L, 4), overhead = round(L - H, 4),
    ten_A_arith = round(-10 * log2(p[1]), 2)) }
t(sapply(cases, row))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cha-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
lens = [1, 2, 3, 3]  # optimal Huffman lengths for sorted 4-symbol sources
cases = {"skewed": [0.72, 0.16, 0.08, 0.04],
         "extreme": [0.88, 0.06, 0.04, 0.02],
         "dyadic": [0.50, 0.25, 0.125, 0.125]}
for name, p in cases.items():
    H = -sum(pi * math.log2(pi) for pi in p)
    L = sum(pi * li for pi, li in zip(p, lens))
    print(f"{name:7s} H={H:.4f} L_huff={L:.4f} overhead={L-H:.4f} 10A_arith={-10*math.log2(p[0]):.2f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>MacKay&rsquo;s Dasher: Predictive Zooming &amp; Cross-Entropy</h2>
  <p>
    Turn arithmetic coding into a writing machine! In <em>ITILA</em> (Ch.&nbsp;25), David
    MacKay inverted the coder to invent <strong>Dasher</strong>, an accessibility typing
    interface driven solely by pointing gestures (even eye gaze). Imagine every possible
    text arranged alphabetically down the vertical unit ruler $[0, 1]$, where each next
    letter&rsquo;s box height is its <strong>conditional probability</strong>
    $q(x_t \mid x_{t-1})$ from a language model.
  </p>
  <p>
    In real Dasher, common continuations (like <code>_</code> after <code>e</code>, or
    <code>e</code> after <code>t</code>) swell into wide, welcoming lanes while rare
    letters shrink into thin slivers. Click any colored band directly inside the zoom column
    below (or use the quick-type buttons) to steer deeper into $[0, 1]$, then flip from
    <strong>Matched Model</strong> to <strong>Mismatched Model</strong> to watch cross-entropy
    force you to zoom faster and burn extra bits per character:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Dasher Predictive Alphabet Zoom &mdash; Typing Costs Bits</span>
      <div class="viz-presets" role="group" aria-label="Dasher language model presets and controls">
        <button type="button" class="pill da-mode" data-mode="matched" aria-pressed="true">Matched Model</button>
        <button type="button" class="pill da-mode" data-mode="uniform" aria-pressed="false">Uniform Model</button>
        <button type="button" class="pill da-mode" data-mode="mismatch" aria-pressed="false">Mismatched Model</button>
        <button type="button" class="pill da-act" id="btn-da-demo">Type &ldquo;tea_&rdquo;</button>
        <button type="button" class="pill da-act" id="btn-da-undo">Undo</button>
        <button type="button" class="pill da-act" id="btn-da-reset">Clear</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-dasher" class="viz-canvas" style="height: 335px;"
        aria-label="Interactive Dasher zooming-alphabet canvas showing progressive vertical sub-intervals over a five-symbol alphabet e, t, a, o, and space, where clicking a letter zooms into its predictive slice and compares cumulative bits against matched entropy and mismatched cross-entropy"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="dasher-slice"><span class="swatch" id="sw-da-slice"></span>Active letter slice $q(x_t \mid x_{t-1})$</span>
        <span class="legend-item" data-hl="cross-ent-bits"><span class="swatch" id="sw-da-bits"></span>Total bits $-\sum \log_2 q(x_t \mid x_{t-1})$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="da-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Quick-click next symbol (or click canvas!)</span>
          <span class="control-val" id="val-da-str">&ldquo;te&rdquo;</span>
        </div>
        <div class="viz-presets" role="group" aria-label="Append letter to Dasher stream">
          <button type="button" class="pill da-key" data-ch="e">e</button>
          <button type="button" class="pill da-key" data-ch="t">t</button>
          <button type="button" class="pill da-key" data-ch="a">a</button>
          <button type="button" class="pill da-key" data-ch="o">o</button>
          <button type="button" class="pill da-key" data-ch="_">_ (space)</button>
        </div>
      </div>
    </div>
    <div class="eq-bridge" id="da-eq"></div>
  </div>

  $$\text{Bits spent} \;=\; \sum_{t=1}^{m} \left(\hl{cross-ent-bits}{crimson}{-\log_2 \hl{dasher-slice}{blue}{q(x_t \mid x_{t-1})}}\right) \;\approx\; m\,\bigl[H(P) + D_{\mathrm{KL}}(P \parallel Q)\bigr]$$

  <div class="aha-box">
    <span class="aha-label">Better Prediction Literally Widens Your Steering Target</span>
    When a language model predicts well, you spend less physical zooming motion&mdash;and
    fewer bits&mdash;to spell the exact same string! Click <strong>Type &ldquo;tea_&rdquo;</strong>
    under <strong>Matched Model</strong> and compare it directly against
    <strong>Uniform Model</strong> ($\log_2 5 = 2.32$ bits/char flat) and
    <strong>Mismatched Model</strong>: every surprise letter shrinks to a razor sliver,
    spiking its cost $-\log_2 q(x_t \mid x_{t-1})$. This is why modern large language models
    and <a href="#/topic/cross-entropy-softmax">Softmax &amp; Cross-Entropy Classifiers</a>
    are literally arithmetic compressors in disguise: lowering cross-entropy by 1 bit/char
    doubles the width of the true letter&rsquo;s lane.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Dasher cumulative zoom width &amp; cross-entropy bits/char (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cha-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cha-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cha-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>alph &lt;- c("e", "t", "a", "o", "_")
q_match &lt;- rbind(e = c(.10,.15,.15,.10,.50), t = c(.40,.08,.22,.20,.10),
                 a = c(.08,.32,.06,.04,.50), o = c(.10,.22,.08,.10,.50),
                 "_" = c(.22,.34,.20,.14,.10)); colnames(q_match) &lt;- alph
bits_for &lt;- function(word, Q) { ch &lt;- strsplit(paste0("_", word), "")[[1]]
  -sum(sapply(seq_len(nchar(word)), function(i) log2(Q[ch[i], ch[i+1]]))) }
c(matched = round(bits_for("tea_", q_match), 3),
  uniform = round(4 * log2(5), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cha-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
q_match = {"e": {"e":.10,"t":.15,"a":.15,"o":.10,"_":.50},
           "t": {"e":.40,"t":.08,"a":.22,"o":.20,"_":.10},
           "a": {"e":.08,"t":.32,"a":.06,"o":.04,"_":.50},
           "o": {"e":.10,"t":.22,"a":.08,"o":.10,"_":.50},
           "_": {"e":.22,"t":.34,"a":.20,"o":.14,"_":.10}}
seq = "_tea_"
b = -sum(math.log2(q_match[seq[i]][seq[i+1]]) for i in range(len(seq)-1))
print(f"matched={b:.3f} bits ({b/4:.3f}/ch)  uniform={4*math.log2(5):.3f} bits ({math.log2(5):.3f}/ch)")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Kraft&rsquo;s Inequality: Spending a Unit Binary Budget</h2>
  <p>
    How do we know whether a list of proposed integer codeword lengths
    $(\ell_1, \ell_2, \ell_3, \ell_4)$ can be wired into a <strong>prefix-free</strong> binary
    tree (where no codeword sits on the path to another)? Picture a unit shelf $[0, 1]$:
    every codeword of length $\ell_i$ claims a dyadic sub-interval of width
    $2^{-\ell_i}$ (length 1 takes half the shelf; length 2 takes a quarter; length 3 takes
    an eighth).
  </p>
  <p>
    <strong>Kraft&rsquo;s inequality</strong> states that a prefix-free binary code exists if
    and only if those blocks fit inside $[0, 1]$: $\sum_i 2^{-\ell_i} \le 1$. Drag the
    four length sliders below (or click <strong>Overbudget (Collision!)</strong>) to watch
    the blocks tile the shelf cleanly, leave slack, or spill past $1.0$ into an undecodable
    crash, while the right chart compares each assigned $\ell_i$ against the ideal fractional
    length $-\log_2 p_i$ from
    <a href="#/topic/likelihood-and-surprise">Likelihood &amp; Surprise</a>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Kraft Budget Ruler $\sum 2^{-\ell_i} \le 1$ &amp; Redundancy Bars</span>
      <div class="viz-presets" role="group" aria-label="Kraft codeword length presets">
        <button type="button" class="pill kr-preset" data-preset="opt" aria-pressed="true">Optimal (1,2,3,3)</button>
        <button type="button" class="pill kr-preset" data-preset="bal" aria-pressed="false">Balanced (2,2,2,2)</button>
        <button type="button" class="pill kr-preset" data-preset="slack" aria-pressed="false">Slack (1,3,3,4)</button>
        <button type="button" class="pill kr-preset" data-preset="over" aria-pressed="false">Overbudget (1,1,2,3)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-kraft" class="viz-canvas" style="height: 325px;"
        aria-label="Two-panel Kraft inequality visualization showing stacked dyadic blocks of width 2 to the minus ell_i filling the unit budget shelf [0, 1] on the left, paired with assigned integer code lengths versus ideal Shannon lengths -log2 p_i on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="kraft-budget"><span class="swatch" id="sw-kr-sum"></span>Kraft budget $\sum 2^{-\ell_i}$ vs. 1.0</span>
        <span class="legend-item" data-hl="redundancy-gap"><span class="swatch" id="sw-kr-red"></span>Redundancy $\ell_i - (-\log_2 p_i)$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="kr-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="kraft-budget">
        <div class="control-label">
          <span>Length $\ell_A$ ($p_A = 0.72$)</span>
          <span class="control-val" id="val-kr-l1">1 bit</span>
        </div>
        <input id="sl-kr-l1" type="range" min="1" max="5" step="1" value="1" />
      </div>
      <div class="control-item" data-hl="kraft-budget">
        <div class="control-label">
          <span>Length $\ell_B$ ($p_B = 0.16$)</span>
          <span class="control-val" id="val-kr-l2">2 bits</span>
        </div>
        <input id="sl-kr-l2" type="range" min="1" max="5" step="1" value="2" />
      </div>
      <div class="control-item" data-hl="kraft-budget">
        <div class="control-label">
          <span>Length $\ell_C$ ($p_C = 0.08$)</span>
          <span class="control-val" id="val-kr-l3">3 bits</span>
        </div>
        <input id="sl-kr-l3" type="range" min="1" max="5" step="1" value="3" />
      </div>
      <div class="control-item" data-hl="redundancy-gap">
        <div class="control-label">
          <span>Length $\ell_D$ ($p_D = 0.04$)</span>
          <span class="control-val" id="val-kr-l4">3 bits</span>
        </div>
        <input id="sl-kr-l4" type="range" min="1" max="5" step="1" value="3" />
      </div>
    </div>
    <div class="eq-bridge" id="kr-eq"></div>
  </div>

  $$\hl{kraft-budget}{teal}{K = \sum_{i=1}^{4} 2^{-\ell_i} \;\le\; 1}, \qquad \hl{redundancy-gap}{crimson}{R = \mathbb{E}[\ell] - H(p) = \sum_{i} p_i\,\bigl(\ell_i + \log_2 p_i\bigr)}$$

  <div class="aha-box">
    <span class="aha-label">Every Short Codeword Literally Costs Half the Tree</span>
    Giving symbol <code>A</code> a 1-bit code claims <strong>50% of the entire binary
    address space</strong> ($2^{-1} = 0.50$). Switch to <strong>Overbudget (1,1,2,3)</strong>
    and Kraft&rsquo;s sum hits $0.50 + 0.50 + 0.25 + 0.125 = \mathbf{1.375 > 1}$:
    there simply aren&rsquo;t enough leaf addresses left to avoid prefixes colliding!
    Conversely, <strong>Slack (1,3,3,4)</strong> sums to $0.8125 < 1$, leaving $0.1875$
    of the shelf empty&mdash;meaning you can always shorten at least one leaf (say <code>D</code>
    from 4 to 3 bits) for free. Optimal prefix codes spend the full budget $K = 1$ with
    lengths as close as integers allow to $-\log_2 p_i$, tying directly to the noiseless
    source-coding limit behind
    <a href="#/topic/noisy-channels-mutual-info">Noisy Channels &amp; Error-Correcting Codes</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact Kraft sum &amp; redundancy check (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cha-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cha-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cha-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>p &lt;- c(0.72, 0.16, 0.08, 0.04)
H &lt;- -sum(p * log2(p))
check &lt;- function(l) c(kraft = round(sum(2^-l), 4), valid = sum(2^-l) &lt;= 1,
                       E_len = round(sum(p * l), 4), red = round(sum(p * l) - H, 4))
rbind(optimal = check(c(1,2,3,3)), balanced = check(c(2,2,2,2)),
      slack = check(c(1,3,3,4)), over = check(c(1,1,2,3)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cha-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
p = [0.72, 0.16, 0.08, 0.04]
H = -sum(pi * math.log2(pi) for pi in p)
codes = {"optimal": [1,2,3,3], "balanced": [2,2,2,2], "slack": [1,3,3,4], "over": [1,1,2,3]}
for name, l in codes.items():
    k = sum(2**-li for li in l)
    el = sum(pi * li for pi, li in zip(p, l))
    print(f"{name:8s} kraft={k:.4f} valid={k<=1} E_len={el:.4f} red={el-H:.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="cha-q1" data-answer="b">
    <p class="quiz-q">
      1. A source outputs <code>A</code> with probability $0.88$ and three rare symbols
      $(0.06, 0.04, 0.02)$, giving entropy $H = 0.705$ bits/symbol. Why does single-symbol
      Huffman coding average $1.180$ bits/symbol instead of approaching $0.705$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because Huffman trees are not prefix-free and need separator commas between symbols.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because every leaf must have an integer bit depth $\ell_i \ge 1$, forcing <code>A</code> to spend 1 full bit instead of its ideal $-\log_2(0.88) = 0.184$ bits.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because Shannon&rsquo;s bound $H(p)$ only applies to uniform distributions.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="cha-q2" data-answer="c">
    <p class="quiz-q">
      2. In MacKay&rsquo;s Dasher interface, you type a 4-character string using a mismatched
      language model $Q$ instead of the true source model $P$. What changes visually?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The alphabet order reverses from Z to A, keeping total bits unchanged.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Intervals widen faster, saving bits whenever $D_{\mathrm{KL}}(P \parallel Q) > 0$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Surprising next letters get narrower lanes, shrinking the final interval faster and costing extra bits equal to $D_{\mathrm{KL}}(P \parallel Q)$ per character on average.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="cha-q3" data-answer="a">
    <p class="quiz-q">
      3. Can you construct a binary prefix-free code with codeword lengths $(1, 1, 2, 3)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        No&mdash;its Kraft sum is $2^{-1} + 2^{-1} + 2^{-2} + 2^{-3} = 1.375 > 1$, exceeding the unit address budget.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Yes&mdash;any length vector with at least one 3-bit codeword is prefix-free.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Yes, as long as the four symbol probabilities sum to $1$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
