import { describe, expect, test } from 'bun:test';
import {
  MEMORY_TRANSFORMS,
  PUZZLE_TYPES,
  TIER_B,
  generateMemoryPuzzle,
  generatePuzzle,
  getBudgetMs,
  hammingGrid,
  inverseTransform,
  isValidTier,
  memoryFlashMs,
  memoryResponseMs,
  transformGrid,
  type GeneratedPuzzle,
  type PuzzleType,
} from '../src/index';

const SEEDS = [1, 42, 0xdeadbeef, 987_654_321, 0x1234abcd];
const ALLOWED_TAG = /^<\/?(svg|path|g)\b/;

function assertHardenedSvg(svg: string, label: string): void {
  expect(svg.startsWith('<svg '), `${label}: must start with <svg`).toBe(true);
  expect(svg.endsWith('</svg>'), `${label}: must end with </svg>`).toBe(true);
  expect(svg, `${label}: must contain paths`).toContain('<path ');
  expect(svg, `${label}: no text`).not.toMatch(/<text|<tspan|<title|<desc/i);
  expect(svg, `${label}: no raster / embedded content`).not.toMatch(/<image|<use|<foreignObject|<iframe|<script/i);
  expect(svg, `${label}: no semantic hooks`).not.toMatch(/\s(class|id|style|href|xlink:href|data-[\w-]+|on[a-z]+)=/i);
  const tags = svg.match(/<[^>]+>/g) ?? [];
  for (const tag of tags) {
    expect(ALLOWED_TAG.test(tag), `${label}: unexpected tag ${tag.slice(0, 40)}`).toBe(true);
  }
}

describe('generatePuzzle — invariants across all families, tiers and seeds', () => {
  for (const type of PUZZLE_TYPES) {
    test(`${type}: 4 distinct path-only options, valid key, calibrated parameters (all 10 tiers)`, () => {
      for (let tier = 1; tier <= 10; tier++) {
        for (const seed of SEEDS) {
          const label = `${type}/t${tier}/s${seed}`;
          const p = generatePuzzle(type, tier, seed);

          expect(p.type).toBe(type);
          expect(p.tier).toBe(tier);
          expect(p.seed).toBe(seed >>> 0);
          expect(Number.isInteger(p.correctIndex)).toBe(true);
          expect(p.correctIndex).toBeGreaterThanOrEqual(0);
          expect(p.correctIndex).toBeLessThanOrEqual(3);
          expect(p.optionSvgs.length).toBe(4);
          expect(new Set(p.optionSvgs).size).toBe(4);
          expect(p.instruction.length).toBeGreaterThan(8);
          expect(typeof p.meta.rule).toBe('string');
          expect(p.meta.rule.length).toBeGreaterThan(2);

          // 2PL parameter calibration ranges
          expect(p.a).toBeGreaterThanOrEqual(1.4);
          expect(p.a).toBeLessThanOrEqual(2.45);
          expect(Math.abs(p.b - (TIER_B[tier - 1] as number))).toBeLessThanOrEqual(0.085);

          // Budgets and memory flash
          expect(getBudgetMs(type, tier)).toBeGreaterThan(9000);
          expect(getBudgetMs(type, tier)).toBeLessThanOrEqual(24000);
          if (type === 'memory') {
            expect(p.flashMs).toBe(memoryFlashMs(tier));
            expect((p.flashMs as number) + memoryResponseMs(tier)).toBe(getBudgetMs(type, tier));
          } else {
            expect(p.flashMs).toBeUndefined();
          }

          // SVG hardening and payload sanity
          assertHardenedSvg(p.stemSvg, `${label}/stem`);
          p.optionSvgs.forEach((svg, i) => assertHardenedSvg(svg, `${label}/opt${i}`));
          expect(p.stemSvg.length).toBeLessThan(40_000);
          for (const svg of p.optionSvgs) expect(svg.length).toBeLessThan(20_000);
          expect(p.stemSvg).not.toBe(p.optionSvgs[0]);

          // Deterministic regeneration
          const again = generatePuzzle(type, tier, seed);
          expect(JSON.stringify(again)).toBe(JSON.stringify(p));

          // Jitter / seed sensitivity (stem must not be byte-identical for a different seed)
          const other = generatePuzzle(type, tier, (seed + 7919) >>> 0);
          expect(other.stemSvg).not.toBe(p.stemSvg);
        }
      }
    });
  }

  test('rejects unknown types, out-of-range tiers and non-integer tiers', () => {
    expect(() => generatePuzzle('nope' as PuzzleType, 1, 1)).toThrow();
    expect(() => generatePuzzle('matrix', 0, 1)).toThrow();
    expect(() => generatePuzzle('matrix', 11, 1)).toThrow();
    expect(() => generatePuzzle('matrix', 2.5, 1)).toThrow();
    expect(isValidTier(1)).toBe(true);
    expect(isValidTier(10)).toBe(true);
    expect(isValidTier(11)).toBe(false);
  });
});

