# IQaptcha Psychometric Design

> **Status:** Design specification for the measurement engine in `packages/core`.
> **Scope:** Fluid intelligence screening with a short adaptive test of freshly generated items, drawn from four procedural engines across calibrated difficulty tiers. There is no fixed item bank. Target 45–90 seconds.
> **Read this first:** IQaptcha is an open-source, speeded *screening* instrument. It is not a clinical IQ test, not a substitute for a validated battery such as the WAIS/WISC, and its scores should never be used for high-stakes decisions (employment, education, health). See [Honest limitations & ethics](#9-honest-limitations--ethics).

---

## 1. What IQaptcha measures

IQaptcha uses the **Cattell–Horn–Carroll (CHC)** model of cognitive abilities as its organizing framework. The battery deliberately samples a narrow band of reasoning abilities that can be assessed with **non-verbal, culture-reduced, procedurally generated** items:

| CHC broad ability | Code | How IQaptcha samples it |
|---|---|---|
| Fluid reasoning | $G_f$ | Inductive/deductive rule discovery in novel geometric matrices and series |
| Visual-spatial processing | $G_v$ | Mental rotation of asymmetric figures and 3D-projected cubes; spatial transformations of flashed grids |
| Visual working memory | $G_{wm}$ (visuospatial sketchpad) | Brief visual flash of a grid, followed by a transformed-state match |
| Processing speed | $G_s$ (behavioral indicator only) | Server-measured response latency relative to item time budgets |

Nothing in the scored content depends on vocabulary, arithmetic, cultural knowledge, or memorized trivia. Instructions are short, generic, and presented by the widget in plain language; the puzzles themselves contain no text.

**Composite score.** The primary reported score is a single latent ability estimate $\theta$ on the fluid-reasoning / visual-reasoning composite, expressed on the conventional IQ metric ($\mu = 100$, $\sigma = 15$). Four **indicative subscores** are also reported (see §6.4).

**What this is not.** The score is an estimate of performance on *this speeded, multiple-choice, non-verbal battery*, not of general intelligence $g$ in a broad sense. A person with strong verbal ability but weaker visuospatial reasoning will score lower than a full-scale IQ battery would suggest — and vice versa.

---

## 2. Test battery: four procedural puzzle engines

Every item is generated at request time from a random 32-bit seed. There is no fixed question bank to leak or memorize. Each item has **one correct answer and three distractors**. The correct answer's position is shuffled per item.

### 2.1 Raven-style progressive matrices (`matrix`)

A 3×3 matrix of abstract tiles; the bottom-right tile is missing. The user selects the tile that completes the pattern. Rules are geon-like (spatial relations among abstract elements; cf. Carpenter, Just & Shell, 1990) and are layered by tier:

| Tiers | Variant | Rules the examinee must induce |
|---|---|---|
| 1 | Progression | **Rotation:** the marked polygon rotates by 45° across each column |
| 2 | Progression | **Count:** inner dots increase by one across the row (or down the column) |
| 3 | Progression | **Rotation + Count:** 45° column rotation; dots increment down rows |
| 4 | Progression | **Rotation + Count + Fill inversion:** add a checkerboard hollow/solid fill rule |
| 5 | Progression | **Two-axis rotation + Count + Fill parity:** different rotation increments per row and column (30°/60° and ±45°); dots increase down rows; fill follows a checkerboard parity |
| 6 | Progression | **Reflection + Count + Fill:** asymmetric "pennant" figures alternate horizontal mirror state by cell parity; dots increase through the grid; fill parity by column |
| 7 | Overlay XOR | **Boolean XOR (4 features):** each row and column satisfies `cell₃ = cell₁ XOR cell₂` over a 2×2 feature grid |
| 8 | Overlay XOR | Same XOR rule over 6 features (3×2) |
| 9 | Overlay XOR | Same XOR rule over 8 features (4×2) |
| 10 | Overlay XOR | Same XOR rule over 9 features (3×3), denser feature vectors and always-subtle distractors |

*Construction.* For progression items, each cell is rendered from an attribute tuple `(rotation, dots, fill)` (tier 6: `mirrored, dots, fill`) computed by closed-form row/column rules. For XOR items, random row vectors $R_0,R_1$ and column vectors $C_0,C_1$ are drawn with $R_2=R_0\oplus R_1$, $C_2=C_0\oplus C_1$, and every cell is $A_{r,c}=R_r\oplus C_c$; the missing tile is $A_{2,2}=R_2\oplus C_2$. Consequently every row **and** every column follows the XOR rule.

*Distractors.* Progression: one-attribute perturbations (off-by-one rotation step, wrong dot count, flipped fill, wrong mirror state) and two-attribute combinations. XOR: the OR instead of XOR (no cancellation), single-bit flips, and "visible-cell" lures, chosen to be plausible and mutually distinct.

### 2.2 Mental rotation & 3D cube rotation (`rotation`)

The stem shows a reference figure; the user selects the option that is the **same figure rotated**, not mirrored or altered.

| Tiers | Variant | Task |
|---|---|---|
| 1–6 | Asymmetric polygon | A jittered 5–8-vertex polygon with irregular vertex radii and an off-center accent pip. The stem shows the base figure; options show rotated copies. One option is the correct rotation. Distractors: horizontally mirrored copies at other rotations, and a copy with one vertex radius subtly altered. |
| 7–10 | 3D-projected cube | An isometric cube shows three mutually adjacent faces, each carrying a rotation-invariant glyph. Rotating the cube 120° about the axis through the visible corner and its opposite cycles the three faces. Exactly one option is a cyclic (even) permutation of the reference faces; the three distractors are the odd permutations (mirror images of the cube). |

Higher tiers use more vertices, more uniform radii (less salient asymmetry), tighter rotation clusters across options, subtler vertex perturbations, and (in the cube variant) more visually confusable glyphs. Distractor construction is exhaustive in the cube variant: of the three even permutations of three faces, the identity is the reference and one non-identity even permutation is the key; all three odd permutations are the distractors. The polygon generator rejects any vertex-radius sequence that is cyclically equivalent to its reverse.

*Why a 2D polygon rotation is a legitimate $G_v$ item.* With irregular radii, mirrored copies cannot be superimposed by any rotation; a correct response requires encoding the shape's handedness and tracking it under rotation. The accent pip adds an orientation landmark but does not remove the need to compare the radial sequence.

### 2.3 Abstract pattern & sequence induction (`series`)

Four figures are shown left to right; the fifth slot is unknown. The user picks the figure that comes next. Each figure is a regular $n$-gon with an accent pip at one vertex (to make rotation visible), 0–5 inner dots, and a hollow/solid fill. The active rules by tier are:

| Tier | Sides | Rotation step | Dots | Fill |
|---|---|---|---|---|
| 1 | +1 | — | constant | alternates |
| 2 | +1 | +90° | constant | constant |
| 3 | +1 | +45° | constant | alternates |
| 4 | +1 | +60° | +1 per step | constant |
| 5 | +1 | +45° | +1 per step | constant |
| 6 | +1 | +60° | alternates 1/0 | alternates with dots |
| 7 | +1 | +30° | alternates | alternates |
| 8 | +1 | +45° | +1 per step | alternates |
| 9 | +1 | +30° | +1 per step | alternates |
| 10 | +1 | +30° | alternates | alternates |

Starting values and alternating phases are randomized. Distractors each violate one or two active rules (off-by-one rotation step, wrong rotation direction, wrong side count, wrong dot count, wrong fill parity) while holding inactive attributes at the key value.

### 2.4 Visual working memory: flash-and-transform (`memory`)

A grid of lit cells is flashed for `flashMs` (1.25–1.7 s, shrinking by 50 ms per tier), then hidden. The user selects the grid showing the lit cells **after a stated transformation** (no options are in the DOM during the flash):

| Tier | Grid | Lit cells | Flash | Transformation | Response window |
|---|---|---|---|---|---|
| 1 | 3×3 | 3 | 1700 ms | rotate 90° CW | 13.0 s |
| 2 | 3×3 | 3 | 1650 ms | rotate 180° | 12.5 s |
| 3 | 3×3 | 4 | 1600 ms | flip horizontally | 12.0 s |
| 4 | 4×4 | 5 | 1550 ms | rotate 90° CW | 12.0 s |
| 5 | 4×4 | 6 | 1500 ms | rotate 180° | 11.5 s |
| 6 | 4×4 | 6 | 1450 ms | flip vertically | 11.0 s |
| 7 | 4×4 | 6 | 1400 ms | transpose (reflect across main diagonal) | 11.0 s |
| 8 | 4×4 | 7 | 1350 ms | rotate 90° CCW | 10.5 s |
| 9 | 5×5 | 8 | 1300 ms | transpose | 10.0 s |
| 10 | 5×5 | 9 | 1250 ms | rotate 90° CW | 9.5 s |

*Distractors:* the untransformed original, the inverse transformation (e.g., rotated the wrong way), a different plausible transformation, and a single-cell-swap near-miss. Patterns are rejected if they are invariant under the requested transformation.

*Why not a literal N-back?* A valid N-back manipulation requires many trials and a long session; in a 30–60 s gate, one trial is unreliable and a single hit/miss is heavily contaminated by guessing. Flash-and-transform is a single-trial visuospatial working-memory span task: it preserves the "hold a pattern briefly, manipulate it, match it" demand while fitting the session. We therefore call it a visual working-memory flash item, not a clinical N-back index.

### 2.5 Time budgets

Each item has a strict server-enforced budget. Timeouts are graded incorrect and flagged.

| Type | Budget at tier 1 | Budget at tier 10 | Formula |
|---|---|---|---|
| `matrix` | 24.0 s | 15.0 s | `24000 − 1000·(t−1)` ms |
| `rotation` | 20.0 s | 13.7 s | `20000 − 700·(t−1)` ms |
| `series` | 20.0 s | 13.7 s | `20000 − 700·(t−1)` ms |
| `memory` | 14.7 s | 9.75 s | `flashMs + (13000 − 500·(t−1))` ms |

The server applies a **1200 ms grace window** for network/render latency. Any answer received after `budget + grace` is treated as a timeout regardless of content.

---

## 3. Item calibration

### 3.1 Difficulty tiers

Ten tiers span IQ 75 to 155. Tiers are denser around the population mean (95, 100, 105) where most examinees and most information demand lie, and step by 10 IQ points in the tails:

| Tier | Target IQ | Difficulty $b_t$ (logits) | Nominal pass at $\theta = b_t$ |
|---|---|---|---|
| 1 | 75 | −1.667 | 50% |
| 2 | 85 | −1.000 | 50% |
| 3 | 95 | −0.333 | 50% |
| 4 | 100 | 0.000 | 50% |
| 5 | 105 | 0.333 | 50% |
| 6 | 115 | 1.000 | 50% |
| 7 | 125 | 1.667 | 50% |
| 8 | 135 | 2.333 | 50% |
| 9 | 145 | 3.000 | 50% |
| 10 | 155 | 3.667 | 50% |

$$b_t = \frac{\text{IQ}_t - 100}{15}$$

The actual item difficulty adds a seeded within-tier jitter of ±0.08 logits so that consecutive items at the same tier are not psychometrically identical. The **nominal** tier value $b_t$ drives tier selection; the **actual** item $b$ is used in scoring.

### 3.2 Discrimination

Two-parameter logistic discrimination is set per puzzle family and tier, with a small seeded jitter of ±0.05:

| Type | Base $a$ | Tier adjustment | Resulting range |
|---|---|---|---|
| `matrix` | 2.20 | $\times(1.07 - 0.02\,(t-1))$ | 1.91–2.40 |
| `rotation` | 1.95 | same | 1.69–2.14 |
| `series` | 2.05 | same | 1.77–2.24 |
| `memory` | 1.65 | same | 1.42–1.82 |

Matrix and series items carry the most information per response; visual working-memory items are noisier (single flash, memory decay) and therefore receive lower discrimination, which correctly gives them less weight in the composite. Higher tiers are slightly less discriminating because careless slips increase on harder material.

> **Calibration status.** These are *a-priori, theory-driven* parameters, not empirical norms from a large standardization sample. The Monte Carlo validation in §8 shows that the estimator behaves as intended when the model holds. A public deployment that wants to report norm-referenced scores must recalibrate item parameters and score distributions on a representative sample. The API and docs must never present these scores as clinically validated.

---

## 4. The 2PL IRT model

For item $i$ with discrimination $a_i$ and difficulty $b_i$, the probability of a correct response given latent ability $\theta$ is

$$P_i(\theta) = \Pr(X_i = 1 \mid \theta) = \frac{1}{1 + e^{-a_i(\theta - b_i)}}.$$

The item information function is

$$I_i(\theta) = a_i^2 \, P_i(\theta)\bigl(1 - P_i(\theta)\bigr),$$

which peaks at $\theta = b_i$ with value $a_i^2/4$.

We use the **2PL** model as specified: no guessing parameter. With four options, guessing produces a non-zero lower asymptote, which a 2PL treats as low ability. Three design choices keep pure guessing from being a viable strategy: (a) a test requires correct answers across changing content, so random guessing has a negligible chance of passing every item; (b) rapid responses are flagged and can invalidate the session; (c) timeouts count as incorrect. A 3PL extension is a natural future calibration step.

### 4.1 Ability estimation: EAP with a weakly informative prior

After each response we compute the **expected a posteriori** (EAP) estimate over a fixed quadrature grid $\theta \in [-5, 5]$ in steps of 0.05 (201 points):

$$\log w_j = \log \phi\!\left(\frac{\theta_j}{1.8}\right) + \sum_{i=1}^{n} \Bigl[x_i \log P_i(\theta_j) + (1 - x_i)\log\bigl(1 - P_i(\theta_j)\bigr)\Bigr]$$

$$\hat\theta_{\text{EAP}} = \frac{\sum_j \theta_j w_j}{\sum_j w_j}, \qquad \text{SD}_{\text{post}} = \sqrt{\frac{\sum_j (\theta_j - \hat\theta_{\text{EAP}})^2 w_j}{\sum_j w_j}}, \qquad w_j \propto e^{\log w_j - \max \log w}.$$

The prior is $\theta \sim \mathcal{N}(0,\,1.8^2)$: broader than the population distribution ($\sigma=1$) so that estimates are not strongly pulled to 100, but proper so that all-correct and all-wrong response patterns still yield finite estimates. EAP is used instead of maximum likelihood because (a) MLE is infinite for perfect response vectors, which occur routinely in a short test, and (b) EAP minimises expected squared error and yields a direct posterior SD for the confidence interval.

The posterior grid is also the basis for the reported **Standard Error of Measurement**: $\text{SEM}_{\text{IQ}} = 15 \cdot \text{SD}_{\text{post}}$.

---

## 5. Adaptive item selection (CAT)

IQaptcha is fully adaptive: no two sessions need to see the same items, order, or difficulty path.

### 5.1 Step 0 — first item

- Start at $\theta = 0$ (IQ 100) and target tier 4 ($b=0$).
- Puzzle *family* order is a random permutation of the four families, so every completed session covers all four engines and all four subscores have at least one observation.
- The specific item is generated from a fresh random seed; its correct answer never leaves the server in readable form.

### 5.2 Step $n \ge 1$ — target difficulty update

After grading response $n$, compute $\hat\theta$ and set the target for the next item:

| Previous response | Target $b$ for next item |
|---|---|
| Correct and **fast** (server latency $\le 50\%$ of budget) | $\hat\theta + 1.10$ |
| Correct, not fast | $\hat\theta + 0.85$ |
| Incorrect or timeout | $\hat\theta - 0.55$ |

The target is clamped to $[-1.667,\,3.667]$ (tiers 1–10). The next tier is the tier whose nominal $b_t$ is closest to the target. This asymmetric "sharp up, firm down" step size is what lets a strong examinee reach the hardest items within the short test while quickly localizing a lower ceiling. The IRT/EAP update, not the heuristic alone, determines the final estimate; the jump only steers **which difficulty band is sampled next**.

### 5.3 Content balancing

The opening items follow the session's random permutation (each family once). After that, the family with the fewest previous administrations is chosen, cycling through the same permutation to break ties. Every completed session covers all four families, and longer sessions cycle through them. Tier is selected freely for whichever family is due.

### 5.4 Stopping rule

The test cannot stop before the engine's minimum item count. From the first allowed checkpoint onward it stops as soon as the posterior is tight enough, and in every case it stops at the hard item cap:

| Checkpoint | Stop if |
|---|---|
| First allowed checkpoint | $\text{SD}_{\text{post}}$ is at or below the first-checkpoint threshold |
| Next item, if still running | $\text{SD}_{\text{post}}$ is at or below the tighter second-checkpoint threshold |
| Hard cap | Always stop |

The numeric thresholds and item limits are configuration constants in `packages/core/src/domain/constants.ts`; the test suite exercises them directly. Early stopping is allowed only when the posterior is already about as tight as one more item would make it, so a shorter test saves time without materially degrading precision. Exact stopping rates at each checkpoint are an output of `packages/core/test/adaptive.test.ts`; in simulation most examinees finish at the hard cap and a minority stop earlier.

### 5.5 Response grading

- A response is correct only if the selected option equals the server-held key and it arrived within `budget + 1200 ms`.
- `response_time_ms` from the client is **not trusted**; all timing uses server time between issuing an item and receiving the next request.
- Memory items are graded on the full issued-to-answered latency (flash + response phase).
- Missing answers, timeouts, and invalid option indices are graded incorrect. Invalid indices are rejected at the API boundary.

---

## 6. Scoring

### 6.1 IQ score

$$\widehat{\text{IQ}} = \operatorname{clamp}\Bigl(\operatorname{round}\bigl(100 + 15\,\hat\theta_{\text{EAP}}\bigr),\; 55,\; 165\Bigr)$$

The clamping rails are a reporting convention, not empirical ceilings: in simulation with true $\theta \in [-3, 3]$, estimates span roughly IQ 50–160, while extreme live response patterns are reported at the rails (55–165).

### 6.2 Percentile

$$\text{percentile} = 100 \cdot \Phi(\hat\theta_{\text{EAP}})$$

reported to one decimal (e.g., $\hat\theta = 1.175 \Rightarrow 88.0$). $\Phi$ is the standard normal CDF, evaluated with a high-accuracy rational approximation.

### 6.3 Confidence interval

The 95% posterior credible/confidence interval on the IQ metric:

$$\text{CI}_{95} = \bigl[\operatorname{round}(100 + 15(\hat\theta - 1.96\,\text{SD}_{\text{post}})),\; \operatorname{round}(100 + 15(\hat\theta + 1.96\,\text{SD}_{\text{post}}))\bigr]$$

The API returns `{ level: 0.95, lower, upper, margin, sem }`, where `margin = round(1.96 · 15 · SD_post)` and `sem = round(15 · SD_post, 1)`. Because the estimate is Bayesian with a mildly informative prior, this interval has good frequentist coverage in the simulation (≈95–96%), and it honestly reflects the uncertainty of a short test: **typical margins are ±13 to ±18 IQ points**, not ±4. We prefer a defensible interval to a flattering one; downstream sites that gate on a high threshold should understand that the point estimate is what is compared, and that the interval indicates classification uncertainty.

### 6.4 Subscores (indicative)

Each item family loads on the four reported domains through a loading vector; domain ability is estimated by EAP over the same grid using loading-weighted 2PL likelihoods and the same $\mathcal{N}(0, 1.8^2)$ prior:

| Family | Fluid reasoning | Spatial processing | Working memory |
|---|---|---|---|
| `matrix` | 0.95 | 0.55 | 0.35 |
| `rotation` | 0.45 | 0.95 | 0.35 |
| `series` | 0.95 | 0.30 | 0.45 |
| `memory` | 0.30 | 0.45 | 0.95 |

For domain $D$: $\tilde a_{iD} = a_i \cdot \lambda_{\text{type}(i),D}$, and $\hat\theta_D$ uses $\tilde a_{iD}$ in place of $a_i$. Each subscore is `clamp(round(100 + 15·θ̂_D), 55, 165)`. Domains with only one or two primary items shrink strongly toward 100 — this is intentional shrinkage, and the UI labels subscores as indicative.

**Processing speed** is computed from the observed responses:

$$u_i = \operatorname{clamp}\!\left(\frac{\text{elapsed}_i}{\text{budget}_i}, 0, 1\right), \qquad c_i = \begin{cases} 1 - u_i & \text{if correct} \\ -0.4\,u_i & \text{if incorrect / timeout} \end{cases}$$

$$\text{raw} = \frac{1}{n}\sum_i c_i, \qquad \text{processing\_speed} = \operatorname{clamp}\!\left(\operatorname{round}\!\left(100 + 15\cdot\frac{\text{raw} - 0.22}{0.20}\right), 55, 160\right).$$

The reference constants (0.22, 0.20) are design defaults for a speeded multiple-choice battery, not population norms. Fast, accurate responding yields ~115–145; slow or inaccurate responding yields ~70–95. This subscore is a *behavioral* composite of speed and accuracy, not a pure latency index.

---

## 7. Integrity & anti-cheating design

IQaptcha faces two adversaries: (a) scripts/bots, and (b) humans delegating reasoning to an external LLM by screenshotting puzzles.

### 7.1 Threat model

| Threat | Mitigation | Residual risk |
|---|---|---|
| Script reads the answer from the network or DOM | Correct key, option order, and item seeds exist only inside an encrypted, HMAC-authenticated session token. The public item payload has no answer, no rule metadata, no labels, and no text in SVGs. | A script that understands the puzzle generator could solve the SVG; that is cognitive automation, not key leakage. |
| Replay / retry of a previous session state | Each session state and each result token carries a single-use nonce (`jti`) consumed via a replay store. State tokens are also time-limited (15 min). | Replay store is per-process in the reference server; use a shared store (Redis/KV) across instances. |
| Tab-switch to an LLM / screenshot tool | `visibilitychange` + window `blur` while the test is active are counted. **1 leave** = warning + recorded soft flag. **2 leaves** = session invalidated immediately; no usable token. Tiers & strict budgets (max 24 s per item) leave no time for screenshots and multi-turn prompting. | A second device can be used; deliberate speed limits are the main defence. |
| Instant/automated clicking | Server measures latency from item issue to answer. Non-memory answers faster than 400 ms (memory: flash + 400 ms) add a strike and the `rapid_response` flag; 2 strikes = automation-suspected invalidation. Untrusted (synthetic) DOM events reported by the widget add a strike too. | Client telemetry can be forged by a custom client; server-side timing cannot. |
| Reading options during the memory flash | Option nodes are not inserted into the DOM until the flash ends. | Options are present in the encrypted/authenticated response payload (not readable without breaking the transport). |
| Text extraction / semantic scraping | All puzzle SVGs are paths-only: no `<text>`, `<image>`, `<use>`, ids, classes, or semantic attributes. Coordinates get seeded sub-pixel jitter; every session uses fresh seeds and shuffled options. | Computer vision can parse rendered SVGs. |

### 7.2 Flags, strikes, and invalidation

The server keeps `integrity_flags` (unique string labels) and a strike counter in sealed session state.

- **Strikes** come from: each new leave event (window blur or hidden tab, deduplicated by the widget within 700 ms), each rapid response, each reported synthetic input event.
- **Soft flags** (recorded, do not fail): `left_test`, `rapid_response`, `timeout`, `synthetic_input`.
- **Invalidation at 2 strikes**, immediately when the second strike is detected: `automation_suspected` (if caused by rapid response / synthetic input) and/or `left_test_multiple` (if caused by leaving). The session ends without a valid score (`integrity: "failed"`), the widget shows an invalidation screen, and `siteverify` returns `success: false, passed_threshold: false`.
- **Timeouts** (`timeout`) are graded incorrect and do not by themselves add a strike. Repeated rapid responses or synthetic events do.
- Result tokens include `integrity_flags` even on success (e.g., a single warning `left_test`), so hosts can choose stricter policies.

### 7.3 Token & transport design

Two token types, both derived from the server's master secret via HKDF-SHA256:

1. **Session state token** — `iqs1.<iv>.<ciphertext>.<hmac>`: JSON session state (site binding, responses, current item key/params, strikes, flags, expiry) encrypted with AES-256-GCM and authenticated with HMAC-SHA256 (encrypt-then-MAC). Opaque to the client. Single-use nonce; 15-minute lifetime.
2. **Result token** — `iqr1.<payload>.<hmac>`: JSON result payload (site binding, IQ, percentile, CI, subscores, integrity, flags, `jti`, `iat`, `exp`, `min_iq`), HMAC-SHA256 signed; 10-minute lifetime; single-use at `siteverify`.

`siteverify` validates the HMAC in constant time, checks expiry, consumes `jti`, checks that the supplied site secret maps to the token's `site_key`, and returns the result. The threshold is the site's configured `min_iq`, so `passed_threshold = success && iq_score >= min_iq` cannot be loosened by the client.

### 7.4 SVG & DOM hardening

- Paths only; coordinates and radii jittered by a seeded RNG (≈±0.3 px), so the same logical figure never yields identical markup across items.
- No text, titles, descriptions, classes, ids, or data attributes inside generated SVG. Options are shuffled; indices are assigned by the widget from click order, not embedded in the SVG.
- Widget shadow DOM isolates styles from the host page.

---

## 8. Validation methodology

The repository includes deterministic automated tests:

1. **Psychometric unit tests** — 2PL probability, monotonicity, information peak, EAP recovery, posterior SD shrinkage.
2. **Puzzle-engine tests** — every type × 10 tiers × multiple seeds: four distinct options, valid key index, path-only SVGs, no answer/rule leakage, determinism, rule coverage, parameter ranges, time budgets.
3. **Monte Carlo simulation** — 4,000 simulated examinees with $\theta_{\text{true}} \sim \mathcal{N}(0,1^2)$ truncated to $[-3,3]$, responses sampled from the 2PL model with the actual item parameters and the same adaptive selection/stopping rules as the live engine. Checks:
   - mean estimated IQ ≈ 100
   - SD of estimated IQ ≈ 15
   - Pearson $r(\theta_{\text{true}}, \hat\theta)$ high
   - empirical coverage of the 95% CI ≈ 95%
   - monotone recovery across ability bands, including tails
   - every simulated session serves all four families and obeys the engine's item limits
4. **Token & engine tests** — tamper detection, expiry, replay, site binding, integrity invalidation, full start→answer→verify flow.

### 8.1 Illustrative results (design configuration)

From `packages/core/test/adaptive.test.ts` (4,000 examinees, deterministic seed 20261218; prior SD 1.8; jumps +0.85/+1.10/−0.55; stop thresholds 0.565/0.515; fast/slow latencies sampled with equal probability):

| Metric | Value |
|---|---|
| Mean estimated IQ | 100.2 |
| SD of estimated IQ (true SD of sample: 15.0) | 16.0 |
| Correlation with true ability | 0.883 |
| Mean posterior SEM (IQ points) | 7.8 |
| Empirical coverage of 95% CI | 96.3% |
| Mean estimate, true θ ≥ 1.5 (true mean IQ 128.8) | 126.1 |
| Mean estimate, true θ ≤ −1.5 (true mean IQ 71.3) | 72.6 |

These figures are asserted (with tolerances) by the test suite in `packages/core/test/adaptive.test.ts` and will be updated if the configuration changes. They demonstrate internal consistency **under the 2PL model**, not real-world validity.

### 8.2 Reliability expectations

- **Accuracy of a short adaptive test:** in simulation, correlation with true ability is ≈ 0.88 and the mean 95% interval is ≈ ±15 IQ points. A reliability of 0.88 corresponds (Spearman–Brown) to a fixed test several times longer at the same average discrimination; a test as short as this one would be far less accurate.
- **Test–retest** in real use will be lower due to speeded conditions, practice/fatigue, and item-generation variance. Expect practice effects on retake; hosts gating on IQ should restrict retakes per account and never treat one attempt as diagnostic.

---

## 9. Honest limitations & ethics

1. **Not a clinical instrument.** No standardization sample, no demographic norms, no independent validity evidence. The IQ metric is a convenient latent-scale reporting convention.
2. **Narrow construct.** It measures speeded non-verbal fluid/spatial reasoning, not full-scale IQ. Verbal, quantitative, and knowledge abilities are not sampled.
3. **Speededness.** Time pressure is a deliberate anti-LLM and $G_s$ feature, but it depresses scores of reflective, careful, or motor-impaired users. Processing-speed subscore partly reflects device/network latency (mitigated, not eliminated, by generous-tier budgets and 1.2 s grace).
4. **Few items, wide intervals.** Each test yields only a handful of binary responses, which carry limited information. The 95% CI is typically ±13–18 IQ points; threshold decisions near the cut score are uncertain.
5. **Item-generation variance.** Procedural items are not pre-tested for differential item functioning. Some generated instances may be ambiguous or accidentally easier/harder than their nominal tier; empirical calibration and distractor analysis are required before operational use.
6. **Practice and coaching.** Repeated attempts improve scores; puzzle families are stable even though instances are fresh. Rate-limit and rotate.
7. **Integrity signals are deterrents, not proofs.** A determined adversary with a custom client or a second device can defeat client telemetry. Server-side timing and single-use opaque tokens raise the cost; they do not make cheating impossible.
8. **Accessibility.** SVGs are visual. Hosts must provide an accessible alternative path or manual review; do not lock essential services behind an inaccessible visual test.
9. **Use responsibly.** Do not use IQaptcha for employment, admissions, housing, credit, medical, or legal decisions; do not use it to demean people. If you gate a community, say clearly that the score is a rough screening estimate.

---

## 10. Selected references

- Cattell, R. B. (1963). Theory of fluid and crystallized intelligence: A critical experiment. *Journal of Educational Psychology, 54*(1), 1–22.
- McGrew, K. S. (2009). CHC theory and the human cognitive abilities project: Standing on the shoulders of the giants of psychometric intelligence research. *Intelligence, 37*(1), 1–10.
- Raven, J., Raven, J. C., & Court, J. H. (1998). *Manual for Raven's Progressive Matrices and Vocabulary Scales*. Harcourt Assessment.
- Carpenter, P. A., Just, M. A., & Shell, P. (1990). What one intelligence test measures: A theoretical account of the processing in the Raven Progressive Matrices Test. *Psychological Review, 97*(3), 404–431.
- Shepard, R. N., & Metzler, J. (1971). Mental rotation of three-dimensional objects. *Science, 171*(3972), 701–703.
- Embretson, S. E., & Reise, S. P. (2000). *Item Response Theory for Psychologists*. Lawrence Erlbaum.
- Birnbaum, A. (1968). Some latent trait models and their use in inferring an examinee's ability. In F. M. Lord & M. R. Novick, *Statistical Theories of Mental Test Scores*. Addison-Wesley.
- Bock, R. D., & Mislevy, R. J. (1982). Adaptive EAP estimation of ability in a microcomputer environment. *Applied Psychological Measurement, 6*(4), 431–444.
- van der Linden, W. J., & Glas, C. A. W. (Eds.) (2010). *Elements of Adaptive Testing*. Springer.
- Wechsler, D. (2008). *Wechsler Adult Intelligence Scale – Fourth Edition (WAIS-IV)*. Pearson. (Convention of IQ metric $\mu=100$, $\sigma=15$.)
