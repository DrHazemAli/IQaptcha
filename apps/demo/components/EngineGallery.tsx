import { generatePuzzle } from '@iqaptcha/core/puzzles';
import { IconCheck } from './icons';

const SAMPLES = [
  {
    no: '01',
    type: 'matrix' as const,
    tier: 5,
    seed: 4821,
    name: 'Progressive matrices',
    blurb: 'Rotation, count, reflection, fill parity and boolean overlay rules on a 3×3 field.',
    tag: 'Pattern matrix',
    stemWidth: 'max-w-[270px]',
  },
  {
    no: '02',
    type: 'rotation' as const,
    tier: 8,
    seed: 9001,
    name: 'Mental rotation',
    blurb: 'Asymmetric polygons and 3D-projected cubes, with mirrored lures that break handedness.',
    tag: 'Cube rotation',
    stemWidth: 'max-w-[208px]',
  },
  {
    no: '03',
    type: 'series' as const,
    tier: 8,
    seed: 7712,
    name: 'Sequence induction',
    blurb: 'Sides, rotation, dot count and fill start changing at once. Predict the next figure.',
    tag: 'Attribute series',
    stemWidth: 'max-w-[440px]',
  },
  {
    no: '04',
    type: 'memory' as const,
    tier: 7,
    seed: 5521,
    name: 'Flash & transform',
    blurb: 'A lit grid flashes for about a second and a half, vanishes, then must be matched after a transform.',
    tag: 'Memory flash',
    stemWidth: 'max-w-[238px]',
  },
];

/**
 * Server component: renders four real sample items straight from the procedural puzzle engine,
 * so the gallery always matches what the widget actually administers.
 */
export function EngineGallery() {
  const samples = SAMPLES.map((sample) => ({
    ...sample,
    puzzle: generatePuzzle(sample.type, sample.tier, sample.seed),
  }));

  return (
    <div className="mt-10 grid items-stretch gap-5 md:grid-cols-2">
      {samples.map((s) => {
        const flashSeconds = ((s.puzzle.flashMs ?? 0) / 1000).toFixed(2);
        return (
          <article
            key={s.no}
            className="grain-card group flex flex-col rounded-[26px] border border-ink/10 bg-cream p-5 transition-transform duration-300 hover:-translate-y-1 sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="num-mono text-[11px] font-medium text-ink/35">{s.no}</span>
              <span className="rounded-full border border-ink/10 bg-paper/70 px-2.5 py-1 font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink/50">
                {s.tag}
              </span>
            </div>
            <h3 className="font-display mt-4 text-[27px] font-medium leading-none tracking-[-0.025em] text-ink">{s.name}</h3>
            <p className="mt-2.5 max-w-[48ch] text-[13.5px] leading-relaxed text-ink/55">{s.blurb}</p>

            <div className="mt-5 flex flex-1 flex-col rounded-[20px] border border-ink/10 bg-paper/70 p-3.5 sm:p-4" aria-hidden="true">
              <div className="flex items-center justify-between gap-3 px-0.5 pb-2.5">
                <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-ink/35">
                  Sample item · tier {s.tier}
                </span>
                {s.type === 'memory' ? (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-ink/40">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                    flashes {flashSeconds}s
                  </span>
                ) : (
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/35">stem + four options</span>
                )}
              </div>

              <div
                className={`sample-svg mx-auto w-full rounded-2xl border border-ink/[.07] bg-[#FFFDF8] p-3 ${s.stemWidth}`}
                style={{
                  backgroundImage: 'radial-gradient(rgba(23,26,31,.07) 1px, transparent 1.2px)',
                  backgroundSize: '14px 14px',
                }}
                dangerouslySetInnerHTML={{ __html: s.puzzle.stemSvg }}
              />

              <div className="mt-3 grid grid-cols-4 gap-2">
                {s.puzzle.optionSvgs.map((svg, index) => {
                  const isKey = index === s.puzzle.correctIndex;
                  return (
                    <div
                      key={index}
                      className={`relative rounded-xl border bg-white p-1.5 ${
                        isKey ? 'border-teal/70 shadow-[0_0_0_2px_rgba(23,126,121,.13)]' : 'border-ink/10'
                      }`}
                    >
                      <div className="sample-svg aspect-square" dangerouslySetInnerHTML={{ __html: svg }} />
                      {isKey && (
                        <span className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-teal text-white">
                          <IconCheck className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-2.5 text-center font-mono text-[9px] uppercase tracking-[0.13em] text-ink/35">
                Teal ring marks the key · generated at request time
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
