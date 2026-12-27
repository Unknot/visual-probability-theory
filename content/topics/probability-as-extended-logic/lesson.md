<section class="prose">
  <h2><span class="sec-num">01</span>Cox&rsquo;s Plausible-Reasoning Robot: Why Consistency Forces Bayes</h2>
  <p>
    In <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>,
    we painted events inside a unit square and got the product rule
    $\mathbb{P}(A \cap B) = \mathbb{P}(A)\,\mathbb{P}(B \mid A) = \mathbb{P}(B)\,\mathbb{P}(A \mid B)$
    for free. Yet a skeptical reader can still ask: <em>why</em> are these rules mandatory
    rather than just one convenient textbook convention?
  </p>
  <p>
    In 1946, R.&nbsp;T.&nbsp;Cox proved&mdash;and E.&nbsp;T.&nbsp;Jaynes made the centerpiece of
    <em>Probability Theory: The Logic of Science</em> (Ch.&nbsp;1&ndash;2)&mdash;that if you
    want a reasoning machine to stay <strong>consistent</strong>, it cannot pick arbitrary
    combination formulas. In particular, learning two facts $A$ and $B$ in order
    <strong>$A$ then $B$</strong> must produce the exact same joint plausibility as learning
    them in order <strong>$B$ then $A$</strong>. Test a distorted update rule
    $C_\gamma(x, y) = x \cdot y^{1+\gamma}$ below (where $\gamma$ tilts how strongly the
    second, conditional fact is weighted relative to the first) and drag $\gamma$ away from
    zero to watch the contradiction open up:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Cox Consistency Switchboard &mdash; Route $A \to B$ vs. Route $B \to A$</span>
      <div class="viz-presets" role="group" aria-label="Cox consistency presets">
        <button type="button" class="pill cox-preset" data-preset="med" aria-pressed="true">Medical Test</button>
        <button type="button" class="pill cox-preset" data-preset="asym" aria-pressed="false">Asymmetric Clue</button>
        <button type="button" class="pill cox-preset" data-preset="indep" aria-pressed="false">Independent</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-cox" class="viz-canvas" style="height: 315px;"
        aria-label="Two-panel Cox consistency visualization comparing joint plausibility computed via order A then B against order B then A under distortion exponent gamma on the left, paired with the contradiction gap curve hitting zero at gamma equals 0 on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="route-ab"><span class="swatch" id="sw-cox-ab"></span>Route $A \to B$: $C_\gamma(\mathbb{P}(A), \mathbb{P}(B \mid A))$</span>
        <span class="legend-item" data-hl="route-ba"><span class="swatch" id="sw-cox-ba"></span>Route $B \to A$: $C_\gamma(\mathbb{P}(B), \mathbb{P}(A \mid B))$</span>
        <span class="legend-item" data-hl="cox-gap"><span class="swatch" id="sw-cox-gap"></span>Contradiction gap</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="cox-snap-btn">Snap to Exact Product Rule (&gamma; = 0)</button>
      </div>
      <div class="viz-readout" id="cox-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="cox-gap">
        <div class="control-label">
          <span>Rule distortion $\gamma$</span>
          <span class="control-val" id="val-cox-g">+0.35</span>
        </div>
        <input id="sl-cox-g" type="range" min="-0.60" max="0.60" step="0.01" value="0.35" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Prior $\mathbb{P}(A)$</span>
          <span class="control-val" id="val-cox-pa">0.10</span>
        </div>
        <input id="sl-cox-pa" type="range" min="0.05" max="0.90" step="0.01" value="0.10" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Likelihood $\mathbb{P}(B \mid A)$</span>
          <span class="control-val" id="val-cox-pba">0.90</span>
        </div>
        <input id="sl-cox-pba" type="range" min="0.10" max="0.95" step="0.01" value="0.90" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>False alarm $\mathbb{P}(B \mid \text{not } A)$</span>
          <span class="control-val" id="val-cox-pbna">0.20</span>
        </div>
        <input id="sl-cox-pbna" type="range" min="0.05" max="0.90" step="0.01" value="0.20" />
      </div>
    </div>
    <div class="eq-bridge" id="cox-eq"></div>
  </div>

  $$C_\gamma(x, y) = x\,y^{1+\gamma}, \qquad \hl{cox-gap}{crimson}{\Delta(\gamma)} = \left|\,\hl{route-ab}{blue}{C_\gamma(\mathbb{P}(A), \mathbb{P}(B \mid A))} - \hl{route-ba}{amber}{C_\gamma(\mathbb{P}(B), \mathbb{P}(A \mid B))}\,\right|$$

  <div class="aha-box">
    <span class="aha-label">Consistency Pins the Gap to Zero Only at $\gamma = 0$</span>
    On <strong>Medical Test</strong> ($\mathbb{P}(A) = 0.10$, $\mathbb{P}(B) = 0.27$), tilting
    $\gamma$ to $+0.35$ makes Route $A \to B$ and Route $B \to A$ disagree by more than
    two percentage points&mdash;the robot contradicts itself purely because you read the same
    two facts in the opposite order! Click <strong>Snap to Exact Product Rule</strong>: the
    two bars lock flush and $\Delta(0) = 0$. Cox&rsquo;s theorem proves that up to a harmless
    monotonic rescaling of belief numbers, the sum and product rules are the <em>only</em>
    logic that prevents this kind of self-contradiction.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify Cox&rsquo;s order-of-facts contradiction gap (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="pel-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="pel-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="pel-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>pA &lt;- 0.10; pBA &lt;- 0.90; pBnA &lt;- 0.20
pB &lt;- pA * pBA + (1 - pA) * pBnA           # total P(B) = 0.27
pAB &lt;- (pA * pBA) / pB                     # exact P(A | B) = 0.3333
C &lt;- function(x, y, g) x * y^(1 + g)
gam &lt;- c(-0.35, 0.00, 0.35)
gap &lt;- abs(C(pA, pBA, gam) - C(pB, pAB, gam))
data.frame(gamma = gam, route_AB = round(C(pA, pBA, gam), 4),
           route_BA = round(C(pB, pAB, gam), 4), gap = round(gap, 4))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="pel-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>pA, pBA, pBnA = 0.10, 0.90, 0.20
pB = pA * pBA + (1 - pA) * pBnA             # total P(B) = 0.27
pAB = (pA * pBA) / pB                       # exact P(A | B) = 0.3333
C = lambda x, y, g: x * (y ** (1.0 + g))
for g in (-0.35, 0.0, 0.35):
    r_ab, r_ba = C(pA, pBA, g), C(pB, pAB, g)
    print(f"g={g:+.2f}  A->B={r_ab:.4f}  B->A={r_ba:.4f}  gap={abs(r_ab-r_ba):.4f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Jaynes&rsquo; Decibel Evidence Thermometer &amp; Two Doctors ($I_1$ vs. $I_2$)</h2>
  <p>
    Raw probabilities squeeze awkwardly near 0% and 100%, where Bayes&rsquo; rule multiplies
    and re-normalizes. Switch to <strong>odds</strong>
    $\mathcal{O}(D \mid I) = \frac{\mathbb{P}(D \mid I)}{1 - \mathbb{P}(D \mid I)}$ given
    background information $I$: now each independent clue simply <em>multiplies</em> odds by
    the likelihood ratio. Better yet, take a logarithm to turn multiplication into plain
    addition on a straight ruler.
  </p>
  <p>
    E.&nbsp;T.&nbsp;Jaynes (<em>Probability Theory</em>, Ch.&nbsp;4) measures that log-odds
    in <strong>decibels</strong>, writing $E_{\mathrm{dB}}$ (we avoid bare $e$ so it never
    collides with Euler&rsquo;s constant $e \approx 2.718$):
  </p>

  $$E_{\mathrm{dB}}(D \mid I) = 10\log_{10}\mathcal{O}(D \mid I) = 10\log_{10}\frac{\mathbb{P}(D \mid I)}{1 - \mathbb{P}(D \mid I)}$$

  <p>
    On this thermometer, <strong>$0\text{ dB}$ is 50/50 odds</strong>, $+10\text{ dB}$ is
    $10{:}1$ odds ($90.9\%$), and $+20\text{ dB}$ is $100{:}1$ odds ($99.0\%$). David MacKay
    (<em>Information Theory, Inference, and Learning Algorithms</em>, Ch.&nbsp;2&ndash;3)
    uses the exact same ruler in base-2 <strong>bits</strong>:
    $E_{\mathrm{bits}}(D \mid I) = \log_2 \mathcal{O}(D \mid I)$, where every $+1\text{ bit}$
    doubles your odds. Picture two doctors testing the <em>exact same patient</em>: Doctor 1
    runs general screening (background $I_1$), while Doctor 2 sees symptomatic referrals
    (background $I_2$). Click <strong>+1 Positive Test</strong> and watch both markers
    march rightward in lockstep toward the shaded Wald decision gates:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Evidence Thermometer &mdash; Parallel Lockstep Updates Across $I_1$ &amp; $I_2$</span>
      <div class="viz-presets" role="group" aria-label="Evidence scale and scenario presets">
        <button type="button" class="pill db-unit" data-unit="db" aria-pressed="true">Jaynes (dB)</button>
        <button type="button" class="pill db-unit" data-unit="bits" aria-pressed="false">MacKay (bits)</button>
        <button type="button" class="pill db-unit" data-unit="odds" aria-pressed="false">Odds Ratio</button>
        <button type="button" class="pill db-preset" data-preset="clinic" aria-pressed="true">Screening vs. Clinic</button>
        <button type="button" class="pill db-preset" data-preset="spam" aria-pressed="false">Spam Filter</button>
        <button type="button" class="pill db-preset" data-preset="weak" aria-pressed="false">Weak Clues</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-db" class="viz-canvas" style="height: 295px;"
        aria-label="Horizontal evidence thermometer from minus 30 to plus 30 decibels with Wald rule-out and confirm zones, showing two doctor tracks starting at different background base rates I1 and I2 and advancing by identical additive steps per positive or negative test"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="prior-i1"><span class="swatch" id="sw-db-i1"></span>Doctor 1 ($I_1$: screening)</span>
        <span class="legend-item" data-hl="prior-i2"><span class="swatch" id="sw-db-i2"></span>Doctor 2 ($I_2$: clinic)</span>
        <span class="legend-item" data-hl="llr-step"><span class="swatch" id="sw-db-step"></span>Test evidence step $\Delta E$</span>
        <span class="legend-item" data-hl="wald-gate"><span class="swatch" id="sw-db-gate"></span>Wald gates ($\pm 20\text{ dB}$)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="db-add-pos">+1 Positive Test</button>
        <button type="button" class="btn-secondary" id="db-add-neg">+1 Negative Test</button>
        <button type="button" class="btn-secondary" id="db-reset">Reset Tests</button>
      </div>
      <div class="viz-readout" id="db-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="prior-i1">
        <div class="control-label">
          <span>Doctor 1 base rate $\mathbb{P}(D \mid I_1)$</span>
          <span class="control-val" id="val-db-p1">1.0%</span>
        </div>
        <input id="sl-db-p1" type="range" min="0.5" max="50" step="0.5" value="1.0" />
      </div>
      <div class="control-item" data-hl="prior-i2">
        <div class="control-label">
          <span>Doctor 2 base rate $\mathbb{P}(D \mid I_2)$</span>
          <span class="control-val" id="val-db-p2">25.0%</span>
        </div>
        <input id="sl-db-p2" type="range" min="1.0" max="75" step="0.5" value="25.0" />
      </div>
      <div class="control-item" data-hl="llr-step">
        <div class="control-label">
          <span>Sensitivity $\mathbb{P}(+ \mid D)$</span>
          <span class="control-val" id="val-db-sens">95.0%</span>
        </div>
        <input id="sl-db-sens" type="range" min="55" max="99.5" step="0.5" value="95.0" />
      </div>
      <div class="control-item" data-hl="llr-step">
        <div class="control-label">
          <span>False alarm $\mathbb{P}(+ \mid \text{not } D)$</span>
          <span class="control-val" id="val-db-fpr">5.0%</span>
        </div>
        <input id="sl-db-fpr" type="range" min="0.5" max="40" step="0.5" value="5.0" />
      </div>
    </div>
    <div class="eq-bridge" id="db-eq"></div>
  </div>

  $$E_{\mathrm{dB}}(D \mid k_+\text{ pos},\, k_-\text{ neg},\, I) = \hl{prior-i1}{blue}{E_{\mathrm{dB}}(D \mid I)} + k_+\,\hl{llr-step}{teal}{\Delta E_+} + k_-\,\hl{llr-step}{teal}{\Delta E_-}, \qquad \Delta E_+ = 10\log_{10}\frac{\mathrm{sens}}{\mathrm{fpr}}$$

  <div class="aha-box">
    <span class="aha-label">Same Test, Different Starting Rungs &mdash; Identical Step Size</span>
    Notice that on <strong>Screening vs. Clinic</strong>, Doctor 1 starts in a deep
    $-20.0\text{ dB}$ hole while Doctor 2 starts at $-4.8\text{ dB}$&mdash;a
    $15.2\text{ dB}$ head start! Yet each independent positive test pushes <em>both</em>
    tracks right by the exact same $+12.8\text{ dB}$ step (and each negative test pushes both
    left by $-12.8\text{ dB}$). That gap never changes because the test&rsquo;s evidence is
    purely additive. Doctor 2 crosses the $\hl{wald-gate}{amber}{+20\text{ dB}}$ confirm gate
    after just 2 positive tests, while Doctor 1 needs 4&mdash;the exact linear geometry that
    powers log-odds regression in
    <a href="#/topic/regression-odds-and-roc">Probability Meets Decisions</a> and sequential
    Bayes factors in <a href="#/topic/ab-testing-and-power">A/B Testing &amp; Power</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Additive decibels (Jaynes) &amp; bits (MacKay) in 7 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="pel-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="pel-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="pel-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>to_db &lt;- function(p) 10 * log10(p / (1 - p))
sens &lt;- 0.95; fpr &lt;- 0.05; k_pos &lt;- 2
step_db &lt;- 10 * log10(sens / fpr)          # +12.79 dB per positive test
e1 &lt;- to_db(0.01) + k_pos * step_db        # Doctor 1 (I1 = 1%): +5.6 dB
e2 &lt;- to_db(0.25) + k_pos * step_db        # Doctor 2 (I2 = 25%): +20.8 dB
p_from_db &lt;- function(d) 1 / (1 + 10^(-d / 10))
c(step_dB = round(step_db, 2), step_bits = round(log2(sens / fpr), 2),
  p1 = round(p_from_db(e1), 3), p2 = round(p_from_db(e2), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="pel-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math
to_db = lambda p: 10 * math.log10(p / (1 - p))
from_db = lambda d: 1 / (1 + 10 ** (-d / 10))
sens, fpr, k_pos = 0.95, 0.05, 2
step_db = 10 * math.log10(sens / fpr)       # +12.79 dB per positive test
e1, e2 = to_db(0.01) + k_pos * step_db, to_db(0.25) + k_pos * step_db
print(f"step={step_db:+.2f} dB ({math.log2(sens/fpr):+.2f} bits)  "
      f"p1={from_db(e1):.3f}  p2={from_db(e2):.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>The Mind Projection Fallacy &amp; Urn Exchangeability</h2>
  <p>
    Why did Doctor 1 and Doctor 2 assign <em>different</em> probabilities to the exact same
    patient in Section 02? Because probability is not a physical pigment painted onto the
    patient&mdash;it describes <strong>what you know</strong> given your background information
    $I$. Confusing a property of your knowledge with a physical property of the object is
    what Jaynes called the <strong>Mind Projection Fallacy</strong>.
  </p>
  <p>
    An urn drawn <strong>without replacement</strong> exposes that mistake instantly. Put
    $R$ Red balls and $B$ Blue balls inside an urn, pull out Draw 1, and keep it hidden under
    a cup. Ask yourself: <em>what is the probability that Draw 2 is Red?</em> Clearly Draw 2
    physically depends on whichever ball left the urn first. Yet before you peek under the
    cup, press <strong>Toggle Peek at Draw 1</strong> below and compare the unpeeked Draw 2
    bar with Draw 1:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Covered Urn (No Replacement) &mdash; Exchangeability vs. Peeking</span>
      <span class="viz-readout" id="urn-peek-badge">Draw 1: Covered (?)</span>
    </div>
    <div class="viz-body">
      <canvas id="canvas-urn" class="viz-canvas" style="height: 310px;"
        aria-label="Split canvas showing an urn containing R red and B blue balls drawn without replacement beside a covered or revealed Draw 1 ball on the left, paired with exact theoretical and 2,000-pair simulated probabilities for Draw 1 Red, unpeeked Draw 2 Red, and peeked Draw 2 Red on the right"></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="marginal-exch"><span class="swatch" id="sw-urn-marg"></span>Marginal $\mathbb{P}(R_1 \mid I)$ &amp; unpeeked $\mathbb{P}(R_2 \mid I)$</span>
        <span class="legend-item" data-hl="peek-shift"><span class="swatch" id="sw-urn-peek"></span>Peeked Draw 2 ($\mathbb{P}(R_2 \mid \text{Draw 1}, I)$)</span>
        <span class="legend-item"><span class="swatch" id="sw-urn-emp"></span>Simulated (2,000 pairs)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="urn-peek-btn">Toggle Peek at Draw 1</button>
        <button type="button" class="btn-secondary" id="urn-sim-btn">Run 2,000 Pairs</button>
      </div>
      <div class="viz-readout" id="urn-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Red balls $R$</span>
          <span class="control-val" id="val-urn-r">R = 4</span>
        </div>
        <input id="sl-urn-r" type="range" min="2" max="12" step="1" value="4" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Blue balls $B$</span>
          <span class="control-val" id="val-urn-b">B = 6</span>
        </div>
        <input id="sl-urn-b" type="range" min="2" max="12" step="1" value="6" />
      </div>
    </div>
    <div class="eq-bridge" id="urn-eq"></div>
  </div>

  $$\hl{marginal-exch}{teal}{\mathbb{P}(R_2 \mid I)} = \mathbb{P}(R_1 \mid I)\,\mathbb{P}(R_2 \mid R_1, I) + \mathbb{P}(B_1 \mid I)\,\mathbb{P}(R_2 \mid B_1, I) = \frac{R}{R + B}, \qquad \hl{peek-shift}{amber}{\mathbb{P}(R_2 \mid R_1, I)} = \frac{R - 1}{R + B - 1}$$

  <div class="aha-box">
    <span class="aha-label">Physical Dependence &ne; Asymmetry in Your State of Knowledge</span>
    Toggle from <strong>Covered (?)</strong> to <strong>Peek: Red</strong> and watch the
    amber bar drop from $\frac{R}{R+B}$ to $\frac{R-1}{R+B-1}$; toggle to
    <strong>Peek: Blue</strong> and it jumps up to $\frac{R}{R+B-1}$. Nothing physically
    jumped inside the urn when you lifted the cup&mdash;what changed was <em>your state of
    information $I$</em>! Before peeking, averaging both hidden possibilities restores
    exact symmetry: $\mathbb{P}(R_2 \mid I) = \mathbb{P}(R_1 \mid I)$ (even if you draw
    last, you have the same shot at Red as drawing first). Jaynes calls this symmetry
    <strong>exchangeability</strong>&mdash;and it is the exact reason Bayesian order
    invariance works smoothly in
    <a href="#/topic/continuous-bayes-updating">Continuous Bayes Updating</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify urn exchangeability &amp; peeking shift in 7 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="pel-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="pel-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="pel-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(11); R &lt;- 4; B &lt;- 6; N &lt;- 20000
urn &lt;- c(rep(1, R), rep(0, B))              # 1 = Red, 0 = Blue
draws &lt;- replicate(N, sample(urn, 2, replace = FALSE))
d1 &lt;- draws[1, ]; d2 &lt;- draws[2, ]
c(P_R1 = round(mean(d1), 3),
  P_R2_unpeeked = round(mean(d2), 3),       # matches R/(R+B) = 0.400
  P_R2_given_R1 = round(mean(d2[d1 == 1]), 3),  # (R-1)/(R+B-1) = 0.333
  P_R2_given_B1 = round(mean(d2[d1 == 0]), 3))  # R/(R+B-1) = 0.444</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="pel-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(11); R, B, N = 4, 6, 20_000
urn = np.array([1] * R + [0] * B)
draws = np.array([rng.choice(urn, size=2, replace=False) for _ in range(N)])
d1, d2 = draws[:, 0], draws[:, 1]
print(f"P(R1)={d1.mean():.3f}  P(R2)={d2.mean():.3f}  "
      f"P(R2|R1)={d2[d1==1].mean():.3f}  P(R2|B1)={d2[d1==0].mean():.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>
  <p>
    Three quick checks connecting Cox&rsquo;s switchboard, decibel evidence, and the covered urn:
  </p>

  <div class="quiz-card" data-quiz-id="pel-q1" data-answer="b">
    <p class="quiz-q">
      1. In Section 01, why does Cox&rsquo;s consistency test force the distortion exponent
      $\gamma$ to equal <strong>0</strong>?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Because only $\gamma = 0$ keeps joint probabilities below 100%.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Because for $\gamma \ne 0$, updating with fact $A$ then $B$ gives a different answer than $B$ then $A$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Because $\gamma = 0$ forces events $A$ and $B$ to become independent.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="pel-q2" data-answer="c">
    <p class="quiz-q">
      2. Doctor 1 starts at $-20\text{ dB}$ and Doctor 2 starts at $-5\text{ dB}$. Both run
      the exact same independent test with likelihood ratio step $+12\text{ dB}$, and the
      patient tests positive twice. What is the gap between their final decibel scores?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It shrinks close to zero because two strong tests erase the base-rate gap.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It doubles to $30\text{ dB}$ because the tests multiply their starting odds.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It stays exactly $15\text{ dB}$ because every positive test adds the same $+12\text{ dB}$ to both.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="pel-q3" data-answer="a">
    <p class="quiz-q">
      3. An urn holds 4 Red and 6 Blue balls. Draw 1 is taken <em>without replacement</em>
      and kept hidden under a cup. What is $\mathbb{P}(\text{Draw 2 is Red} \mid I)$ before peeking?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Still exactly $4/10 = 0.40$ by exchangeability.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        $3/9 \approx 0.33$ because one ball is already missing.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        $4/9 \approx 0.44$ because there are only 9 balls remaining.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
