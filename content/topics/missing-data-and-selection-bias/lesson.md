<section class="prose">
  <h2><span class="sec-num">01</span>Cropping the Corner: Berkson&rsquo;s Paradox &amp; Collider Scissors</h2>
  <p>
    In <a href="#/topic/area-and-scissors">Probability as Area &amp; Conditioning as Scissors</a>,
    you used Bayes scissors to slice away impossible outcomes intentionally. What happens when
    <em>the data-collection pipeline itself</em> secretly wields the scissors? Imagine
    measuring two completely unrelated traits across a population&mdash;say,
    <strong>Talent</strong> $X \sim \mathcal{N}(0, 1)$ and <strong>Luck</strong>
    $Y \sim \mathcal{N}(0, 1)$&mdash;whose scatter cloud forms a symmetric round disk with
    zero linear correlation ($r \approx 0$ in
    <a href="#/topic/covariance-and-correlation">Covariance &amp; Correlation as Shadow Geometry</a>).
  </p>
  <p>
    Now apply a selection gate that keeps only observations in the upper-right corner,
    $S = \mathbb{1}(X + Y > c)$: an elite university admits applicants high in talent
    <em>or</em> luck; a hospital admits patients suffering from condition $X$ <em>or</em>
    condition $Y$. Drag the diagonal blade directly on the canvas (or tap a preset) and watch
    a sharp negative slope materialize among the survivors&mdash;even when $X$ and $Y$ never
    interacted at all!
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Talent vs. Luck Corner Cropper &mdash; Berkson&rsquo;s Paradox</span>
      <div class="viz-presets" role="group" aria-label="Collider selection gate presets">
        <button type="button" class="pill sel1-preset" data-c="-4.0" aria-pressed="false">No Filter</button>
        <button type="button" class="pill sel1-preset" data-c="0.0" aria-pressed="false">Hospital Berkson</button>
        <button type="button" class="pill sel1-preset" data-c="1.2" aria-pressed="true">Elite Admissions</button>
        <button type="button" class="pill sel1-preset" data-c="2.33" aria-pressed="false">Extreme Top 5%</button>
        <button type="button" class="pill sel1-act" id="btn-sel1-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-sel-berkson" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel interactive Berkson paradox scatter plot. Left panel shows independent Talent X and Luck Y points sliced by a draggable diagonal Bayes scissors threshold line X + Y = c with a negative amber regression line fitted through surviving upper-right points. Right panel plots the exact induced survivor correlation curve versus threshold c alongside the current sample correlation."></canvas>
      <div class="legend-row">
        <span class="legend-item"><span class="swatch" id="sw-sel1-surv"></span>Selected survivors ($X + Y > c$)</span>
        <span class="legend-item"><span class="swatch" id="sw-sel1-drop"></span>Cropped / unobserved</span>
        <span class="legend-item" data-hl="survivor-corr"><span class="swatch" id="sw-sel1-reg"></span>Survivor OLS slope ($\hat{r}_{\mathrm{surv}}$)</span>
        <span class="legend-item" data-hl="collider-gate"><span class="swatch" id="sw-sel1-cut"></span>Selection gate $X + Y = c$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="sel1-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="collider-gate">
        <div class="control-label">
          <span>Selection gate $c$ (keep $X + Y > c$)</span>
          <span class="control-val" id="val-sel1-c">1.20</span>
        </div>
        <input id="sl-sel1-c" type="range" min="-3.50" max="2.80" step="0.05" value="1.20" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>True population correlation $\rho_0$</span>
          <span class="control-val" id="val-sel1-rho">0.00</span>
        </div>
        <input id="sl-sel1-rho" type="range" min="-0.40" max="0.80" step="0.05" value="0.00" />
      </div>
    </div>
    <div class="eq-bridge" id="sel1-eq"></div>
  </div>

  $$\begin{aligned}
  X \perp\!\!\!\perp Y &\;\not\!\!\implies\; X \perp\!\!\!\perp Y \mid \hl{collider-gate}{crimson}{(X + Y > c)} \\[4pt]
  \hl{survivor-corr}{amber}{r_{\mathrm{surv}}(c)} &= \frac{-\delta(t)}{2 - \delta(t)}, \qquad t = \frac{c}{\sqrt{2}}, \qquad \delta(t) = \lambda(t)\bigl(\lambda(t) - t\bigr)
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">Explaining Away: Why Colliders Open Fake Pathways</span>
    Here $\lambda(t) = \phi(t) / \bigl(1 - \Phi(t)\bigr)$ is the inverse Mills ratio of the
    standard normal. Rotating the square by $45^\circ$ reveals the secret geometry: the sum
    $U = (X + Y)/\sqrt{2}$ and difference $V = (X - Y)/\sqrt{2}$ are independent
    $\mathcal{N}(0, 1)$ coordinates. Slicing $U > t$ crushes $\mathrm{Var}(U)$ by
    $\delta(t)$ while leaving $\mathrm{Var}(V) = 1$ untouched, flattening the round cloud into
    a diagonal ribbon tilted at $-45^\circ$. At $c = 0$ (keeping the top half), $r$ plunges
    from $0$ to $-1/(\pi - 1) \approx -0.467$ (simulated $-0.469$); at $c = 1.20$ (top 19.8%),
    $r = -0.642$; at $c = 2.33$ (top 5.1%), $r = -0.758$! Foreshadowing
    <a href="#/topic/causal-dags-confounding">Causal DAGs, Backdoors &amp; do-Calculus</a>,
    $S$ is a <strong>collider</strong> ($X \to S \leftarrow Y$): conditioning on it
    &ldquo;explains away&rdquo; one cause when the other is low. <strong>Zero Lies caveat:</strong>
    dragging $\rho_0$ to $+0.40$ proves selection bias does not merely break independence&mdash;it
    can invert a genuinely <em>positive</em> population correlation into a phantom negative one
    among survivors, echoing the reversal warning foreshadowed in
    <a href="#/topic/simpsons-paradox">Simpson&rsquo;s Paradox: Hidden Walls &amp; Lurking Slabs</a>.
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Exact vs. simulated Berkson collider correlation (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="sel-1-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="sel-1-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="sel-1-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 20000
x &lt;- rnorm(n); y &lt;- rnorm(n)
for (c_val in c(-4.0, 0.0, 1.2, 2.33)) {
  keep &lt;- (x + y) &gt; c_val; t_v &lt;- c_val / sqrt(2)
  lam &lt;- dnorm(t_v) / pnorm(t_v, lower.tail = FALSE)
  del &lt;- lam * (lam - t_v)
  cat(sprintf("c=%5.2f  keep=%.3f  r_sim=%+.3f  r_exact=%+.3f\n", c_val, mean(keep), cor(x[keep], y[keep]), -del / (2 - del)))
}</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="sel-1-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import math, numpy as np
rng = np.random.default_rng(42); n = 20000
x, y = rng.standard_normal(n), rng.standard_normal(n)
for c_val in (-4.0, 0.0, 1.2, 2.33):
    keep = (x + y) &gt; c_val; t_v = c_val / math.sqrt(2)
    lam = (math.exp(-0.5 * t_v * t_v) / math.sqrt(2 * math.pi)) / (0.5 * math.erfc(t_v / math.sqrt(2)))
    del_v = lam * (lam - t_v)
    print(f"c={c_val:5.2f}  keep={keep.mean():.3f}  r_sim={np.corrcoef(x[keep], y[keep])[0,1]:+.3f}  r_exact={-del_v/(2-del_v):+.3f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">02</span>Invisible Failures: Abraham Wald&rsquo;s Bullet Holes &amp; Truncated Tails</h2>
  <p>
    During World War&nbsp;II, analysts examined returning Allied bombers covered in bullet holes
    along the fuselage and wings, with eerily few holes in the engines or cockpit. Their first
    instinct was to bolt extra armor where the holes clustered most densely. Statistician
    <strong>Abraham Wald</strong> immediately spotted the missing data: the planes in the
    hangar were the <em>survivors</em>. The missing bullet holes on the engines and cockpit
    were not proof of toughness&mdash;they were sitting on the planes that never made it home.
  </p>
  <p>
    Start on <strong>Returning Only</strong> to see the hangar dataset an analyst actually
    receives, where fuselage (56.0%) and wings (41.7%) dominate the hit map. Then click
    <strong>Both Overlaid</strong> or <strong>Reveal Downed</strong> to restore the truncated
    failures and watch the armor priority invert completely toward the engines and cockpit:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Abraham Wald&rsquo;s Hit-Map &mdash; Survivorship Bias &amp; Armor Priority</span>
      <div class="viz-presets" role="group" aria-label="Survivorship view and flak severity presets">
        <button type="button" class="pill sel2-view" data-view="returning" aria-pressed="true">Returning Only</button>
        <button type="button" class="pill sel2-view" data-view="both" aria-pressed="false">Both Overlaid</button>
        <button type="button" class="pill sel2-view" data-view="downed" aria-pressed="false">Reveal Downed</button>
        <button type="button" class="pill sel2-preset" data-leth="0.92" aria-pressed="false">Severe Flak</button>
        <button type="button" class="pill sel2-preset" data-leth="0.55" aria-pressed="false">Light Flak</button>
        <button type="button" class="pill sel2-act" id="btn-sel2-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-sel-wald" class="viz-canvas" style="height: 350px;"
        aria-label="Two-panel survivorship bias visualization. Left panel draws a top-down bomber aircraft silhouette displaying observed teal bullet holes on returning planes and hidden crimson fatal hits on downed planes across fuselage, wings, engines, cockpit, and tail. Right panel compares observed survivor hit share against true fatal downed probability per zone, plus a truncated versus true fleet survivability bar."></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="wald-obs-share"><span class="swatch" id="sw-sel2-surv"></span>Returning plane hits (observed)</span>
        <span class="legend-item" data-hl="wald-zone-survival"><span class="swatch" id="sw-sel2-down"></span>Downed plane hits (invisible)</span>
        <span class="legend-item"><span class="swatch" id="sw-sel2-true"></span>True fleet survivability</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="sel2-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item" data-hl="wald-zone-survival">
        <div class="control-label">
          <span>Engine/cockpit hit lethality (chance a hit downs the plane)</span>
          <span class="control-val" id="val-sel2-leth">0.92</span>
        </div>
        <input id="sl-sel2-leth" type="range" min="0.25" max="0.98" step="0.01" value="0.92" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Total sorties simulated $N$</span>
          <span class="control-val" id="val-sel2-n">600</span>
        </div>
        <input id="sl-sel2-n" type="range" min="200" max="1200" step="50" value="600" />
      </div>
    </div>
    <div class="eq-bridge" id="sel2-eq"></div>
  </div>

  $$\hl{wald-obs-share}{teal}{\mathbb{P}(\text{Hit in } z \mid \text{Survived})} = \frac{\hl{wald-zone-survival}{crimson}{\mathbb{P}(\text{Survived} \mid \text{Hit in } z)}\,\mathbb{P}(\text{Hit in } z)}{\mathbb{P}(\text{Survived})}$$

  <div class="aha-box">
    <span class="aha-label">Inverting Bayes&rsquo; Rule Exposes the Missing Denominator</span>
    Rearranging Bayes&rsquo; scissors solves for the fatal failure probability that never lands
    on your runway. In our simulation (10,000 sorties), engines take 12% of incoming hits and
    the cockpit takes 8%, yet because hits there are 90% and 94% fatal respectively, returning
    planes show just <strong>1.7%</strong> engine hits and <strong>0.7%</strong> cockpit hits!
    Meanwhile, surviving fuselage hits inflate from 45% of real fire to <strong>56.0%</strong>
    of observed holes, and wing hits jump from 35% to <strong>41.7%</strong>. Survivorship bias
    appears everywhere data are filtered by survival: mutual-fund average returns (closed funds
    vanish), startup advice (failed founders do not write memoirs), and clinical efficacy trials
    (dropouts disappear). <strong>Zero Lies caveat:</strong> this hit-map is a simplified
    conceptual illustration inspired by Abraham Wald&rsquo;s 1943 Statistical Research Group
    memo. In reality, Wald assumed incoming gunfire density was roughly <em>uniform per square
    foot</em> and solved for conditional survival using hit-counts per area&mdash;if an enemy
    actually aimed exclusively at empty wingtips, low engine hits would not imply lethality.
    Missing data can only be inverted with an explicit physical assumption about the unseen tail!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Wald survivorship inversion across aircraft zones (7 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="sel-2-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="sel-2-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="sel-2-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 10000; zones &lt;- c("Fuselage", "Wings", "Engine", "Cockpit")
z &lt;- sample(zones, n, replace = TRUE, prob = c(0.45, 0.35, 0.12, 0.08))
p_surv &lt;- c(Fuselage = 0.90, Wings = 0.85, Engine = 0.10, Cockpit = 0.05)
ret &lt;- runif(n) &lt; p_surv[z]
obs_share &lt;- prop.table(table(z[ret])[zones])
fatal_rate &lt;- sapply(zones, function(k) mean(!ret[z == k]))
print(round(rbind(obs_survivor = obs_share, fatal_prob = fatal_rate), 3))</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="sel-2-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); n = 10000
zones = np.array(["Fuselage", "Wings", "Engine", "Cockpit"])
p_surv = {"Fuselage": 0.90, "Wings": 0.85, "Engine": 0.10, "Cockpit": 0.05}
z = rng.choice(zones, size=n, p=[0.45, 0.35, 0.12, 0.08])
ret = rng.random(n) &lt; np.array([p_surv[k] for k in z])
obs = {str(k): round(float(np.mean(z[ret] == k)), 3) for k in zones}
fat = {str(k): round(float(np.mean(~ret[z == k])), 3) for k in zones}
print("obs_survivor:", obs, "\nfatal_prob:  ", fat)</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">03</span>MCAR, MAR, or MNAR? When Weighting Saves You&mdash;and When It Cannot</h2>
  <p>
    Before fixing missing data, statisticians classify <em>why</em> an entry vanished using
    Rubin&rsquo;s three-tier taxonomy. Let $M \in \{0, 1\}$ indicate whether outcome $Y$ is
    missing ($M = 1$) or observed ($M = 0$), and let $Z$ be a fully observed covariate such as
    age group ($Z = 0$ Younger, $\mu_0 = 40$; $Z = 1$ Older, $\mu_1 = 60$; true overall
    $\mathbb{E}[Y] = 50.0$).
  </p>
  <p>
    Switch between the three mechanisms below, toggle <strong>Reveal Hidden</strong> off to feel
    an analyst&rsquo;s real-world blindness, and toggle <strong>Show IPW Weights</strong> to watch
    inverse-probability weighting inflate rare surviving observations by $1/\hat{p}(M=0 \mid Z)$.
    Watch carefully: IPW nails <strong>MCAR</strong> and <strong>MAR</strong>, then hits an
    impenetrable wall under <strong>MNAR</strong>:
  </p>

  <div class="viz-stage">
    <div class="viz-header">
      <span class="viz-title">Missingness Mechanism Lab &mdash; MCAR vs. MAR vs. MNAR</span>
      <div class="viz-presets" role="group" aria-label="Missingness mechanism and display toggles">
        <button type="button" class="pill sel3-mech" data-mech="MCAR" aria-pressed="false">MCAR</button>
        <button type="button" class="pill sel3-mech" data-mech="MAR" aria-pressed="true">MAR (on Z)</button>
        <button type="button" class="pill sel3-mech" data-mech="MNAR" aria-pressed="false">MNAR (on Y)</button>
        <button type="button" class="pill sel3-toggle" id="btn-sel3-reveal" aria-pressed="true">Reveal Hidden</button>
        <button type="button" class="pill sel3-toggle" id="btn-sel3-ipw" aria-pressed="false">Show IPW Weights</button>
        <button type="button" class="pill sel3-act" id="btn-sel3-reseed">Reseed</button>
      </div>
    </div>
    <div class="viz-body">
      <canvas id="canvas-sel-missing" class="viz-canvas" style="height: 355px;"
        aria-label="Two-panel missing data lab. Left panel plots outcome Y across two observed strata Z = 0 and Z = 1, coloring observed points in solid teal and dropped missing points as hollow crimson rings. Right panel compares the complete-case naive mean, inverse-probability weighted IPW mean adjusted for Z, and oracle full-sample mean against the vertical dashed true population mean mu = 50 with standard error whiskers."></canvas>
      <div class="legend-row">
        <span class="legend-item" data-hl="ipw-weight"><span class="swatch" id="sw-sel3-obs"></span>Observed ($M = 0$)</span>
        <span class="legend-item" data-hl="mnar-unseen-y"><span class="swatch" id="sw-sel3-miss"></span>Missing ($M = 1$, hidden)</span>
        <span class="legend-item" data-hl="ipw-estimate"><span class="swatch" id="sw-sel3-ipw"></span>IPW adjusted $\hat{\mu}_{\mathrm{IPW}}(Z)$</span>
        <span class="legend-item"><span class="swatch" id="sw-sel3-true"></span>True mean $\mu = 50$</span>
      </div>
    </div>
    <div class="viz-actions">
      <div class="viz-readout" id="sel3-readout"></div>
    </div>
    <div class="viz-controls">
      <div class="control-item">
        <div class="control-label">
          <span>Mechanism strength (tilt toward $Z$ or $Y$)</span>
          <span class="control-val" id="val-sel3-str">1.80</span>
        </div>
        <input id="sl-sel3-str" type="range" min="0.00" max="2.60" step="0.10" value="1.80" />
      </div>
      <div class="control-item">
        <div class="control-label">
          <span>Target missing fraction</span>
          <span class="control-val" id="val-sel3-rate">40%</span>
        </div>
        <input id="sl-sel3-rate" type="range" min="0.15" max="0.65" step="0.05" value="0.40" />
      </div>
    </div>
    <div class="eq-bridge" id="sel3-eq"></div>
  </div>

  $$\begin{aligned}
  \text{MCAR:}&\quad \mathbb{P}(M = 1 \mid Z, Y) = p_0 \\[3pt]
  \text{MAR:}&\quad \mathbb{P}(M = 1 \mid Z, Y) = \mathbb{P}(M = 1 \mid Z) \\[3pt]
  \text{MNAR:}&\quad \hl{mnar-unseen-y}{crimson}{\mathbb{P}(M = 1 \mid Z, Y) \text{ depends on unseen } Y} \\[4pt]
  \hl{ipw-estimate}{amber}{\hat{\mu}_{\mathrm{IPW}}} &= \frac{\sum_{i: M_i=0} w_i\,Y_i}{\sum_{i: M_i=0} w_i}, \qquad \hl{ipw-weight}{teal}{w_i = \frac{1}{\hat{\mathbb{P}}(M_i = 0 \mid Z_i)}}
  \end{aligned}$$

  <div class="aha-box">
    <span class="aha-label">Zero Lies: No Formula Can Test or Rescue MNAR Alone</span>
    Compare our deterministic 4,000-row experiment (all three drop ~40% of rows; oracle full
    mean is $49.98$): under <strong>MCAR</strong>, the naive mean stays accurate ($49.82$,
    just a wider $\mathrm{SE}$). Under <strong>MAR</strong> (65% missing in $Z = 1$ vs. 15% in
    $Z = 0$), the naive mean collapses to <strong>$45.74$</strong>&mdash;a $-4.26$ bias&mdash;yet
    each surviving stratum remains vertically representative, so IPW snaps the estimate right
    back to <strong>$50.00$</strong>! Under <strong>MNAR</strong> (high-$Y$ values self-censor
    in <em>both</em> strata), the ceiling vanishes everywhere: the naive mean drops to
    <strong>$44.05$</strong>, and even IPW using $Z$ remains stranded at <strong>$47.81$</strong>!
    <strong>Zero Lies caveat:</strong> you cannot statistically distinguish MAR from MNAR using
    only the observed dataset! Two completely different joint distributions&mdash;one MAR and
    one severely MNAR&mdash;produce identical observed distributions $(Z, Y \mid M=0)$ and
    identical missing rates $\mathbb{P}(M=1 \mid Z)$. Rescuing MNAR demands outside domain
    knowledge, explicit sensitivity bounds, or a targeted follow-up sample of non-respondents.
    Always ask <em>what scissor cut the square</em> before trusting any mean, slope, or model!
  </div>

  <details class="code-drawer">
    <summary>Code Twin &mdash; Complete-case vs. IPW across MCAR, MAR, and MNAR (8 lines)</summary>
    <div class="code-tabs" role="tablist" aria-label="Language selector">
      <button type="button" role="tab" class="code-tab" id="sel-3-r-tab" aria-selected="true" tabindex="0">R</button>
      <button type="button" role="tab" class="code-tab" id="sel-3-py-tab" aria-selected="false" tabindex="-1">Python</button>
    </div>
    <div role="tabpanel" aria-labelledby="sel-3-r-tab" tabindex="0">
      <div class="code-panel-inner">
<pre><code>set.seed(42); n &lt;- 4000; z &lt;- rbinom(n, 1, 0.5)
y &lt;- 40 + 20 * z + rnorm(n, 0, 6); sig &lt;- function(u) 1 / (1 + exp(-u))
probs &lt;- list(MCAR = rep(0.60, n), MAR = ifelse(z == 1, 0.35, 0.85), MNAR = sig(0.6 - 0.15 * (y - 50)))
for (nm in names(probs)) {
  obs &lt;- runif(n) &lt; probs[[nm]]; p_hat &lt;- ave(as.numeric(obs), z)
  w &lt;- 1 / p_hat[obs]; mu_ipw &lt;- sum(w * y[obs]) / sum(w)
  cat(sprintf("%-4s  miss=%.3f  full=%.2f  naive=%.2f  IPW_Z=%.2f\n", nm, mean(!obs), mean(y), mean(y[obs]), mu_ipw))
}</code></pre>
      </div>
    </div>
    <div role="tabpanel" aria-labelledby="sel-3-py-tab" hidden="until-found">
      <div class="code-panel-inner">
<pre><code>import numpy as np
rng = np.random.default_rng(42); n = 4000; z = rng.integers(0, 2, n)
y = 40 + 20 * z + rng.normal(0, 6, n); sig = lambda u: 1.0 / (1.0 + np.exp(-u))
probs = {"MCAR": np.full(n, 0.60), "MAR": np.where(z == 1, 0.35, 0.85), "MNAR": sig(0.6 - 0.15 * (y - 50))}
for nm, p in probs.items():
    obs = rng.random(n) &lt; p; p_hat = np.where(z == 1, obs[z == 1].mean(), obs[z == 0].mean())
    w = 1.0 / p_hat[obs]; mu_ipw = float(np.sum(w * y[obs]) / np.sum(w))
    print(f"{nm:4s}  miss={(~obs).mean():.3f}  full={y.mean():.2f}  naive={y[obs].mean():.2f}  IPW_Z={mu_ipw:.2f}")</code></pre>
      </div>
    </div>
  </details>
</section>

<section class="prose">
  <h2><span class="sec-num">04</span>Check Your Intuition</h2>

  <div class="quiz-card" data-quiz-id="sel-q1" data-answer="b">
    <p class="quiz-q">
      1. Talent $X$ and Luck $Y$ are completely independent standard normals
      ($X \perp\!\!\!\perp Y$). An elite fellowship keeps only applicants with $X + Y > 0$
      (the top half). What happens to the correlation between $X$ and $Y$ among fellows?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        It stays at $r = 0$ because cutting a symmetric distribution preserves independence.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        It becomes strongly negative ($r = -1/(\pi - 1) \approx -0.467$), because conditioning on the collider $X + Y > 0$ compresses the sum axis while leaving the difference axis untouched.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        It becomes positive ($r \approx +0.467$), because both high-talent and high-luck people cluster together in the upper-right corner.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="sel-q2" data-answer="c">
    <p class="quiz-q">
      2. Returning aircraft show 56% of observed bullet holes on the fuselage, 42% on the wings,
      and under 2% on the engines. Assuming incoming enemy fire hit all surfaces evenly per unit
      area, what did Abraham Wald conclude?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        Reinforce the fuselage and wings first, because empirical hit frequency proves those zones are targeted most often.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Leave the engines unarmored, because the data show engine hits almost never occur in combat.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Armor the engines and cockpit first&mdash;their missing bullet holes live on the downed planes truncated out of the returning-plane dataset.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>

  <div class="quiz-card" data-quiz-id="sel-q3" data-answer="a">
    <p class="quiz-q">
      3. In a survey of income $Y$, high earners refuse to answer specifically <em>because</em>
      their income $Y$ is high&mdash;even within the same age group $Z$. Can inverse-probability
      weighting (IPW) using only age group $Z$ recover the true mean $\mathbb{E}[Y]$?
    </p>
    <div class="quiz-options">
      <button type="button" class="quiz-opt" data-choice="a">
        No&mdash;this is MNAR (self-censoring on unseen $Y$), so weighting by $Z$ cannot restore the chopped-off upper tail within each age group without external assumptions or follow-up data.
      </button>
      <button type="button" class="quiz-opt" data-choice="b">
        Yes&mdash;as long as you collect a large enough sample size $N$, IPW using $Z$ becomes asymptotically unbiased even when missingness depends on $Y$.
      </button>
      <button type="button" class="quiz-opt" data-choice="c">
        Yes&mdash;you can test for MNAR directly from the observed dataset using a variance ratio check on $Z$.
      </button>
    </div>
    <div class="quiz-feedback"></div>
  </div>
</section>