describe('matrix engine', () => {
  const expected: Record<number, { rule: string; variant: string }> = {
    1: { rule: 'rotation', variant: 'progression' },
    2: { rule: 'count', variant: 'progression' },
    3: { rule: 'rotation+count', variant: 'progression' },
    4: { rule: 'rotation+count+fill', variant: 'progression' },
    5: { rule: 'rotation+count+fill-advanced', variant: 'progression' },
    6: { rule: 'reflection+count+fill', variant: 'progression' },
    7: { rule: 'overlay-xor', variant: 'xor' },
    8: { rule: 'overlay-xor', variant: 'xor' },
    9: { rule: 'overlay-xor', variant: 'xor' },
    10: { rule: 'overlay-xor', variant: 'xor' },
  };
  test('tier → rule mapping covers rotation, count, reflection, fill and XOR overlay', () => {
    for (let tier = 1; tier <= 10; tier++) {
      const p = generatePuzzle('matrix', tier, 1000 + tier);
      expect(p.meta.rule).toBe(expected[tier]?.rule as string);
      expect(p.meta.variant).toBe(expected[tier]?.variant as string);
      if (tier <= 6) {
        expect(Array.isArray(p.meta.active)).toBe(true);
        expect((p.meta.active as string[]).length).toBeGreaterThanOrEqual(1);
      } else {
        expect(p.meta.featureCount).toBe(tier === 7 ? 4 : tier === 8 ? 6 : tier === 9 ? 8 : 9);
        expect(p.meta.answerPopcount as number).toBeGreaterThanOrEqual(2);
      }
    }
  });

  test('progression rules layer attributes as documented', () => {
    const activeFor = (tier: number): string[] => generatePuzzle('matrix', tier, 55 + tier).meta.active as string[];
    expect(activeFor(1)).toEqual(['rotation']);
    expect(activeFor(2)).toEqual(['dots']);
    expect(activeFor(3)).toEqual(['rotation', 'dots']);
    expect(activeFor(4)).toEqual(['rotation', 'dots', 'fill']);
    expect(activeFor(5)).toEqual(['rotation', 'dots', 'fill']);
    expect(activeFor(6)).toEqual(['mirror', 'dots', 'fill']);
    expect(generatePuzzle('matrix', 6, 99).meta.shape).toBe('pennant');
  });
});

describe('rotation engine', () => {
  test('tiers 1–6 use asymmetric polygon rotation with two mirrors and one perturbed lure', () => {
    for (let tier = 1; tier <= 6; tier++) {
      for (const seed of SEEDS) {
        const p = generatePuzzle('rotation', tier, seed);
        expect(p.meta.variant).toBe('polygon');
        expect(p.meta.rule).toBe('mental-rotation');
        const k = p.meta.vertices as number;
        expect(k).toBeGreaterThanOrEqual(5);
        expect(k).toBeLessThanOrEqual(8);
        const mirrored = p.meta.optionMirrored as boolean[];
        const perturbed = p.meta.optionPerturbed as boolean[];
        expect(mirrored.filter(Boolean).length).toBe(2);
        expect(perturbed.filter(Boolean).length).toBe(1);
        expect(mirrored[p.correctIndex]).toBe(false);
        expect(perturbed[p.correctIndex]).toBe(false);
        // The perturbed lure must not also be a mirror (else only one mirror type would be testable)
        const perturbedIndex = perturbed.indexOf(true);
        expect(mirrored[perturbedIndex]).toBe(false);
      }
    }
  });

  test('tiers 7–10 use 3D cube rotation with exactly one non-identity cyclic key and three odd distractors', () => {
    const odd = ['021', '210', '102'];
    const cyclicNonIdentity = ['120', '201'];
    const seenKeys = new Set<string>();
    const seenGlyphShapes = new Set<string>();
    for (let tier = 7; tier <= 10; tier++) {
      for (const seed of SEEDS) {
        const p = generatePuzzle('rotation', tier, seed);
        expect(p.meta.variant).toBe('cube');
        expect(p.meta.rule).toBe('cube-rotation');
        const keyPerm = p.meta.keyPermutation as string;
        const optionPerms = p.meta.optionPermutations as string[];
        seenKeys.add(keyPerm);
        expect(cyclicNonIdentity).toContain(keyPerm);
        expect(optionPerms[p.correctIndex]).toBe(keyPerm);
        expect(new Set(optionPerms).size).toBe(4);
        const otherThree = optionPerms.filter((_, i) => i !== p.correctIndex).sort();
        expect(otherThree).toEqual([...odd].sort());
        for (const s of p.meta.glyphShapes as string[]) seenGlyphShapes.add(s);
      }
    }
    expect([...seenKeys].sort()).toEqual([...cyclicNonIdentity].sort());
    expect(seenGlyphShapes.has('disc')).toBe(true);
    expect(seenGlyphShapes.has('trefoil')).toBe(true);
  });
});

