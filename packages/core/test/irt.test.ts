import { describe, expect, test } from 'bun:test';
import {
  THETA_GRID,
  estimatePosterior,
  itemInformation,
  logComplement2pl,
  logProbability2pl,
  logistic,
  probability2pl,
  type ResponseRecord,
} from '../src/index';

describe('2PL model', () => {
  test('probability is 0.5 at theta = b and follows the logistic formula', () => {
    expect(probability2pl(0.5, 2, 0.5)).toBeCloseTo(0.5, 12);
    expect(probability2pl(1, 2, 0.5)).toBeCloseTo(logistic(1), 12);
    expect(probability2pl(1, 2, 0.5)).toBeCloseTo(0.7310585786, 9);
    expect(logistic(0)).toBe(0.5);
    // Symmetry around b
    expect(probability2pl(0.9, 1.7, 0.4) + probability2pl(-0.1, 1.7, 0.4)).toBeCloseTo(1, 12);
  });

  test('probability is strictly increasing in theta and decreasing in b', () => {
    let prev = -1;
    for (let theta = -3; theta <= 3; theta += 0.25) {
      const p = probability2pl(theta, 1.8, 0.3);
      expect(p).toBeGreaterThan(prev);
      expect(p).toBeGreaterThan(0);
      expect(p).toBeLessThan(1);
      prev = p;
    }
    expect(probability2pl(0.7, 1.8, -0.5)).toBeGreaterThan(probability2pl(0.7, 1.8, 0.5));
    expect(probability2pl(0.7, 2.4, 0.2)).toBeGreaterThan(probability2pl(0.7, 1.2, 0.2));
  });

  test('Fisher information peaks at b with value a^2 / 4 and is symmetric', () => {
    const a = 2.1;
    const b = 0.6;
    expect(itemInformation(b, a, b)).toBeCloseTo((a * a) / 4, 12);
    expect(itemInformation(b + 0.4, a, b)).toBeLessThan(itemInformation(b, a, b));
    expect(itemInformation(b - 0.4, a, b)).toBeCloseTo(itemInformation(b + 0.4, a, b), 12);
    expect(itemInformation(b, 3, b)).toBeGreaterThan(itemInformation(b, 2, b));
    expect(itemInformation(-4, a, b)).toBeLessThan(0.01);
  });

  test('log probabilities are stable at extremes and complementary', () => {
    for (const theta of [-6, -3, 0, 2.5, 6]) {
      const a = 2.2;
      const b = 1.1;
      const lp = logProbability2pl(theta, a, b);
      const lq = logComplement2pl(theta, a, b);
      expect(Number.isFinite(lp)).toBe(true);
      expect(Number.isFinite(lq)).toBe(true);
      expect(Math.exp(lp)).toBeCloseTo(probability2pl(theta, a, b), 9);
      expect(Math.exp(lp) + Math.exp(lq)).toBeCloseTo(1, 9);
    }
  });
});

describe('EAP posterior estimation', () => {
  const response = (b: number, correct: boolean, a = 2): ResponseRecord => ({ a, b, correct });

  test('quadrature grid is symmetric and dense', () => {
    expect(THETA_GRID.length).toBe(201);
    expect(THETA_GRID[0]).toBe(-5);
    expect(THETA_GRID[100]).toBe(0);
    expect(THETA_GRID[200]).toBe(5);
    for (let i = 1; i < THETA_GRID.length; i++) {
      expect((THETA_GRID[i] as number) - (THETA_GRID[i - 1] as number)).toBeCloseTo(0.05, 9);
    }
  });

  test('empty response vector returns the prior mean with prior SD', () => {
    const est = estimatePosterior([]);
    expect(est.theta).toBeCloseTo(0, 9);
    expect(est.sd).toBeCloseTo(1.8, 1);
    expect(est.weights.length).toBe(201);
    expect(est.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  });

  test('a correct response shifts the estimate up, an incorrect one shifts it down', () => {
    const up = estimatePosterior([response(0, true)]);
    const down = estimatePosterior([response(0, false)]);
    expect(up.theta).toBeGreaterThan(0.5);
    expect(up.theta).toBeLessThan(1.6);
    expect(down.theta).toBeLessThan(-0.5);
    expect(down.theta).toBeGreaterThan(-1.6);
    expect(up.sd).toBeLessThan(1.8);
    expect(up.sd).toBeGreaterThan(0.45);
  });

  test('more evidence moves the estimate monotonically in the expected direction', () => {
    const one = estimatePosterior([response(0.5, true), response(1, true)]);
    const two = estimatePosterior([response(0.5, true), response(1, true), response(1.5, true)]);
    expect(two.theta).toBeGreaterThan(one.theta);
    expect(two.sd).toBeLessThan(one.sd);

    const noisy = estimatePosterior([
      response(0.5, true),
      response(1, true),
      response(1.5, true),
      response(0.2, false),
    ]);
    expect(noisy.theta).toBeLessThan(two.theta);
  });

  test('harder items shift the estimate more when answered correctly', () => {
    const easy = estimatePosterior([response(-1, true), response(0, true)]);
    const hard = estimatePosterior([response(0.5, true), response(2, true)]);
    expect(hard.theta).toBeGreaterThan(easy.theta);
  });

  test('all-correct extreme yields a finite, very high estimate; all-wrong a very low one', () => {
    const high: ResponseRecord[] = [0, 0.33, 1, 1.67, 2.33, 3, 3.67].map((b) => response(b, true, 2.1));
    const low: ResponseRecord[] = [-1.67, -1.67, -1.67, -1, -1, -0.33, 0].map((b) => response(b, false, 2.1));
    const hi = estimatePosterior(high);
    const lo = estimatePosterior(low);
    expect(Number.isFinite(hi.theta)).toBe(true);
    expect(hi.theta).toBeGreaterThan(2.4);
    expect(hi.theta).toBeLessThan(4.2);
    expect(lo.theta).toBeLessThan(-2.4);
    expect(lo.theta).toBeGreaterThan(-4.2);
    expect(hi.sd).toBeGreaterThan(0.2);
    // Posterior SD shrinks as evidence accumulates
    expect(estimatePosterior(high.slice(0, 3)).sd).toBeGreaterThan(estimatePosterior(high).sd);
  });

  test('type loadings attenuate an item contribution', () => {
    const base: ResponseRecord[] = [{ a: 2, b: 0, correct: true, type: 'matrix' }];
    const full = estimatePosterior(base, { typeLoadings: { matrix: 1 } });
    const half = estimatePosterior(base, { typeLoadings: { matrix: 0.5 } });
    const zero = estimatePosterior(base, { typeLoadings: { matrix: 0 } });
    expect(full.theta).toBeGreaterThan(half.theta);
    expect(half.theta).toBeGreaterThan(zero.theta);
    expect(zero.theta).toBeCloseTo(0, 9);
  });

  test('prior width controls shrinkage at the extremes', () => {
    const high = [response(0, true), response(1, true), response(2, true), response(3, true)];
    const narrow = estimatePosterior(high, { priorSd: 1 });
    const wide = estimatePosterior(high, { priorSd: 3 });
    expect(wide.theta).toBeGreaterThan(narrow.theta);
  });
});
