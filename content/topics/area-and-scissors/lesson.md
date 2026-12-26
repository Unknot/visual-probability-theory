<section class="prose">
  <h2><span class="sec-num">1.1</span>The Unit-Square Universe &amp; What Independence Looks Like</h2>
  <p>
    Think of all possible outcomes $\Omega$ as a flat square with width <strong>1</strong>
    and height <strong>1</strong>. An <strong>event</strong> is just a painted region inside
    it, and its <strong>probability</strong> is its area.
  </p>
  <p>
    Paint Event <em>A</em> as a vertical slab of width <code>P(A)</code> on the left. Now
    paint Event <em>B</em> across the square—with height <code>P(B | A)</code> inside
    <em>A</em> and height <code>P(B | not A)</code> outside <em>A</em>. Drag the sliders
    below and watch the wall between <em>A</em> and <em>not A</em>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Interactive Unit Square &mdash; Overlap, Union &amp; Independence</span>
      <div class="viz-presets">
        <button type="button" class="pill" id="sq-indep-btn">Snap to Independent</button>
      </div>
    </div>
    <div class="viz-body">
      <div class="viz-presets" style="margin-bottom: 0.65rem;" role="group" aria-label="Real-world examples">
        <button type="button" class="pill sq-preset" data-sq="rain_umbrella" aria-pressed="true">Rain &amp; Umbrella</button>
        <button type="button" class="pill sq-preset" data-sq="coin_die" aria-pressed="false">Coin &amp; Die</button>
        <button type="button" class="pill sq-preset" data-sq="hearts_face" aria-pressed="false">Hearts &amp; Face Card</button>
        <button type="button" class="pill sq-preset" data-sq="student_bal" aria-pressed="false">Student &amp; Balance</button>
        <button type="button" class="pill sq-preset" data-sq="disjoint" aria-pressed="false">Disjoint (Roll 1&ndash;2 vs 5&ndash;6)</button>
        <button type="button" class="pill sq-preset" data-sq="urn_no_replace" aria-pressed="false">Urn (No Replacement)</button>
      </div>
      <p id="sq-scenario" style="font-size:0.84rem;color:var(--muted);margin:0 0 0.55rem;line-height:1.45;"></p>
      <canvas id="canvas-square" class="viz-canvas" style="height: 280px;"
        aria-label="Unit square showing Event A, Event B, their intersection, union, and independence step"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-a"></span>A only</span>
        <span class="legend-item"><span class="swatch" id="sw-b"></span>B only</span>
        <span class="legend-item"><span class="swatch" id="sw-ab"></span>A &cap; B (overlap)</span>
        <span class="legend-item"><span class="swatch" id="sw-neither"></span>Neither</span>
      </div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label"><span>Width P(A)</span><span class="control-val" id="val-pa">0.30</span></div>
        <input id="sl-pa" type="range" min="0.10" max="0.90" step="0.01" value="0.30" />
      </div>
      <div class="control-item">
        <div class="control-label"><span>Height P(B | A)</span><span class="control-val" id="val-pba">0.85</span></div>
        <input id="sl-pba" type="range" min="0.00" max="0.95" step="0.01" value="0.85" />
      </div>
      <div class="control-item">
        <div class="control-label"><span>Height P(B | not A)</span><span class="control-val" id="val-pbna">0.10</span></div>
        <input id="sl-pbna" type="range" min="0.00" max="0.95" step="0.01" value="0.10" />
      </div>
    </div>
    <div class="eq-bridge" id="sq-eq"></div>
  </div>

  <div class="aha-box">
    <span class="aha-label">The Visual Definition of Independence</span>
    Events <em>A</em> and <em>B</em> are <strong>independent</strong> precisely when
    there is <strong>no step</strong> in the roof of <em>B</em> as you cross the wall of
    <em>A</em>: <code>P(B | A) = P(B | not A)</code>. Learning that you landed inside
    <em>A</em> does not raise or lower the ceiling of <em>B</em>—and the overlap rectangle
    immediately has area <code>width &times; height = P(A) &middot; P(B)</code>.
  </div>

  <div class="principles">
    <div class="principle-card">
      <strong style="color: var(--c-teal);">Independent (Flat Roof)</strong>
      <span><strong>Coin &amp; Die:</strong> Heads doesn&rsquo;t touch the die (33% vs 33%).<br />
      <strong>Hearts &amp; Face Card:</strong> 3 of 13 Hearts are face cards (23%), and 9 of 39 non-Hearts are too (23%).</span>
    </div>
    <div class="principle-card">
      <strong style="color: var(--c-amber);">Dependent (Stepped Roof)</strong>
      <span><strong>Rain &amp; Umbrella:</strong> Huge jump up (85% vs 10%).<br />
      <strong>Student &amp; Balance:</strong> In credit-default datasets, students carry balances &gt;&nbsp;$1,000 more often (49% vs 28%) &mdash; the exact confounding link behind <a href="#/topic/simpsons-paradox">Simpson&rsquo;s Paradox</a>.</span>
    </div>
    <div class="principle-card">
      <strong style="color: var(--c-crimson);">Disjoint &ne; Independent!</strong>
      <span><strong>Roll 1&ndash;2 vs 5&ndash;6:</strong> Zero overlap creates a <em>cliff</em> from 0% to 50%. Knowing you rolled 1&ndash;2 tells you with 100% certainty that 5&ndash;6 is impossible!</span>
    </div>
    <div class="principle-card">
      <strong style="color: var(--c-purple);">Dependent, Yet Symmetric</strong>
      <span><strong>Urn (No Replacement):</strong> Drawing Red first lowers Draw 2 from 44% to 33% (dependent!), yet <em>before</em> peeking at Draw 1, total <code>P(Draw 2 Red)</code> is still 40% &mdash; what E.&nbsp;T. Jaynes calls <em>exchangeability</em>.</span>
    </div>
  </div>

  <p>
    Notice the union rule too: if you simply added <code>P(A) + P(B)</code>, you would paint
    the dark overlap rectangle <strong>twice</strong>. Subtracting <code>P(A &cap; B)</code>
    once is literally scraping off the second coat of paint.
  </p>

  <p>
    And why aren&rsquo;t these sum and product rules arbitrary textbook axioms? In 1946,
    R.&nbsp;T. Cox proved &mdash; and E.&nbsp;T. Jaynes made the centerpiece of
    <em>Probability Theory: The Logic of Science</em> &mdash; that <strong>any</strong>
    consistent &ldquo;plausible-reasoning robot&rdquo; (one that assigns the same belief
    to identical information and reaches the same conclusion regardless of the order in
    which independent facts arrive) is mathematically forced onto these exact unit-square
    rules of area.
  </p>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Verify the unit-square identities by simulation (6 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="as-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="as-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="as-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(1); n &lt;- 200000
A &lt;- runif(n) &lt; 0.40                         # left slab: width P(A)
B &lt;- ifelse(A, runif(n) &lt; 0.70,              # height inside A: P(B | A)
               runif(n) &lt; 0.25)              # height outside A: P(B | not A)
c(P_A = mean(A), P_B = mean(B),
  P_A_and_B = mean(A &amp; B),
  P_A_or_B  = mean(A | B),                   # = P(A) + P(B) - P(A &amp; B)
  Check_Sum = mean(A) + mean(B) - mean(A &amp; B))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="as-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
        <div class="code-panel-placeholder">Python (<code>numpy</code>) twin coming soon &mdash; this drawer is ready for tabbed <code>R | Python</code> examples as the ML &amp; Data Science tracks expand.</div>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">1.2</span>Conditioning as Scissors: Bayes' Theorem Without Memorizing</h2>
  <p>
    Most people hate Bayes' theorem because it looks like an arbitrary fraction to memorize.
    In the unit square, it isn't a formula at all—it is a pair of <strong>scissors</strong>.
  </p>
  <p>
    Suppose a rare condition <em>D</em> affects only <strong>1%</strong> of people, and a
    screening test catches <strong>95%</strong> of true cases (sensitivity) while falsely
    flagging <strong>5%</strong> of healthy people (false-alarm rate). When a patient tests
    <strong>positive (+)</strong>, all you do is:
  </p>
  <ol>
    <li><strong>Cut away and throw out</strong> every negative outcome (where the test stayed silent).</li>
    <li><strong>Ask what share of the surviving positive area</strong> is actually <em>D</em>.</li>
  </ol>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Bayes' Scissors &mdash; Slice Away Negatives, Zoom Into Positives</span>
      <div class="viz-presets" role="group" aria-label="Preset scenarios">
        <button type="button" class="pill preset-btn" data-preset="med" aria-pressed="true">Medical (1%)</button>
        <button type="button" class="pill preset-btn" data-preset="default" aria-pressed="false">Default (3.3%)</button>
        <button type="button" class="pill preset-btn" data-preset="fraud" aria-pressed="false">Fraud (0.5%)</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-bayes" class="viz-canvas" style="height: 280px;"
        aria-label="Animated unit square demonstrating Bayes' theorem by cutting away negative test regions and expanding true and false positives into a 100 percent posterior bar"></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-tp"></span>True Positive (D &amp; +)</span>
        <span class="legend-item"><span class="swatch" id="sw-fp"></span>False Positive (no D &amp; +)</span>
        <span class="legend-item"><span class="swatch" id="sw-neg"></span>Cut away (&minus; test)</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-primary" id="scissors-btn" aria-pressed="false">
          &#9986; Apply Scissors: Condition on (+)
        </button>
        <button type="button" class="btn-secondary" id="bayes-add-test">+1 Positive Test</button>
        <button type="button" class="btn-secondary" id="bayes-reset-tests" hidden>Reset (1 test)</button>
      </div>
      <div class="viz-readout" id="bayes-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label"><span>Base Rate P(D)</span><span class="control-val" id="val-pd">1.0%</span></div>
        <input id="sl-pd" type="range" min="0.5" max="50" step="0.1" value="1.0" />
      </div>
      <div class="control-item">
        <div class="control-label"><span>Sensitivity P(+ | D)</span><span class="control-val" id="val-sens">95.0%</span></div>
        <input id="sl-sens" type="range" min="50" max="99.9" step="0.1" value="95.0" />
      </div>
      <div class="control-item">
        <div class="control-label"><span>False Alarm P(+ | not D)</span><span class="control-val" id="val-fpr">5.0%</span></div>
        <input id="sl-fpr" type="range" min="0.5" max="30" step="0.1" value="5.0" />
      </div>
    </div>
    <div class="eq-bridge" id="bayes-eq"></div>
  </div>

  <div class="aha-box">
    <span class="aha-label">Why Base-Rate Neglect Tricks Humans</span>
    Look at the <strong>Medical (1%)</strong> preset before you press the scissors: the
    crimson <em>D</em> slab is razor-thin (1% wide), while the healthy region is <strong>99%
    wide</strong>. Even a tiny 5% slice off a gigantic 99% block creates a much bigger area
    of false alarms (<code>4.95%</code>) than a 95% slice off a tiny 1% block (<code>0.95%</code>).
    When you press the scissors, that imbalance hits you right between the eyes—exact
    posterior precision is only <strong>16.1%</strong>!
  </div>

  <p>
    Try clicking the <strong>Default (3.3%)</strong> preset right after—it illustrates the
    exact geometric warning explored later in <a href="#/topic/regression-odds-and-roc">Regression, Odds &amp; ROC</a>:
    a high ROC-AUC classifier can still suffer surprisingly low <strong>Precision</strong> when
    defaults or frauds are rare.
  </p>

  <div class="aha-box">
    <span class="aha-label">Probability Lives in Background Information <em>I</em> &amp; Adds in Decibels</span>
    Picture two doctors examining the <em>exact same patient</em>: one runs general screening
    ($I_1$: 1% base rate, <code>&minus;20.0 dB</code>), while the other sees symptomatic
    referrals ($I_2$: 25% base rate, <code>&minus;4.8 dB</code>). Their unit squares differ
    because probability lives in <strong>our state of information $I$</strong>, not painted
    physically onto the patient (what Jaynes called the <em>Mind Projection Fallacy</em>).
    Writing odds in <strong>decibels</strong> ($10\log_{10}\text{odds}$, the
    Turing&ndash;Good&ndash;Jaynes scale) turns repeated Bayes updating into plain addition:
    on <strong>Medical (1%)</strong>, every independent positive test adds the exact same
    <code>+12.8 dB</code> step. Click <strong>+1 Positive Test</strong> above to climb
    straight out of the <code>&minus;20.0 dB</code> hole (<code>&minus;7.2 dB</code> &rarr;
    <code>+5.6 dB</code> &rarr; <code>+18.4 dB</code>). David MacKay
    (<em>Information Theory, Inference, and Learning Algorithms</em>, Ch.&nbsp;2&ndash;3)
    writes this exact same additive log-evidence in <strong>bits</strong>
    ($\log_2\text{odds}$, where doubling odds = <code>+1 bit</code>), connecting Bayes
    directly to information theory.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Bayes' scissors &amp; decibels in 7 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="as-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="as-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="as-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>p_D  &lt;- 0.01;  sens &lt;- 0.95;  fpr &lt;- 0.05
TP   &lt;- p_D * sens                    # surviving true-positive area
FP   &lt;- (1 - p_D) * fpr               # surviving false-positive area
P_D_given_pos &lt;- TP / (TP + FP)       # 0.1610 (16.1%)
prior_dB &lt;- 10 * log10(p_D / (1 - p_D))  # -20.0 dB base-rate hole
step_dB  &lt;- 10 * log10(sens / fpr)       # +12.8 dB per positive test
prior_dB + step_dB                       # -7.2 dB (16.1%); +2 tests = +5.6 dB (78.5%)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="as-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
        <div class="code-panel-placeholder">Python twin coming soon &mdash; switch back to the R tab to run the exact area-ratio calculation.</div>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">1.3</span>Area Equals Long-Run Frequency: The Monte Carlo Dartboard</h2>
  <p>
    So far, probability has been static paint. Where does randomness come in? Imagine
    throwing blindfolded darts uniformly onto the exact same unit square from Section 1.2.
    Because every spot is equally likely, the <strong>fraction of positive darts that land in
    the True Positive strip</strong> must settle onto the exact geometric ratio
    <code>P(D | +)</code>.
  </p>
  <p>
    This dartboard is synced live with your sliders above—adjust the Base Rate or False
    Alarm rate, then rain darts to watch simulation chase geometry:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Monte Carlo Dartboard &mdash; Live Convergence to Exact Area</span>
      <span class="viz-readout" id="mc-readout">0 darts</span>
    </div>
    <div class="viz-body">
      <canvas id="canvas-mc" class="viz-canvas" style="height: 270px;"
        aria-label="Split canvas showing random darts landing on the Bayes unit square on the left and the running empirical fraction P-hat(D given positive) converging to the exact area ratio on the right"></canvas>
    </div>
    <div class="viz-actions">
      <div class="action-group">
        <button type="button" class="btn-secondary" id="mc-10">+10 Darts</button>
        <button type="button" class="btn-secondary" id="mc-250">+250 Darts</button>
        <button type="button" class="btn-secondary" id="mc-auto" aria-pressed="false">Auto-Rain</button>
        <button type="button" class="btn-secondary" id="mc-reset">Reset</button>
      </div>
      <div class="viz-readout" id="mc-estimate">Waiting for positive darts&hellip;</div>
    </div>
  </div>

  <p>
    Notice how wildly $\widehat{P}(D \mid +)$ jumps during the first few dozen darts
    (especially when <em>D</em> is rare and positive hits trickle in slowly!), then tightens
    calmly onto the dashed theoretical line as the sample grows. That shrinking wobble foreshadows
    <a href="#/topic/convolution-and-clt">Convolution &amp; the CLT</a> and the
    <a href="#/topic/lln-and-clt">LLN &amp; CLT Microscope</a>.
  </p>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Throw 50,000 darts in 7 lines</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="as-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="as-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="as-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 50000
p_D &lt;- 0.01; sens &lt;- 0.95; fpr &lt;- 0.05
D   &lt;- runif(n) &lt; p_D                         # x-coordinate: true status
pos &lt;- ifelse(D, runif(n) &lt; sens,             # y-coordinate inside D
                 runif(n) &lt; fpr)              # y-coordinate outside D
mean(D[pos])                                  # filter to (+) darts, take share in D!
# Exact area ratio: (p_D * sens) / (p_D * sens + (1 - p_D) * fpr)</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="as-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
        <div class="code-panel-placeholder">Python (<code>numpy</code>) twin coming soon &mdash; R tab holds the verified Monte Carlo simulation.</div>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">1.4</span>Check Your Intuition</h2>
  <p>
    Two quick sanity checks—try answering from the <em>picture in your head</em> before
    clicking:
  </p>

  <div class="quiz-card" data-answer="b">
    <p class="quiz-q">
      1. In the Unit Square from Section 1.1, which visual feature proves that Events
      <em>A</em> and <em>B</em> are <strong>independent</strong>?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        The two events have the exact same total area: <code>P(A) = P(B)</code>.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        The top edge of <em>B</em> runs straight across the wall of <em>A</em> with no step up or down.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Events <em>A</em> and <em>B</em> do not overlap at all (<code>P(A &cap; B) = 0</code>).
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-answer="c">
    <p class="quiz-q">
      2. On the rare <strong>Medical (1%)</strong> preset (95% sensitivity, 5% false alarm),
      suppose a cheaper lab kit accidentally <strong>doubles the false-alarm rate</strong>
      from 5% to 10%. Roughly what happens to <code>P(D | +)</code>?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It drops slightly, from 16% to about 14%.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It barely changes because sensitivity is still 95%.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It gets cut nearly in half, from ~16% down to ~9%.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