describe('series engine', () => {
  const rules: Record<number, string> = {
    1: 'sides+fill',
    2: 'sides+rotation',
    3: 'sides+rotation+fill',
    4: 'sides+rotation+dots',
    5: 'sides+rotation+dots',
    6: 'sides+dots+fill',
    7: 'sides+rotation+dots+fill',
    8: 'sides+rotation+dots+fill',
    9: 'sides+rotation+dots+fill',
    10: 'sides+rotation+dots+fill',
  };
  test('rules and active attributes match the calibration table', () => {
    for (let tier = 1; tier <= 10; tier++) {
      const p = generatePuzzle('series', tier, 2024 + tier);
      expect(p.meta.rule).toBe(rules[tier] as string);
      expect(p.meta.variant).toBe('attributes');
      const active = p.meta.active as string[];
      expect(active).toContain('sides');
      expect(active.length).toBe(tier <= 2 ? 2 : tier === 6 ? 3 : tier <= 5 ? 3 : 4);
      const key = p.meta.key as { sides: number; dots: number };
      expect(key.sides).toBeGreaterThanOrEqual(6);
      expect(key.sides).toBeLessThanOrEqual(9);
      expect(key.dots).toBeGreaterThanOrEqual(0);
      expect(key.dots).toBeLessThanOrEqual(5);
    }
  });
});

describe('memory engine', () => {
  const transforms: Record<number, string> = {
    1: 'rot90cw',
    2: 'rot180',
    3: 'flipH',
    4: 'rot90cw',
    5: 'rot180',
    6: 'flipV',
    7: 'transpose',
    8: 'rot90ccw',
    9: 'transpose',
    10: 'rot90cw',
  };

  test('transformation schedule covers all six transforms and documented grids', () => {
    const seen = new Set<string>();
    for (let tier = 1; tier <= 10; tier++) {
      const p = generatePuzzle('memory', tier, 77 + tier);
      expect(p.meta.transform).toBe(transforms[tier] as string);
      expect(p.meta.rule).toBe('visual-flash-transform');
      expect(p.instruction).toContain('Memorize the lit cells');
      expect(p.instruction).toContain('after it is');
      expect(p.meta.gridSize).toBe(tier <= 3 ? 3 : tier <= 8 ? 4 : 5);
      expect(p.meta.originalToKeyHamming as number).toBeGreaterThanOrEqual(2);
      seen.add(p.meta.transform as string);
    }
    expect([...seen].sort()).toEqual([...MEMORY_TRANSFORMS].sort());
  });

  test('transformGrid implements the stated geometry', () => {
    // lit cells at (0,0), (1,0), (2,1)
    const g = [
      [true, false, false],
      [true, false, false],
      [false, true, false],
    ];
    expect(transformGrid(g, 'rot90cw')).toEqual([
      [false, true, true],
      [true, false, false],
      [false, false, false],
    ]);
    expect(transformGrid(g, 'rot90ccw')).toEqual([
      [false, false, false],
      [false, false, true],
      [true, true, false],
    ]);
    expect(transformGrid(g, 'rot180')).toEqual([
      [false, true, false],
      [false, false, true],
      [false, false, true],
    ]);
    expect(transformGrid(g, 'flipH')).toEqual([
      [false, false, true],
      [false, false, true],
      [false, true, false],
    ]);
    expect(transformGrid(g, 'flipV')).toEqual([
      [false, true, false],
      [true, false, false],
      [true, false, false],
    ]);
    expect(transformGrid(g, 'transpose')).toEqual([
      [true, true, false],
      [false, false, true],
      [false, false, false],
    ]);
  });

  test('every transform is a bijection whose inverse restores the original grid', () => {
    const g = [
      [true, false, true, false],
      [false, true, false, false],
      [true, true, false, true],
      [false, false, true, false],
    ];
    for (const t of MEMORY_TRANSFORMS) {
      const moved = transformGrid(g, t);
      // Preserve number of lit cells
      const count = (grid: boolean[][]): number => grid.flat().filter(Boolean).length;
      expect(count(moved)).toBe(count(g));
      expect(hammingGrid(moved, g)).toBeGreaterThan(0);
      expect(transformGrid(moved, inverseTransform(t))).toEqual(g);
    }
    expect(inverseTransform('transpose')).toBe('transpose');
    expect(inverseTransform('rot90cw')).toBe('rot90ccw');
    expect(inverseTransform('rot90ccw')).toBe('rot90cw');
  });

  test('memory items can be regenerated directly', () => {
    const p: GeneratedPuzzle = generateMemoryPuzzle(8, 12345);
    expect(p.type).toBe('memory');
    expect(p.optionSvgs.length).toBe(4);
    expect(p.flashMs).toBe(memoryFlashMs(8));
  });
});
