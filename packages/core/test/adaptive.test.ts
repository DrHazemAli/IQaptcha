import { describe, expect, test } from 'bun:test';
import {
  FAST_FRACTION,
  JUMP_DOWN,
  JUMP_FAST,
  JUMP_UP,
  MAX_ITEMS,
  MIN_ITEMS,
  STOP_SD_AFTER_5,
  STOP_SD_AFTER_6,
  TIER_B,
  adaptiveTarget,
  chooseFamily,
  clampNumber,
  drawStandardNormal,
  emptyFamilyCounts,
  estimatePosterior,
  evaluateStop,
  makeRng,
  selectNextItem,
  simulateAdaptiveSession,
  tierForTarget,
  type PuzzleType,
  type ResponseRecord,
  type SimulationOptions,
} from '../src/index';

describe('adaptive item selection', () => {
  test('tierForTarget maps nominal tiers and clamps extremes', () => {
    expect(tierForTarget(0)).toBe(4); // baseline theta 0 -> b = 0 (tier 4)
    for (let tier = 1; tier <= 10; tier++) {
      expect(tierForTarget(TIER_B[tier - 1] as number)).toBe(tier);
    }
    expect(tierForTarget(99)).toBe(10);
    expect(tierForTarget(-99)).toBe(1);
    expect(tierForTarget((TIER_B[5] as number) + 0.2)).toBe(6);
  });

  test('first item starts at baseline tier 4 with the first family in the permutation', () => {
    const plan: PuzzleType[] = ['series', 'memory', 'matrix', 'rotation'];
    const pick = selectNextItem({ responses: [], familyCounts: emptyFamilyCounts(), familyPlan: plan });
    expect(pick.tier).toBe(4);
    expect(pick.type).toBe('series');
    expect(pick.theta).toBeCloseTo(0, 9);
  });

  test('correct answers step up sharply (faster when quick); incorrect answers step down', () => {
    expect(adaptiveTarget(0.4, { correct: true, fast: false })).toBeCloseTo(0.4 + JUMP_UP, 12);
    expect(adaptiveTarget(0.4, { correct: true, fast: true })).toBeCloseTo(0.4 + JUMP_FAST, 12);
    expect(adaptiveTarget(0.4, { correct: false, fast: false })).toBeCloseTo(0.4 - JUMP_DOWN, 12);
    expect(adaptiveTarget(0.4, { correct: false, fast: true })).toBeCloseTo(0.4 - JUMP_DOWN, 12);
    expect(JUMP_FAST).toBeGreaterThan(JUMP_UP);
    expect(JUMP_UP).toBeGreaterThan(0.5);
  });

  test('next-item selection uses the EAP estimate and the previous outcome', () => {
    const plan: PuzzleType[] = ['matrix', 'rotation', 'series', 'memory'];
    const correct: ResponseRecord = { a: 2, b: 0, correct: true, type: 'matrix' };
    const wrong: ResponseRecord = { a: 2, b: 0, correct: false, type: 'matrix' };

    const counts = emptyFamilyCounts();
    counts.matrix = 1;

    const up = selectNextItem({
      responses: [correct],
      previous: { correct: true, fast: true },
      familyCounts: counts,
      familyPlan: plan,
    });
    const down = selectNextItem({
      responses: [wrong],
      previous: { correct: false, fast: false },
      familyCounts: counts,
      familyPlan: plan,
    });
    expect(up.type).toBe('rotation');
    expect(up.tier).toBeGreaterThan(4);
    expect(down.tier).toBeLessThan(4);
    expect(up.tier).toBeGreaterThan(down.tier + 2);
  });

  test('content balancing shows every family once, then cycles by least count', () => {
    const plan: PuzzleType[] = ['rotation', 'matrix', 'memory', 'series'];
    const counts = emptyFamilyCounts();
    // slots 0..3 follow the plan verbatim
    for (let n = 0; n < 4; n++) {
      expect(chooseFamily(n, counts, plan)).toBe(plan[n] as PuzzleType);
    }
    // after one of each, ties are broken by plan order
    for (const t of plan) counts[t] = 1;
    expect(chooseFamily(4, counts, plan)).toBe('rotation');
    counts.rotation = 2;
    expect(chooseFamily(5, counts, plan)).toBe('matrix');
    counts.matrix = 2;
    counts.memory = 3;
    counts.series = 5;
    expect(chooseFamily(10, counts, plan)).toBe('rotation');
    counts.rotation = 3;
    expect(chooseFamily(10, counts, plan)).toBe('matrix');
    expect(() => chooseFamily(0, counts, ['matrix', 'matrix', 'series', 'memory'] as PuzzleType[])).toThrow();
  });

  test('stopping rule: never before 5, posterior-driven at 5 and 6, always at 7', () => {
    const strong = (b: number, correct: boolean): ResponseRecord => ({ a: 2.3, b, correct, type: 'series' });
    // Four responses is always "continue"
    expect(evaluateStop([strong(0, true), strong(0.5, true), strong(1, true), strong(1.5, true)]).stop).toBe(false);

    // Five responses tightly bracketing the ability estimate -> confident enough to stop
    const five = [strong(0, true), strong(0.67, true), strong(1.33, true), strong(1.33, false), strong(2, false)];
    const est5 = estimatePosterior(five);
    expect(est5.sd).toBeLessThanOrEqual(STOP_SD_AFTER_5);
    expect(evaluateStop(five).stop).toBe(true);

    // Five inconsistent responses spanning very different difficulties -> posterior still wide, keep going
    const noisy = [strong(-1, true), strong(0, false), strong(1, true), strong(2, false), strong(3, true)];
    const noisyEst = estimatePosterior(noisy);
    expect(noisyEst.sd).toBeGreaterThan(STOP_SD_AFTER_5);
    expect(evaluateStop(noisy).stop).toBe(false);
    expect(STOP_SD_AFTER_6).toBeLessThan(STOP_SD_AFTER_5);

    // Seven items always stop
    const seven = [strong(0, true), strong(0, false), strong(0, true), strong(0, false), strong(0, true), strong(0, false), strong(0, true)];
    expect(evaluateStop(seven).stop).toBe(true);
    expect(MAX_ITEMS).toBe(7);
    expect(MIN_ITEMS).toBe(5);
  });
});

