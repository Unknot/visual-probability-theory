<section class="prose">
  <h2><span class="sec-num">01</span>Competing Springs &amp; Temperature: From Logits to Probabilities</h2>
  <p>
    In <a href="#/topic/regression-odds-and-roc">Probability Meets Decisions: Regression, Odds &amp; Classification</a>,
    a single linear score $\eta$ passed through the logistic S-curve to split the world into
    two classes. Real classifiers juggle $K$ competing classes&mdash;say <em>Cat</em>,
    <em>Dog</em>, <em>Fox</em>, and <em>Owl</em>&mdash;each producing an unconstrained raw
    score called a <strong>logit</strong> $z_k \in \mathbb{R}$. Think of each logit as
    setting the stretch of an exponential spring $s_k = e^{z_k / \tau}$ clamped inside a
    shared rigid frame. Because probabilities must stay positive and sum to $1$, softmax
    simply reports each spring&rsquo;s <em>share</em> of total spring tension:
    $p_k = s_k / \sum_j s_j$. (With $K = 2$, that ratio collapses straight back to the
    logistic sigmoid $\sigma((z_1 - z_2)/\tau)$!)
  </p>
  <p>
    Drag the four logit sliders below to watch competing springs fight for probability mass,
    then sweep temperature $\tau$ from <strong>Sharp ($\tau = 0.35$)</strong> to
    <strong>Flat ($\tau = 2.50$)</strong>. Next, click <strong>Shift +5 to All</strong>
    several times: every raw logit climbs and every unshifted exponential $e^{z_k / \tau}$
    explodes, yet the normalized bars $p_k$ and Shannon entropy $H(p)$ (introduced in
    <a href="#/topic/entropy-kl-divergence">Entropy, Cross-Entropy &amp; KL Divergence</a>)
    do not budge by a single pixel!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">4-Class Softmax Springs &mdash; Logits, Temperature &amp; Shift Invariance</span>
      <div class="viz-presets" role="group" aria-label="Softmax presets and shift invariance actions">
        <button type="button" class="pill ce1-preset" data-preset="moderate" aria-pressed="true">Moderate</button>
        <button type="button" class="pill ce1-preset" data-preset="sharp" aria-pressed="false">Sharp (&tau;=0.35)</button>
        <button type="button" class="pill ce1-preset" data-preset="flat" aria-pressed="false">Flat (&tau;=2.5)</button>
        <button type="button" class="pill ce1-preset" data-preset="tie" aria-pressed="false">Tie</button>
        <button type="button" class="pill ce1-act" id="btn-ce1-shift">Shift +5 to All</button>
        <button type="button" class="pill ce1-act" id="btn-ce1-reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ce-softmax" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel softmax visualization showing four signed raw logit bars paired with coiled exponential springs e^(z_k / tau) on the left, and normalized softmax probability bars with a uniform 0.25 reference line and Shannon entropy meter H(p) on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-ce1-top"></span>Leading class spring</span>
        <span class="legend-item"><span class="swatch" id="sw-ce1-other"></span>Competing class springs</span>
        <span class="legend-item" data-hl="softmax-entropy"><span class="swatch" id="sw-ce1-ent"></span>Entropy $H(p)$ vs. $\log 4$</span>
        <span class="legend-item" data-hl="shift-anchor"><span class="swatch" id="sw-ce1-shift"></span>Shift-invariant factor $e^{c/\tau}$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ce1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Logit $z_1$ (Cat)</span>
          <span class="control-val" id="val-ce1-z1">2.0</span>
        </div>
        <input id="sl-ce1-z1" type="range" min="-4" max="4" step="0.1" value="2.0" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Logit $z_2$ (Dog)</span>
          <span class="control-val" id="val-ce1-z2">1.0</span>
        </div>
        <input id="sl-ce1-z2" type="range" min="-4" max="4" step="0.1" value="1.0" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Logit $z_3$ (Fox)</span>
          <span class="control-val" id="val-ce1-z3">0.2</span>
        </div>
        <input id="sl-ce1-z3" type="range" min="-4" max="4" step="0.1" value="0.2" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Logit $z_4$ (Owl)</span>
          <span class="control-val" id="val-ce1-z4">-0.5</span>
        </div>
        <input id="sl-ce1-z4" type="range" min="-4" max="4" step="0.1" value="-0.5" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Temperature $\tau$ (sharp &harr; flat)</span>
          <span class="control-val" id="val-ce1-tau">1.00</span>
        </div>
        <input id="sl-ce1-tau" type="range" min="0.20" max="3.00" step="0.05" value="1.00" />
      </div>
    </div>
    <div class="eq-bridge" id="ce1-eq"></div>
  </div>

  $$p_k = \frac{e^{z_k / \tau}}{\sum_{j=1}^K e^{z_j / \tau}} = \frac{e^{(z_k - m)/\tau}}{\sum_{j=1}^K e^{(z_j - m)/\tau}}, \qquad \hl{shift-anchor}{gold}{m = \max_j z_j}, \qquad \hl{softmax-entropy}{purple}{H(p) = -\sum_{k=1}^K p_k \log p_k}$$

  <div class="aha-box">
    <span class="aha-label">Only Logit Differences Matter &mdash; Temperatures Stretch Them</span>
    For the default logits $\mathbf{z} = (2.0, 1.0, 0.2, -0.5)$, standard temperature
    $\tau = 1.00$ produces $\mathbf{p} = (0.619, 0.228, 0.102, 0.051)$ and entropy
    $H(p) = 1.018$ nats (out of $\log 4 = 1.386$ nats max). Cooling to $\tau = 0.35$
    multiplies every logit gap by nearly $3\times$, sending the leader to $p_1 = 0.940$
    and collapsing entropy to $0.250$ nats; warming to $\tau = 2.50$ softens gaps toward
    a flat distribution ($p_1 = 0.396$, $H = 1.317$ nats). Clicking
    <strong>Shift +5 to All</strong> multiplies every spring by $e^5 \approx 148.4$
    (at $\tau = 1$), yet that constant cancels cleanly between numerator and denominator!
    <strong>Zero Lies caveat:</strong> exact shift invariance fails in finite-precision
    floating point if you skip subtracting $m = \max_j z_j$. In IEEE-754 double precision,
    naive <code>exp(710)</code> overflows to <code>Inf</code> and returns <code>NaN</code>;
    production classifiers always subtract $m$ first (the <em>log-sum-exp</em> trick).
    Equally important, summing to $1$ does <em>not</em> make softmax outputs calibrated
    true probabilities $\mathbb{P}(Y = k \mid \mathbf{x})$&mdash;only proper scoring and
    validation checks earn that title.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Stable softmax, temperature &amp; shift invariance (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ce-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ce-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ce-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>softmax &lt;- function(z, tau = 1) { s &lt;- z / tau; e &lt;- exp(s - max(s)); e / sum(e) }
H_nats  &lt;- function(p) -sum(p * log(p))
z &lt;- c(2.0, 1.0, 0.2, -0.5)
p1 &lt;- softmax(z, 1.0); p_sharp &lt;- softmax(z, 0.35); p_flat &lt;- softmax(z, 2.5)
cat(sprintf("tau=1.00 p=(%s) H=%.3f\n", paste(sprintf("%.3f", p1), collapse=","), H_nats(p1)))
cat(sprintf("tau=0.35 p1=%.3f H=%.3f | tau=2.50 p1=%.3f H=%.3f\n",
            p_sharp[1], H_nats(p_sharp), p_flat[1], H_nats(p_flat)))
cat(sprintf("max|softmax(z+5)-softmax(z)| = %.2e\n", max(abs(softmax(z + 5) - p1))))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ce-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
softmax = lambda z, tau=1.0: (e := np.exp((z - np.max(z)) / tau)) / e.sum()
H_nats = lambda p: float(-np.sum(p * np.log(p)))
z = np.array([2.0, 1.0, 0.2, -0.5])
p1, p_sharp, p_flat = softmax(z, 1.0), softmax(z, 0.35), softmax(z, 2.5)
print(f"tau=1.00 p={np.round(p1, 3)} H={H_nats(p1):.3f}")
print(f"tau=0.35 p1={p_sharp[0]:.3f} H={H_nats(p_sharp):.3f} | tau=2.50 p1={p_flat[0]:.3f} H={H_nats(p_flat):.3f}")
print(f"max|softmax(z+5)-softmax(z)| = {np.max(np.abs(softmax(z + 5.0) - p1)):.2e}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Surprise Penalty &amp; the Clean Zero-Sum Force $(y_k - p_k)$</h2>
  <p>
    Once the springs settle at $\mathbf{p} = (p_1, p_2, p_3, p_4)$, reveal the true class
    $y \in \{1, 2, 3, 4\}$ (represented as a one-hot vector with $y_k = 1$ at the truth and
    $0$ elsewhere). Just as in
    <a href="#/topic/likelihood-and-surprise">Turning Probability Backwards: Likelihood, Surprise &amp; Information</a>,
    we charge the classifier the <strong>bankruptcy surprise penalty</strong>
    $\mathcal{L} = -\log p_y$, which equals both the negative log-likelihood and the
    cross-entropy $H(\mathbf{y}, \mathbf{p}) = D_{\mathrm{KL}}(\mathbf{y} \parallel \mathbf{p})$
    (because a one-hot truth carries zero entropy).
  </p>
  <p>
    Pick any true class below, drag the glowing dot directly along the loss curve on the
    left, or press <strong>Gradient Step</strong> to take a step downhill as in
    <a href="#/topic/gradient-descent-and-sgd">Gradient Descent &amp; SGD: Rolling Down Noisy Valleys</a>.
    Watch the live negative-gradient force vector $-\partial \mathcal{L} / \partial z_k = y_k - p_k$
    on the right: it pulls the true logit <em>up</em> by $(1 - p_y)$ and pushes every wrong
    logit <em>down</em> by $-p_k$, with the total upward pull and downward push balancing to
    <strong>zero</strong> at every instant!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Cross-Entropy Loss &amp; Exact Zero-Sum Gradient Forces</span>
      <div class="viz-presets" role="group" aria-label="True class selector and gradient descent step controls">
        <button type="button" class="pill ce2-class" data-cls="0" aria-pressed="true">True: Cat</button>
        <button type="button" class="pill ce2-class" data-cls="1" aria-pressed="false">True: Dog</button>
        <button type="button" class="pill ce2-class" data-cls="2" aria-pressed="false">True: Fox</button>
        <button type="button" class="pill ce2-class" data-cls="3" aria-pressed="false">True: Owl</button>
        <button type="button" class="pill ce2-act" id="btn-ce2-wrong">Wrong Confident</button>
        <button type="button" class="pill ce2-act" id="btn-ce2-step">Gradient Step</button>
        <button type="button" class="pill ce2-act" id="btn-ce2-step5">5 Steps</button>
        <button type="button" class="pill ce2-act" id="btn-ce2-reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ce-grad" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel cross-entropy gradient visualization showing loss L(z_y) = -log(p_y) with a draggable current-logit handle and tangent slope line on the left, paired with signed negative-gradient force vectors y_k - p_k and a zero-sum conservation balance bar on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="nll-surprise"><span class="swatch" id="sw-ce2-loss"></span>Loss curve $\mathcal{L}(z_y) = -\log p_y$</span>
        <span class="legend-item" data-hl="true-pull"><span class="swatch" id="sw-ce2-pull"></span>Upward pull $+(1 - p_y)$ on true class</span>
        <span class="legend-item" data-hl="imposter-push"><span class="swatch" id="sw-ce2-push"></span>Downward push $-p_k$ on wrong classes</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ce2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>True-class logit $z_y$ (or drag dot!)</span>
          <span class="control-val" id="val-ce2-zy">2.00</span>
        </div>
        <input id="sl-ce2-zy" type="range" min="-4.0" max="6.0" step="0.05" value="2.0" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Step size $\eta$ (gradient update)</span>
          <span class="control-val" id="val-ce2-eta">0.60</span>
        </div>
        <input id="sl-ce2-eta" type="range" min="0.10" max="1.50" step="0.05" value="0.60" />
      </div>
    </div>
    <div class="eq-bridge" id="ce2-eq"></div>
  </div>

  $$\mathcal{L}(\mathbf{z}, \mathbf{y}) = \hl{nll-surprise}{blue}{-\log p_y}, \qquad \frac{\partial \mathcal{L}}{\partial z_k} = p_k - y_k, \qquad \sum_{k=1}^K \left(-\frac{\partial \mathcal{L}}{\partial z_k}\right) = \hl{true-pull}{teal}{(1 - p_y)} - \hl{imposter-push}{amber}{\sum_{k \ne y} p_k} = 0$$

  <div class="aha-box">
    <span class="aha-label">The Cancellation That Powers Deep Classification</span>
    Differentiating $-\log p_y$ through the coupled denominator looks intimidating until the
    softmax Jacobian factor $p_y(1 - p_y)$ cancels $1 / p_y$ straight away. Click
    <strong>Wrong Confident</strong> ($\mathbf{z} = (3.0, 0.5, -1.5, 0.0)$, true class
    <strong>Fox</strong>): $p_3 = 0.0097$, loss spikes to $4.634$ nats, and the upward pull
    hits $+0.9903$ while Cat&mdash;the loudest imposter&mdash;takes almost the entire
    downward push! Unlike squared error (which multiplies by $p_y(1 - p_y)$ and <em>stalls</em>
    precisely when you are most confidently wrong), cross-entropy stays crisp and linear on
    big mistakes: its slope approaches $-1$ instead of flattening out.
    <strong>Zero Lies caveat:</strong> exact zero-sum conservation $\sum_k (y_k - p_k) = 0$
    holds on the <em>logits</em> $z_k$ themselves, not automatically on shared upstream
    neural weights $W$ (which are multiplied by features and biases). And if a dataset is
    linearly separable, minimizing hard cross-entropy pushes logits toward $\pm\infty$
    forever&mdash;fueling the overconfidence problem we tame next.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Analytic gradient (p &minus; y) vs. finite differences (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ce-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ce-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ce-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>softmax &lt;- function(z) { e &lt;- exp(z - max(z)); e / sum(e) }
z &lt;- c(2.0, 1.0, 0.2, -0.5); y &lt;- c(1, 0, 0, 0); y_idx &lt;- which.max(y)
loss_fn &lt;- function(w) -log(softmax(w)[y_idx])
p &lt;- softmax(z); grad &lt;- p - y; eps &lt;- 1e-6
fd &lt;- sapply(1:4, function(k) { d &lt;- numeric(4); d[k] &lt;- eps; (loss_fn(z+d)-loss_fn(z-d))/(2*eps) })
cat(sprintf("loss=%.3f force=(%s)\n", loss_fn(z), paste(sprintf("%+.3f", -grad), collapse=",")))
cat(sprintf("sum(force)=%.2e max|grad-fd|=%.2e\n", sum(-grad), max(abs(grad - fd))))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ce-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
softmax = lambda z: (e := np.exp(z - np.max(z))) / e.sum()
z, y = np.array([2.0, 1.0, 0.2, -0.5]), np.array([1.0, 0.0, 0.0, 0.0]); y_idx = int(np.argmax(y))
loss_fn = lambda w: -np.log(softmax(w)[y_idx])
p = softmax(z); grad = p - y; eps = 1e-6
fd = np.array([(loss_fn(z + eps*np.eye(4)[k]) - loss_fn(z - eps*np.eye(4)[k]))/(2*eps) for k in range(4)])
print(f"loss={loss_fn(z):.3f} force={np.round(-grad, 3)}")
print(f"sum(force)={np.sum(-grad):.2e} max|grad-fd|={np.max(np.abs(grad - fd)):.2e}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>Label Smoothing, Calibration &amp; the Gumbel-Max Trick</h2>
  <p>
    Hard one-hot targets ($y_y = 1$) reward a classifier for pushing its winning logit margin
    $\Delta = z_y - z_{\text{other}}$ all the way to $+\infty$, causing brittle overconfidence
    and punishing mislabeled examples with full unit gradient slope. <strong>Label smoothing</strong>
    blends a tiny uniform floor $\varepsilon$ into every target:
    $\tilde{y}_k = (1 - \varepsilon) y_k + \varepsilon / K$. Notice the surprisingly clean
    algebra: smoothing adds a linear margin penalty $\varepsilon(z_y - \bar{z})$, turning the
    flat floor on the right into a U-shaped bowl whose bottom pins a <em>finite</em> optimal
    confidence!
  </p>
  <p>
    On the right panel, connect classification directly to extreme-value theory from
    <a href="#/topic/periodic-table-limit-laws">The Periodic Table of Limit Laws</a>. Instead
    of computing the denominator $\sum_j e^{z_j}$ to sample a category from $\mathbf{p}$, add
    independent standard Gumbel noise $G_k = -\log(-\log U_k)$ ($U_k \sim \mathrm{Unif}(0,1)$)
    to every logit and simply pick $\arg\max_k (z_k + G_k)$: the empirical frequencies snap
    straight onto the exact softmax probabilities!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Label Smoothing Bowl &amp; Gumbel-Max Categorical Sampler</span>
      <div class="viz-presets" role="group" aria-label="Label smoothing presets and Gumbel sampling controls">
        <button type="button" class="pill ce3-eps" data-eps="0.00" aria-pressed="false">Hard (&epsilon;=0.0)</button>
        <button type="button" class="pill ce3-eps" data-eps="0.10" aria-pressed="true">Smoothed (&epsilon;=0.1)</button>
        <button type="button" class="pill ce3-eps" data-eps="0.30" aria-pressed="false">Heavy (&epsilon;=0.3)</button>
        <button type="button" class="pill ce3-act" id="btn-ce3-mislabel">Mislabeled (&Delta;=&minus;4)</button>
        <button type="button" class="pill ce3-act" id="btn-ce3-overconf">Overconfident (&Delta;=+5)</button>
        <button type="button" class="pill ce3-act" id="btn-ce3-draw">Draw 1,000 Gumbel</button>
        <button type="button" class="pill ce3-act" id="btn-ce3-reset">Reset</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-ce-smooth" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel calibration and sampling visualization showing hard versus label-smoothed cross-entropy loss across logit margins from -6 to +6 with optimal finite margin Delta* marked on the left, paired with exact softmax probabilities versus empirical Gumbel-max frequencies on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-ce3-hard"></span>Hard target ($\varepsilon = 0$)</span>
        <span class="legend-item" data-hl="margin-penalty"><span class="swatch" id="sw-ce3-smooth"></span>Smoothed target ($\tilde{\mathbf{y}}$)</span>
        <span class="legend-item" data-hl="gumbel-max"><span class="swatch" id="sw-ce3-gumbel"></span>Gumbel-max empirical freq.</span>
        <span class="legend-item"><span class="swatch" id="sw-ce3-exact"></span>Exact softmax $p_k$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="ce3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="margin-penalty">
        <div class="control-label">
          <span>Label smoothing $\varepsilon$ (uniform floor)</span>
          <span class="control-val" id="val-ce3-eps">0.10</span>
        </div>
        <input id="sl-ce3-eps" type="range" min="0.00" max="0.40" step="0.02" value="0.10" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Logit margin $\Delta = z_1 - z_{\text{other}}$</span>
          <span class="control-val" id="val-ce3-margin">-4.0</span>
        </div>
        <input id="sl-ce3-margin" type="range" min="-6.0" max="6.0" step="0.1" value="-4.0" />
      </div>
    </div>
    <div class="eq-bridge" id="ce3-eq"></div>
  </div>

  $$\tilde{y}_k = (1 - \varepsilon) y_k + \frac{\varepsilon}{K}, \qquad \tilde{\mathcal{L}}(\mathbf{z}, y) = -\log p_y + \hl{margin-penalty}{teal}{\varepsilon(z_y - \bar{z})}, \qquad \hl{gumbel-max}{amber}{\arg\max_k (z_k + G_k)} \sim \mathrm{Cat}(\mathbf{p})$$

  <div class="aha-box">
    <span class="aha-label">A Finite Margin Bowl &amp; Noise That Replaces Normalization</span>
    When the three non-target logits tie at $0$ and $z_1 = \Delta$, label smoothing yields
    $\tilde{\mathcal{L}}(\Delta) = \mathcal{L}(\Delta) + \frac{3}{4}\varepsilon\Delta$.
    At $\Delta = -4$ (a harshly mislabeled example), hard loss hits $5.105$ nats with slope
    $-0.994$, while $\varepsilon = 0.10$ drops the loss to $4.805$ and $\varepsilon = 0.30$
    drops it to $4.205$. More dramatically, on the right side ($\Delta = +5$), hard loss
    falls toward $0.020$ and rewards pushing $\Delta \to +\infty$, whereas $\varepsilon = 0.10$
    bounces upward to $0.395$, pinning its minimum at $\Delta^* = \log\frac{4 - 3\varepsilon}{\varepsilon} = 3.611$
    ($p_1^* = 0.925$)&mdash;and notice all curves cross at $\Delta = 0$ ($\log 4 = 1.386$ nats)!
    Meanwhile, drawing $G_k \sim \mathrm{Gumbel}(0, 1)$ matches $\mathrm{softmax}(\mathbf{z})$
    exactly because differences of Gumbels follow the logistic law (linking back to
    <a href="#/topic/periodic-table-limit-laws">The Periodic Table of Limit Laws</a>).
    <strong>Zero Lies caveat:</strong> label smoothing does <em>not</em> cap a mislabeled
    example&rsquo;s loss at a finite ceiling&mdash;because $\tilde{y}_y > 0$, loss still
    grows linearly toward $+\infty$ as $\Delta \to -\infty$, just with reduced slope
    $(1 - \frac{K-1}{K}\varepsilon)$. And over-smoothing ($\varepsilon$ too large) harms
    downstream probability calibration and teacher-student distillation if applied blindly.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Label smoothing bowl &amp; 10,000 Gumbel-max draws (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="ce-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="ce-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="ce-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>softmax &lt;- function(z) { e &lt;- exp(z - max(z)); e / sum(e) }
eps &lt;- 0.10; yt &lt;- (1 - eps) * c(1, 0, 0, 0) + eps / 4
for (D in c(-4, 0, 5)) { p &lt;- softmax(c(D,0,0,0)); cat(sprintf("D=%+d hard=%.3f smooth=%.3f\n", D, -log(p[1]), -sum(yt*log(p)))) }
cat(sprintf("Delta*(eps=%.2f) = %.3f\n", eps, log((4 - 3 * eps) / eps)))
set.seed(42); n &lt;- 10000; z &lt;- c(2.0, 1.0, 0.2, -0.5)
G &lt;- -log(-log(matrix(runif(n * 4), n, 4)))
emp &lt;- tabulate(max.col(sweep(G, 2, z, "+")), 4) / n
cat(sprintf("emp=(%s) max_err=%.4f\n", paste(sprintf("%.3f", emp), collapse=","), max(abs(emp - softmax(z)))))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="ce-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
softmax = lambda z: (e := np.exp(z - np.max(z))) / e.sum()
eps = 0.10; yt = (1 - eps) * np.array([1, 0, 0, 0]) + eps / 4
for D in (-4, 0, 5): p = softmax(np.array([D,0,0,0.])); print(f"D={D:+d} hard={-np.log(p[0]):.3f} smooth={-np.sum(yt*np.log(p)):.3f}")
print(f"Delta*(eps={eps:.2f}) = {np.log((4 - 3 * eps) / eps):.3f}")
rng, n, z = np.random.default_rng(42), 10000, np.array([2.0, 1.0, 0.2, -0.5])
G = -np.log(-np.log(rng.random((n, 4))))
emp = np.bincount(np.argmax(z + G, axis=1), minlength=4) / n
print(f"emp={np.round(emp, 3)} max_err={np.max(np.abs(emp - softmax(z))):.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="ce-q1" data-answer="b">
    <p class="quiz-q">
      1. Suppose you add $+10$ to every logit $z_k$ in a 4-class classifier before applying
      softmax at temperature $\tau = 1$. In exact arithmetic, what happens to the output
      probabilities $p_k$ and entropy $H(p)$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Every probability moves closer to uniform ($0.25$) because the exponential springs all stretch equally.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Both $p_k$ and $H(p)$ stay completely unchanged because $e^{10}$ factors out and cancels&mdash;though subtracting $\max_j z_j$ is required to avoid floating-point overflow.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        The largest probability sharpens toward $1.0$ because $e^{10} \approx 22{,}026.5$ amplifies the leader.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="ce-q2" data-answer="a">
    <p class="quiz-q">
      2. A 4-class classifier outputs $\mathbf{p} = (0.10, 0.60, 0.20, 0.10)$ when the true
      label is Class 1 ($\mathbf{y} = (1, 0, 0, 0)$). What is the negative-gradient force
      vector $-\partial \mathcal{L} / \partial \mathbf{z} = \mathbf{y} - \mathbf{p}$ updating
      the four logits?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        $(+0.90, -0.60, -0.20, -0.10)$: pulls Class 1 up sharply, pushes the loudest imposter Class 2 down hardest, and sums to exactly $0$.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $(+0.90, -0.30, -0.30, -0.30)$: pulls Class 1 up and pushes all three wrong classes down equally.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $(+0.09, -0.06, -0.02, -0.01)$: damped by $p_1(1 - p_1)$ because the classifier is confidently wrong.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="ce-q3" data-answer="c">
    <p class="quiz-q">
      3. With $K = 4$ classes and label smoothing $\varepsilon = 0.20$, when the three
      non-target logits are tied at $0$, what is the smoothed target probability $\tilde{y}_1$
      for the true class and the finite optimal margin $\Delta^*$ that minimizes
      $\tilde{\mathcal{L}}$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        $\tilde{y}_1 = 0.80$ and $\Delta^* = +\infty$, because cross-entropy always rewards infinite certainty.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $\tilde{y}_1 = 0.85$ and $\Delta^* = 0.00$, because uniform noise pulls all logits together.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $\tilde{y}_1 = 0.85$ and $\Delta^* = \log(3.4 / 0.2) \approx 2.833$, creating a finite optimal logit bowl.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
