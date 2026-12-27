<section class="prose">
  <h2><span class="sec-num">01</span>Sliding Stencil Across a Pixel Mosaic</h2>
  <p>
    In <a href="#/topic/convolution-and-clt">What Really Is a Convolution? (Dice to CLT)</a>,
    you stacked translucent probability stamps along a 1D line and watched their overlapping
    heights accumulate. Now rotate that exact mental model flat onto a 2D image grid: a
    grayscale image $I$ is a <strong>pixel mosaic</strong> of brightness numbers from $0$
    (dark) to $1$ (bright), and a $3\times 3$ kernel $K$ is a tiny <strong>weighted
    stencil</strong> you slide across every interior pixel.
  </p>
  <p>
    At each position $(i, j)$, line up the 9 stencil weights with the 9 pixels underneath,
    multiply element by element, and sum them into one signed activation value $O[i, j]$.
    (Following standard deep-learning convention, CNN <code>Conv2d</code> layers compute this
    <em>unflipped cross-correlation</em> $\sum_{u,v} I[i+u, j+v]\,K[u,v]$&mdash;we inspect
    the exact flip difference right after this stage.) Click or drag directly on the left
    mosaic to paint pixels, swap between the six classic kernels, hover or click any cell on
    the activation map, or press <strong>Play</strong> to watch the stencil sweep across the
    image:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Interactive 10&times;10 Pixel Mosaic &amp; 3&times;3 Stencil Scanner</span>
      <div class="viz-presets" role="group" aria-label="Image mosaic presets, kernel presets, and playback controls">
        <button type="button" class="pill cnn1-img" data-img="house" aria-pressed="true">Plus/House</button>
        <button type="button" class="pill cnn1-img" data-img="diag" aria-pressed="false">Diagonal Edge</button>
        <button type="button" class="pill cnn1-img" data-img="checker" aria-pressed="false">Checkerboard</button>
        <button type="button" class="pill cnn1-img" data-img="circle" aria-pressed="false">Circle</button>
        <button type="button" class="pill cnn1-ker" data-ker="box" aria-pressed="false">Box Blur</button>
        <button type="button" class="pill cnn1-ker" data-ker="gauss" aria-pressed="false">Gaussian Blur</button>
        <button type="button" class="pill cnn1-ker" data-ker="sobelH" aria-pressed="false">Horizontal Sobel</button>
        <button type="button" class="pill cnn1-ker" data-ker="sobelV" aria-pressed="true">Vertical Sobel</button>
        <button type="button" class="pill cnn1-ker" data-ker="sharpen" aria-pressed="false">Sharpen</button>
        <button type="button" class="pill cnn1-ker" data-ker="laplacian" aria-pressed="false">Laplacian</button>
        <button type="button" class="pill cnn1-act" data-act="step">Step +1</button>
        <button type="button" class="pill cnn1-play" id="btn-cnn1-play" aria-pressed="false">Play</button>
        <button type="button" class="pill cnn1-act" data-act="reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-cnn-stencil" class="viz-canvas" style="height: 365px;"
        aria-label="Three-panel spatial filtering diagram showing an editable 10 by 10 grayscale pixel mosaic with an active 3 by 3 stencil frame on the left, the 3 by 3 kernel weights and elementwise dot-product breakdown in the center, and the resulting 8 by 8 signed activation feature map on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-cnn1-pos"></span>Positive response ($O > 0$)</span>
        <span class="legend-item"><span class="swatch" id="sw-cnn1-neg"></span>Negative response ($O < 0$)</span>
        <span class="legend-item" data-hl="stencil-patch"><span class="swatch" id="sw-cnn1-box"></span>Active $3\times 3$ stencil</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="cnn1-readout"></div>
    </div>
    <div class="eq-bridge" id="cnn1-eq"></div>
  </div>

  $$\hl{activation-cell}{teal}{(I \star K)[i, j]} = \sum_{u=-1}^{1}\sum_{v=-1}^{1} \hl{stencil-patch}{amber}{I[i+u,\, j+v]\,K[u, v]}$$

  <div class="aha-box">
    <span class="aha-label">Same Stencil, Opposite Stories: Blur vs. Edge Detectors</span>
    Look at the sum of the 9 kernel weights. <strong>Box Blur</strong> and
    <strong>Gaussian Blur</strong> hold strictly positive weights summing to $1$, so they act
    as local weighted averages (smoothing the 10&times;10 <strong>Plus/House</strong> down to
    values between $0.111$ and $1.000$). <strong>Vertical Sobel</strong>,
    <strong>Horizontal Sobel</strong>, and <strong>Laplacian</strong> sum to $0$: flat bright
    or flat dark regions cancel straight to zero, while sharp transitions roar loudly! On
    <strong>Plus/House</strong>, Vertical Sobel ranges from $-3$ to $+3$ (peaking at $+3$ on
    bright-to-dark-to-bright rising edges and $-3$ on falling edges), while Horizontal Sobel
    ranges from $-4$ to $+4$ along the top and bottom walls. Notice also the shrinking border:
    with no padding, a $3\times 3$ stencil fits inside a $10\times 10$ mosaic in only
    $8\times 8 = 64$ valid positions. <strong>Zero Lies caveat:</strong> these six stencils
    are hand-crafted classics; in a trained CNN, the 9 weights (plus a learned scalar bias $b$)
    are <em>learned from data</em> via gradient descent, and a color RGB image uses a
    $3\times 3\times 3$ cube of $27$ weights per filter&mdash;not a flat $3\times 3$ grid.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; 2D unflipped cross-correlation on the 10&times;10 house mosaic (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cnn-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cnn-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cnn-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>I &lt;- matrix(c(0,0,0,0,1,1,0,0,0,0, 0,0,0,1,1,1,1,0,0,0, 0,0,1,1,1,1,1,1,0,0, 0,1,1,1,1,1,1,1,1,0,
  0,1,0,0,1,1,0,0,1,0, 0,1,0,0,1,1,0,0,1,0, 0,1,1,1,1,1,1,1,1,0, 0,1,0,0,0,0,0,0,1,0,
  0,1,0,0,0,0,0,0,1,0, 0,1,1,1,1,1,1,1,1,0), 10, 10, byrow = TRUE)
xcorr &lt;- function(M, K) { o &lt;- matrix(0, 8, 8)
  for (i in 1:8) for (j in 1:8) o[i, j] &lt;- sum(M[i:(i+2), j:(j+2)] * K); o }
sV &lt;- matrix(c(-1,0,1, -2,0,2, -1,0,1), 3, byrow = TRUE)
sH &lt;- matrix(c(-1,-2,-1, 0,0,0, 1,2,1), 3, byrow = TRUE)
oV &lt;- xcorr(I, sV); oH &lt;- xcorr(I, sH); oB &lt;- xcorr(I, matrix(1/9, 3, 3))
cat(sprintf("sV:[%d,%d] sH:[%d,%d] box:[%.3f,%.3f]\n", min(oV), max(oV), min(oH), max(oH), min(oB), max(oB)))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cnn-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
I = np.array([[0,0,0,0,1,1,0,0,0,0],[0,0,0,1,1,1,1,0,0,0],[0,0,1,1,1,1,1,1,0,0],[0,1,1,1,1,1,1,1,1,0],
  [0,1,0,0,1,1,0,0,1,0],[0,1,0,0,1,1,0,0,1,0],[0,1,1,1,1,1,1,1,1,0],[0,1,0,0,0,0,0,0,1,0],
  [0,1,0,0,0,0,0,0,1,0],[0,1,1,1,1,1,1,1,1,0]], dtype=float)
xcorr = lambda M, K: np.array([[np.sum(M[i:i+3, j:j+3] * K) for j in range(8)] for i in range(8)])
sV = np.array([[-1,0,1],[-2,0,2],[-1,0,1]]); sH = np.array([[-1,-2,-1],[0,0,0],[1,2,1]])
oV, oH, oB = xcorr(I, sV), xcorr(I, sH), xcorr(I, np.ones((3, 3)) / 9)
print(f"sV:[{oV.min():.0f},{oV.max():.0f}] sH:[{oH.min():.0f},{oH.max():.0f}] box:[{oB.min():.3f},{oB.max():.3f}]")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Zero Lies: Unflipped Cross-Correlation vs. Flipped Convolution</h2>
  <p>
    Time to resolve the most famous misnomer in deep learning. In
    <a href="#/topic/convolution-and-clt">What Really Is a Convolution? (Dice to CLT)</a>,
    true mathematical convolution flips the kernel <strong>180&deg;</strong> (reversing both
    rows and columns) before sliding it across the input. That flip makes the operator
    commutative and guarantees that stamping a kernel over a single impulse dot prints an
    upright copy of the kernel.
  </p>
  <p>
    Yet PyTorch&rsquo;s <code>nn.Conv2d</code> and TensorFlow&rsquo;s <code>Conv2D</code>
    <strong>skip the flip</strong>&mdash;they compute unflipped <em>cross-correlation</em>
    $I[i+u, j+v]\,K[u,v]$ directly (even though textbooks still often write the symbol $*$
    for it!). Compare both operators side-by-side on a $7\times 7$ zero-padded grid below.
    Start on the <strong>Asymmetric L-Kernel</strong> to watch the 180&deg; mismatch leap off
    the screen, switch to <strong>Upright L-Patch</strong> to see why cross-correlation works
    so naturally as a template matcher, and then toggle <strong>Symmetric Gaussian Blur</strong>
    to prove both operators agree to the last decimal whenever $K[-u,-v] = K[u,v]$:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Side-by-Side Zero Lies Audit &mdash; Conv2d vs. True Convolution</span>
      <div class="viz-presets" role="group" aria-label="Kernel symmetry toggle and test input presets">
        <button type="button" class="pill cnn2-ker" data-ker="asymL" aria-pressed="true">Asymmetric L-Kernel</button>
        <button type="button" class="pill cnn2-ker" data-ker="gauss" aria-pressed="false">Symmetric Gaussian Blur</button>
        <button type="button" class="pill cnn2-inp" data-inp="impulse" aria-pressed="true">Single Impulse</button>
        <button type="button" class="pill cnn2-inp" data-inp="lmatch" aria-pressed="false">Upright L-Patch</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-cnn-flip" class="viz-canvas" style="height: 365px;"
        aria-label="Comparison canvas displaying the 3 by 3 kernel and its 180-degree flipped twin alongside three 7 by 7 heatmaps: unflipped cross-correlation (Conv2d), 180-degree flipped mathematical convolution, and their pixelwise absolute difference map"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="unflipped-corr"><span class="swatch" id="sw-cnn2-corr"></span>Cross-correlation (<code>Conv2d</code>, unflipped)</span>
        <span class="legend-item" data-hl="flipped-conv"><span class="swatch" id="sw-cnn2-conv"></span>Mathematical convolution (180&deg; flipped)</span>
        <span class="legend-item"><span class="swatch" id="sw-cnn2-diff"></span>Absolute difference $|O_{\star} - O_{*}|$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="cnn2-readout"></div>
    </div>
    <div class="eq-bridge" id="cnn2-eq"></div>
  </div>

  $$\underbrace{(I \star K)[i,j] = \sum_{u,v} I[i+u, j+v]\,\hl{unflipped-corr}{teal}{K[u,v]}}_{\text{CNN } \mathtt{Conv2d}\text{ (unflipped cross-correlation)}} \qquad \neq \qquad \underbrace{(I * K)[i,j] = \sum_{u,v} I[i+u, j+v]\,\hl{flipped-conv}{blue}{K[-u,-v]}}_{\text{true 2D convolution (}180^\circ\text{ flip)}}$$

  <div class="aha-box">
    <span class="aha-label">Why Deep Learning Doesn&rsquo;t Care (and When You Should)</span>
    On the <strong>Single Impulse</strong> with our asymmetric L-kernel
    $\bigl[\begin{smallmatrix}3&amp;0&amp;0\\2&amp;0&amp;0\\1&amp;1&amp;1\end{smallmatrix}\bigr]$,
    unflipped <code>Conv2d</code> stamps an upside-down, mirrored L
    ($\max|O_\star - O_*| = 2$, total $L_1$ discrepancy $12$), while true flipped convolution
    stamps the upright L. Switch to <strong>Upright L-Patch</strong>: unflipped
    <code>Conv2d</code> fires a peak match score of <strong>8</strong> right at the center
    ($3+2+1+1+1$), whereas flipped convolution scores only <strong>4</strong> there (peaking
    at 6 elsewhere, $\max|O_\star - O_*| = 5$). Flip to <strong>Symmetric Gaussian Blur</strong>:
    every pixel matches with $\Delta = 0.000$! Because a neural network <em>learns</em> its
    filter weights from data, learning $K$ under cross-correlation learns the exact same
    function as learning $K_{\mathrm{flip}}$ under true convolution&mdash;so skipping the flip
    costs zero expressiveness. <strong>Zero Lies caveat:</strong> whenever you port a
    <em>fixed, hand-crafted</em> asymmetric kernel between libraries (for example, a Sobel
    edge filter, where $K[-u,-v] = -K[u,v]$ flips every sign!), mixing up cross-correlation
    and convolution will silently rotate or negate your activations. Also remember:
    translation <em>equivariance</em> (shifting the input shifts the output map) is
    <strong>not</strong> rotation or scale invariance&mdash;turning an upright L sideways
    breaks the match unless the network learns separate rotated filters.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Auditing cross-correlation vs. 180&deg;-flipped convolution (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cnn-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cnn-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cnn-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>same_op &lt;- function(M, K, flip = FALSE) {
  if (flip) K &lt;- K[3:1, 3:1]
  P &lt;- matrix(0, 9, 9); P[2:8, 2:8] &lt;- M; o &lt;- matrix(0, 7, 7)
  for (i in 1:7) for (j in 1:7) o[i, j] &lt;- sum(P[i:(i+2), j:(j+2)] * K); o }
KL &lt;- matrix(c(3,0,0, 2,0,0, 1,1,1), 3, byrow = TRUE)
KG &lt;- matrix(c(1,2,1, 2,4,2, 1,2,1), 3, byrow = TRUE) / 16
imp &lt;- matrix(0, 7, 7); imp[4, 4] &lt;- 1
L_in &lt;- matrix(0, 7, 7); L_in[3:5, 3] &lt;- 1; L_in[5, 3:5] &lt;- 1
cat(sprintf("imp+L max=%.0f L1=%.0f | L+L ctr=(%.0f,%.0f) max=%.0f | imp+G max=%.3f\n",
  max(abs(same_op(imp,KL)-same_op(imp,KL,TRUE))), sum(abs(same_op(imp,KL)-same_op(imp,KL,TRUE))),
  same_op(L_in,KL)[4,4], same_op(L_in,KL,TRUE)[4,4], max(abs(same_op(L_in,KL)-same_op(L_in,KL,TRUE))),
  max(abs(same_op(imp,KG)-same_op(imp,KG,TRUE)))))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cnn-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
def same_op(M, K, flip=False):
    if flip: K = K[::-1, ::-1]
    P = np.pad(M, 1); return np.array([[np.sum(P[i:i+3, j:j+3] * K) for j in range(7)] for i in range(7)])
KL = np.array([[3,0,0],[2,0,0],[1,1,1]]); KG = np.array([[1,2,1],[2,4,2],[1,2,1]]) / 16
imp = np.zeros((7, 7)); imp[3, 3] = 1
L_in = np.zeros((7, 7)); L_in[2:5, 2] = 1; L_in[4, 2:5] = 1
c1, v1 = same_op(imp, KL), same_op(imp, KL, True); c2, v2 = same_op(L_in, KL), same_op(L_in, KL, True)
print(f"imp+L max={np.abs(c1-v1).max():.0f} L1={np.abs(c1-v1).sum():.0f} | L+L ctr=({c2[3,3]:.0f},{v2[3,3]:.0f}) max={np.abs(c2-v2).max():.0f} | imp+G max={np.abs(same_op(imp,KG)-same_op(imp,KG,True)).max():.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Stride, Padding, Pooling &amp; the Stacked $3\times 3$ Receptive Field</h2>
  <p>
    Real convolutional networks don&rsquo;t stop at one stencil pass&mdash;they <strong>stack</strong>
    them. First, three spatial dials shape every feature map: <strong>padding</strong> $p$
    adds a zero frame around the border so edge pixels stay visible; <strong>stride</strong>
    $s$ skips steps between stencil centers to shrink resolution faster; and a pointwise
    <strong>ReLU</strong> ($\max(0, z)$) plus <strong>$2\times 2$ Max-Pool</strong> keeps the
    strongest positive match inside each block while discarding exact sub-pixel jitter.
  </p>
  <p>
    Why do modern architectures (from VGG to ResNets) stack tiny $3\times 3$ layers instead of
    giant $5\times 5$ or $7\times 7$ filters? Look at the right panel below: one pixel in
    <strong>Layer 2</strong> looks at a $3\times 3$ patch of <strong>Layer 1</strong>, and
    each corner of that patch looks one step farther into the input&mdash;forming a full
    <strong>$5\times 5$ receptive field</strong> using only $9 + 9 = 18$ weights instead of
    $25$! That spatial weight sharing is a direct variance-control weapon from
    <a href="#/topic/bias-variance-tradeoff">Bias&ndash;Variance Tradeoff: Archery &amp; Bullseyes</a>:
    far fewer parameters mean less overfitting, and eventually the pooled feature maps flatten
    into a classifier head scored by
    <a href="#/topic/cross-entropy-softmax">Softmax &amp; Cross-Entropy in Classifiers</a>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Spatial Pipeline &amp; 2&times;(3&times;3) Receptive Field Proof</span>
      <div class="viz-presets" role="group" aria-label="Stride, padding, activation, pooling, and receptive field controls">
        <button type="button" class="pill cnn3-stride" data-stride="1" aria-pressed="true">Stride s=1</button>
        <button type="button" class="pill cnn3-stride" data-stride="2" aria-pressed="false">Stride s=2</button>
        <button type="button" class="pill cnn3-pad" data-pad="0" aria-pressed="false">Valid (p=0)</button>
        <button type="button" class="pill cnn3-pad" data-pad="1" aria-pressed="true">Same (p=1)</button>
        <button type="button" class="pill cnn3-toggle" id="btn-cnn3-relu" aria-pressed="true">ReLU: On</button>
        <button type="button" class="pill cnn3-toggle" id="btn-cnn3-pool" aria-pressed="true">2&times;2 Max-Pool: On</button>
        <button type="button" class="pill cnn3-rf" data-rf="all" aria-pressed="true">Full 5&times;5 Stack</button>
        <button type="button" class="pill cnn3-rf" data-rf="l1" aria-pressed="false">Layer 1 (3&times;3)</button>
        <button type="button" class="pill cnn3-rf" data-rf="l2" aria-pressed="false">Layer 2 (1&times;1)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-cnn-stack" class="viz-canvas" style="height: 365px;"
        aria-label="Two-panel CNN architecture diagram showing on the left a live spatial pipeline transforming an N by N input through optional zero padding, a 3 by 3 Vertical Sobel convolution with selectable stride, optional ReLU clamping, and optional 2 by 2 max pooling; and on the right a three-tier pyramid proving two stacked 3 by 3 layers span a 5 by 5 input receptive field with 18 weights instead of 25"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="single-rf-5x5"><span class="swatch" id="sw-cnn3-in"></span>Input $5\times 5$ footprint (25 cells)</span>
        <span class="legend-item"><span class="swatch" id="sw-cnn3-l1"></span>Layer 1 ($3\times 3$, 9 weights)</span>
        <span class="legend-item" data-hl="stacked-weights"><span class="swatch" id="sw-cnn3-l2"></span>Layer 2 ($1\times 1$, +9 weights)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="cnn3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Input mosaic size $N \times N$</span>
          <span class="control-val" id="val-cnn3-n">8 &times; 8</span>
        </div>
        <input id="sl-cnn3-n" type="range" min="6" max="12" step="1" value="8" />
      </div>
    </div>
    <div class="eq-bridge" id="cnn3-eq"></div>
  </div>

  $$H_{\mathrm{out}} = \left\lfloor \frac{N + \hl{pad-margin}{amber}{2p} - k}{s} \right\rfloor + 1, \qquad H_{\mathrm{pool}} = \left\lfloor \frac{H_{\mathrm{out}}}{2} \right\rfloor, \qquad \underbrace{\hl{stacked-weights}{teal}{9 + 9 = 18}}_{\text{two } 3\times 3\text{ layers}} \;<\; \underbrace{\hl{single-rf-5x5}{blue}{25}}_{\text{one } 5\times 5\text{ layer}}$$

  <div class="aha-box">
    <span class="aha-label">Stack Small, Save 28%, Gain a Nonlinearity</span>
    With a default $8\times 8$ input and $k = 3$: <strong>Valid</strong> ($p=0, s=1$) yields
    $6\times 6 \to 3\times 3$ after pooling; <strong>Same</strong> ($p=1, s=1$) preserves
    $8\times 8 \to 4\times 4$; and <strong>Same + Stride 2</strong> ($p=1, s=2$) halves
    immediately to $4\times 4 \to 2\times 2$. Meanwhile, passing a unit impulse through two
    consecutive $3\times 3$ stencils lights up all $5\times 5 = 25$ cells with a tent-shaped
    path count peaking at $9$ in the center and $1$ at the four corners&mdash;the exact 2D
    echo of stacking two box stamps in
    <a href="#/topic/convolution-and-clt">Convolution &amp; the CLT</a>! Two stacked
    $3\times 3$ filters cost $18$ weights instead of $25$ (<strong>28% fewer</strong>; with
    $C$ channels, $18C^2$ vs. $25C^2$) and slip an extra ReLU nonlinearity in between.
    <strong>Zero Lies caveat:</strong> two $3\times 3$ layers separated by ReLU are
    <em>not</em> algebraically identical to an arbitrary linear $5\times 5$ filter&mdash;and
    aggressive striding or pooling trades away fine localization, which can introduce subtle
    <strong>shift aliasing</strong> when $s = 2$ (shifting the input by 1 pixel can pick a
    different winning max!).
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Output dimensions &amp; 2&times;(3&times;3) receptive field proof (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="cnn-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="cnn-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="cnn-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>N &lt;- 8; k &lt;- 3
for (cfg in list(c(0,1), c(1,1), c(0,2), c(1,2))) {
  p &lt;- cfg[1]; s &lt;- cfg[2]; ho &lt;- floor((N + 2*p - k) / s) + 1
  cat(sprintf("p=%d s=%d -> conv=%dx%d -> pool2x2=%dx%d\n", p, s, ho, ho, floor(ho/2), floor(ho/2)))
}
same1 &lt;- function(M) { P &lt;- matrix(0, 9, 9); P[2:8, 2:8] &lt;- M; o &lt;- matrix(0, 7, 7)
  for (i in 1:7) for (j in 1:7) o[i, j] &lt;- sum(P[i:(i+2), j:(j+2)]); o }
imp &lt;- matrix(0, 7, 7); imp[4, 4] &lt;- 1; rf2 &lt;- same1(same1(imp))
cat(sprintf("RF=%d cells (5x5), center=%d, weights: 18 vs 25 (%.0f%% fewer)\n", sum(rf2&gt;0), rf2[4,4], (1-18/25)*100))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="cnn-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
N, k = 8, 3
for p, s in ((0,1), (1,1), (0,2), (1,2)):
    ho = (N + 2*p - k) // s + 1
    print(f"p={p} s={s} -&gt; conv={ho}x{ho} -&gt; pool2x2={ho//2}x{ho//2}")
def same1(M):
    P = np.pad(M, 1); return np.array([[P[i:i+3, j:j+3].sum() for j in range(7)] for i in range(7)])
imp = np.zeros((7, 7)); imp[3, 3] = 1; rf2 = same1(same1(imp))
print(f"RF={np.sum(rf2&gt;0)} cells (5x5), center={rf2[3,3]:.0f}, weights: 18 vs 25 ({(1-18/25)*100:.0f}% fewer)")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="cnn-q1" data-answer="b">
    <p class="quiz-q">
      1. When does a standard deep-learning <code>Conv2d</code> layer (unflipped
      cross-correlation $I[i+u, j+v]\,K[u,v]$) produce the exact same output matrix as true
      mathematical 2D convolution (with the kernel flipped $180^\circ$)?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Whenever the input image is square and zero-padded with $p = 1$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        When the kernel is $180^\circ$-rotationally symmetric ($K[-u, -v] = K[u, v]$), such as Box Blur or Gaussian Blur.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Always, because matrix multiplication is commutative.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="cnn-q2" data-answer="a">
    <p class="quiz-q">
      2. An $8\times 8$ grayscale image enters a $3\times 3$ <code>Conv2d</code> layer with
      <strong>Same</strong> padding ($p = 1$) and <strong>stride</strong> $s = 2$, followed by
      a $2\times 2$ Max-Pool layer (stride 2). What are the spatial dimensions after the conv
      layer and after pooling?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        $4\times 4$ after convolution, then $2\times 2$ after $2\times 2$ max-pooling.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $8\times 8$ after convolution, then $4\times 4$ after $2\times 2$ max-pooling.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $3\times 3$ after convolution, then $1\times 1$ after $2\times 2$ max-pooling.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="cnn-q3" data-answer="c">
    <p class="quiz-q">
      3. Two stacked $3\times 3$ convolutional layers ($s = 1$, single channel) span the same
      $5\times 5$ input receptive field as one $5\times 5$ layer. How do their weight counts
      compare, and what extra benefit comes with stacking?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        $27$ weights vs. $25$, making the network slower but eliminating the need for ReLU.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Both use exactly $25$ weights, so they are algebraically identical in every way.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $18$ weights ($9 + 9$) vs. $25$&mdash;28% fewer parameters to lower variance, plus an extra nonlinearity (such as ReLU) between layers.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