describe('Monte Carlo validation (4,000 simulated examinees)', () => {
  interface Row {
    trueTheta: number;
    trueIq: number;
    estIq: number;
    sd: number;
    n: number;
    tiers: number[];
    families: PuzzleType[];
  }

  const N = 4000;
  const rng = makeRng(20261218);
  const rows: Row[] = [];
  for (let i = 0; i < N; i++) {
    const trueTheta = clampNumber(drawStandardNormal(rng), -3, 3);
    const s = simulateAdaptiveSession(trueTheta, rng);
    rows.push({
      trueTheta,
      trueIq: 100 + 15 * trueTheta,
      estIq: 100 + 15 * s.theta,
      sd: s.sd,
      n: s.n,
      tiers: s.tiers,
      families: s.families,
    });
  }

  const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;
  const sdOf = (values: number[]): number => {
    const m = mean(values);
    return Math.sqrt(mean(values.map((v) => (v - m) ** 2)));
  };
  const pearson = (x: number[], y: number[]): number => {
    const mx = mean(x);
    const my = mean(y);
    let num = 0;
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < x.length; i++) {
      const a = (x[i] as number) - mx;
      const b = (y[i] as number) - my;
      num += a * b;
      dx += a * a;
      dy += b * b;
    }
    return num / Math.sqrt(dx * dy);
  };

  const trueThetas = rows.map((r) => r.trueTheta);
  const trueIqs = rows.map((r) => r.trueIq);
  const estIqs = rows.map((r) => r.estIq);

  test('estimated IQ distribution is centred on 100 with roughly population SD', () => {
    const m = mean(estIqs);
    const sd = sdOf(estIqs);
    expect(m).toBeGreaterThan(98);
    expect(m).toBeLessThan(102);
    expect(sd).toBeGreaterThan(13.5);
    expect(sd).toBeLessThan(17.5);
    // The sample of true abilities is itself standard-normal-like
    expect(mean(trueIqs)).toBeGreaterThan(97.5);
    expect(mean(trueIqs)).toBeLessThan(102.5);
  });

  test('estimates correlate strongly with true ability', () => {
    const r = pearson(trueThetas, estIqs);
    expect(r).toBeGreaterThan(0.85);
    expect(r).toBeLessThan(0.95);
  });

  test('95% confidence intervals have near-nominal empirical coverage', () => {
    const covered = rows.filter((row) => Math.abs(row.trueIq - row.estIq) <= 1.96 * 15 * row.sd).length;
    const coverage = covered / N;
    expect(coverage).toBeGreaterThan(0.93);
    expect(coverage).toBeLessThan(0.98);
    const meanSem = mean(rows.map((r) => 15 * r.sd));
    expect(meanSem).toBeGreaterThan(6.5);
    expect(meanSem).toBeLessThan(9.5);
  });

  test('session length lands between 5 and 7 items and exercises 5, 6 and 7', () => {
    const hist: Record<number, number> = { 5: 0, 6: 0, 7: 0 };
    for (const r of rows) {
      expect(r.n).toBeGreaterThanOrEqual(5);
      expect(r.n).toBeLessThanOrEqual(7);
      hist[r.n] = (hist[r.n] as number) + 1;
    }
    expect(hist[5] as number).toBeGreaterThan(100);
    expect(hist[6] as number).toBeGreaterThan(50);
    expect(hist[7] as number).toBeGreaterThan(2000);
    expect((hist[5] as number) + (hist[6] as number) + (hist[7] as number)).toBe(N);
  });

  test('every session covers all four puzzle families and both test tails', () => {
    let maxTier = 0;
    let minTier = 99;
    for (const r of rows) {
      expect(new Set(r.families).size).toBe(4);
      expect(r.tiers.length).toBe(r.n);
      for (const t of r.tiers) {
        expect(t).toBeGreaterThanOrEqual(1);
        expect(t).toBeLessThanOrEqual(10);
        maxTier = Math.max(maxTier, t);
        minTier = Math.min(minTier, t);
      }
    }
    expect(maxTier).toBe(10);
    expect(minTier).toBe(1);
  });

  test('recovery is calibrated and monotone across ability bands', () => {
    const bins: Array<[number, number]> = [
      [-3, -1.5],
      [-1.5, -0.5],
      [-0.5, 0.5],
      [0.5, 1.5],
      [1.5, 3.01],
    ];
    const bandMeans: number[] = [];
    for (const [lo, hi] of bins) {
      const band = rows.filter((r) => r.trueTheta >= lo && r.trueTheta < hi);
      expect(band.length).toBeGreaterThan(100);
      const est = mean(band.map((r) => r.estIq));
      const truth = mean(band.map((r) => r.trueIq));
      // Mean estimate is close to the mean true IQ in every band (tolerance in IQ points)
      expect(Math.abs(est - truth)).toBeLessThan(5);
      bandMeans.push(est);
    }
    for (let i = 1; i < bandMeans.length; i++) {
      expect(bandMeans[i] as number).toBeGreaterThan(bandMeans[i - 1] as number);
    }
    // Bottom band estimates below 80, top band above 120
    expect(bandMeans[0] as number).toBeLessThan(80);
    expect(bandMeans[4] as number).toBeGreaterThan(120);
  });

  test('extreme true abilities land in the right tails', () => {
    const r = makeRng(777);
    const high = simulateAdaptiveSession(3, r);
    const low = simulateAdaptiveSession(-3, r);
    expect(high.iq).toBeGreaterThan(135);
    expect(low.iq).toBeLessThan(65);
    expect(high.n).toBeGreaterThanOrEqual(5);
    expect(low.n).toBeGreaterThanOrEqual(5);
  });

  test('fast responders climb at least as high as slow responders of equal ability', () => {
    // Same true ability and same RNG stream for correctness; only speed differs.
    const baseOptions: SimulationOptions = { fastProbability: 0.5 };
    const fastRng = makeRng(4242);
    const slowRng = makeRng(4242);
    const outcomes: Array<{ fast: number; slow: number }> = [];
    // Averaging over many runs washes out item-domain differences; a fast-simulated session
    // uses fast latencies (below FAST_FRACTION) and slow uses slow latencies.
    const fast = simulateAdaptiveSession(1.2, fastRng, { ...baseOptions, fastProbability: 1 });
    const slow = simulateAdaptiveSession(1.2, slowRng, { ...baseOptions, fastProbability: 0 });
    outcomes.push({ fast: fast.iq, slow: slow.iq });
    // FAST_FRACTION is the documented fast cutoff
    expect(FAST_FRACTION).toBe(0.5);
    for (const s of [fast, slow]) {
      for (const r of s.responses) {
        const ratio = r.elapsedMs / r.budgetMs;
        if (s === fast) expect(ratio).toBeLessThanOrEqual(FAST_FRACTION);
        else expect(ratio).toBeGreaterThan(FAST_FRACTION);
      }
    }
    // The faster session is exposed to at least as demanding a tier path as the slow one.
    expect(Math.max(...fast.tiers)).toBeGreaterThanOrEqual(Math.max(...slow.tiers));
  });
});
