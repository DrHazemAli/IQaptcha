import { generatePuzzle } from '@iqaptcha/core/puzzles';
import { BrandMark } from '@/components/BrandMark';
import { ClubPlayground } from '@/components/ClubPlayground';
import { EngineGallery } from '@/components/EngineGallery';
import { HeroArtifact } from '@/components/HeroArtifact';
import { IntegrationDocs } from '@/components/IntegrationDocs';
import { IconArrowDown, IconArrowRight, IconShield } from '@/components/icons';

const HOW_STEPS = [
  {
    n: '01',
    chip: 'tier 04 · θ = 0',
    title: 'Start in the middle',
    body: 'Every run opens on a balanced item at IQ 100. The first four questions each come from a different engine, so no single strength or weakness dominates the score.',
  },
  {
    n: '02',
    chip: '+0.85 → +1.10 logits',
    title: 'Climb fast, step down firmly',
    body: 'After a correct answer the EAP estimate rises, and a target jump pushes the next item up a tier or two — more when you were quick. A miss steps down to find your edge.',
  },
  {
    n: '03',
    chip: '5 → 6 → 7 items, max',
    title: 'Stop once the estimate is tight',
    body: 'Stop after five or six items when posterior SD is already small (≤ 0.565 / 0.515); otherwise finish at seven. Every response updates the same 2PL likelihood.',
  },
];

export default function HomePage() {
  const heroStem = generatePuzzle('matrix', 5, 7319).stemSvg;

  return (
    <div id="top" className="relative overflow-x-clip">
      {/* ======================= Header ======================= */}
      <header className="section-shell relative z-30 flex items-center justify-between gap-4 py-5 sm:py-6">
        <a href="#top" className="group inline-flex items-center gap-2.5" aria-label="IQaptcha home">
          <BrandMark className="h-8 w-8 transition-transform duration-300 group-hover:-rotate-6" />
          <span className="font-display text-[23px] font-semibold tracking-[-0.025em] text-ink">IQaptcha</span>
          <span className="hidden rounded-full border border-ink/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-ink/40 sm:inline">
            open source
          </span>
        </a>
        <nav className="hidden items-center gap-8 text-[13.5px] font-medium text-ink/60 md:flex" aria-label="Primary">
          <a className="link-underline hover:text-ink" href="#playground">
            Playground
          </a>
          <a className="link-underline hover:text-ink" href="#how">
            How it works
          </a>
          <a className="link-underline hover:text-ink" href="#docs">
            Integration
          </a>
        </nav>
        <div className="flex items-center gap-2.5">
          <span className="hidden items-center gap-1.5 rounded-full border border-ink/10 bg-cream/60 px-3 py-1.5 font-mono text-[10px] text-ink/50 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-teal" />
            MIT · self-hostable
          </span>
          <a
            href="#playground"
            className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-cream transition-colors hover:bg-ink/85 md:hidden"
          >
            Take the test
          </a>
        </div>
      </header>

      <main>
        {/* ======================= Hero ======================= */}
        <section className="section-shell relative pb-16 pt-8 sm:pt-12 lg:pb-24 lg:pt-16">
          <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 xl:gap-12">
            <div className="rise-in">
              <p className="inline-flex items-center gap-2.5 rounded-full border border-ink/10 bg-cream/70 px-3.5 py-1.5 text-[12px] font-medium text-ink/65 backdrop-blur-sm">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-35" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
                </span>
                Open-source cognitive verification
                <span className="font-mono text-[10px] text-ink/35">v0.1</span>
              </p>

              <h1 className="hero-title mt-6 text-ink">
                Prove you&rsquo;re human.
                <span className="block pt-1 italic text-ink/85" style={{ fontWeight: 400 }}>
                  Show how sharp you are.
                </span>
              </h1>

              <p className="mt-7 max-w-[52ch] text-[16.5px] leading-[1.68] text-ink/65">
                IQaptcha replaces the checkbox with a fast adaptive reasoning test. Four procedural puzzle engines, a 2PL IRT model and a signed token
                your backend can verify — gate any page by minimum IQ, or simply read the score.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="#playground"
                  className="group inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 text-[14px] font-semibold text-cream shadow-[0_18px_30px_-18px_rgba(23,26,31,.8)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-ink/90"
                >
                  Take the test
                  <IconArrowDown className="h-4 w-4 transition-transform duration-200 group-hover:translate-y-0.5" />
                </a>
                <a
                  href="#docs"
                  className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-cream/50 px-6 py-3.5 text-[14px] font-semibold text-ink/80 transition-colors duration-200 hover:border-ink/45 hover:bg-cream hover:text-ink"
                >
                  Copy the integration
                </a>
              </div>

              <dl className="mt-11 grid max-w-[540px] grid-cols-3 divide-x divide-ink/10 border-y border-ink/10 py-5">
                <div className="pr-4">
                  <dt className="font-mono text-[9.5px] font-medium uppercase tracking-[0.15em] text-ink/40">Puzzles per test</dt>
                  <dd className="font-display mt-2 text-[29px] font-medium leading-none tracking-[-0.03em] text-ink sm:text-[34px]">5–7</dd>
                  <p className="mt-2 text-[11.5px] text-ink/45">about a minute</p>
                </div>
                <div className="px-4">
                  <dt className="font-mono text-[9.5px] font-medium uppercase tracking-[0.15em] text-ink/40">Puzzle supply</dt>
                  <dd className="font-display mt-2 text-[29px] font-medium leading-none tracking-[-0.03em] text-ink sm:text-[34px]">∞</dd>
                  <p className="mt-2 text-[11.5px] text-ink/45">4 engines × 10 tiers, fresh seeds</p>
                </div>
                <div className="pl-4">
                  <dt className="font-mono text-[9.5px] font-medium uppercase tracking-[0.15em] text-ink/40">Widget, gzipped</dt>
                  <dd className="font-display mt-2 whitespace-nowrap text-[27px] font-medium leading-none tracking-[-0.03em] text-ink sm:text-[34px]">&lt;&nbsp;20&nbsp;KB</dd>
                  <p className="mt-2 text-[11.5px] text-ink/45">zero dependencies</p>
                </div>
              </dl>

              <p className="mt-5 flex max-w-[50ch] items-start gap-2 text-[11.5px] leading-relaxed text-ink/45">
                <IconShield className="mt-0.5 h-3.5 w-3.5 flex-none text-ink/35" />
                <span>
                  Honest by design: it is a speeded estimate of non-verbal reasoning with a wide confidence interval, not a clinical IQ assessment.
                </span>
              </p>
            </div>

            <div className="rise-in lg:pl-2" style={{ animationDelay: '120ms' }}>
              <HeroArtifact stemSvg={heroStem} />
            </div>
          </div>
        </section>

        {/* ======================= Playground ======================= */}
        <section id="playground" className="section-shell pb-20 sm:pb-28">
          <div className="flex flex-col gap-6 border-t border-ink/10 pt-12 sm:pt-16 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="eyebrow flex items-center gap-2.5 text-ink/45">
                <span className="text-accent">01</span>
                <span className="h-px w-8 bg-ink/20" />
                Live playground
              </p>
              <h2 className="display-h2 mt-4 max-w-[15ch] text-ink">
                Try the gate. <span className="font-normal italic text-ink/80">Meet your curve.</span>
              </h2>
            </div>
            <p className="max-w-[44ch] text-[14.5px] leading-relaxed text-ink/55 lg:pb-1.5">
              Pick a threshold, verify with the widget like a visitor would, and watch the host site check the signed token before the door opens.
              Your cognitive profile appears below the moment the backend accepts it.
            </p>
          </div>

          <div className="mt-8">
            <ClubPlayground />
          </div>
        </section>

        {/* ======================= How it works ======================= */}
        <section id="how" className="section-shell pb-20 sm:pb-28">
          <div className="border-t border-ink/10 pt-12 sm:pt-16">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="eyebrow flex items-center gap-2.5 text-ink/45">
                  <span className="text-accent">02</span>
                  <span className="h-px w-8 bg-ink/20" />
                  Under the hood
                </p>
                <h2 className="display-h2 mt-4 max-w-[16ch] text-ink">
                  Four engines. <span className="font-normal italic text-ink/80">One adaptive path.</span>
                </h2>
              </div>
              <p className="max-w-[46ch] text-[14.5px] leading-relaxed text-ink/55 lg:pb-1.5">
                No two runs see the same items. Every puzzle is generated from a fresh seed at request time, calibrated to one of ten difficulty tiers
                from IQ 75 to 155, and selected by a 2PL IRT model after each response.
              </p>
            </div>

            <EngineGallery />

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {HOW_STEPS.map((step) => (
                <div key={step.n} className="rounded-[22px] border border-ink/10 bg-cream/65 p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="num-mono text-[10.5px] font-medium text-ink/35">{step.n}</span>
                    <span className="rounded-full border border-ink/10 bg-white/60 px-2.5 py-1 font-mono text-[9.5px] font-medium text-ink/55">{step.chip}</span>
                  </div>
                  <h3 className="display-h3 mt-4 text-[22px] text-ink">{step.title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-ink/55">{step.body}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-col gap-4 rounded-[22px] border border-ink/10 bg-ink px-5 py-5 text-cream sm:flex-row sm:items-center sm:justify-between sm:px-7">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-full bg-cream/10 text-mint">
                  <IconShield className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[13.5px] font-semibold text-cream">The 2PL model behind every item</p>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-cream/55">
                    Each item contributes Fisher information where it is hardest — near its own difficulty. EAP on a 201-point grid turns 5–7 responses
                    into θ, an IQ score and a posterior interval.
                  </p>
                </div>
              </div>
              <code className="num-mono flex-none rounded-xl border border-cream/10 bg-cream/[.06] px-4 py-3 text-center text-[13px] text-cream/85">
                P = 1 / (1 + e<sup className="text-[9px]">−a(θ−b)</sup>)
              </code>
            </div>
          </div>
        </section>

        {/* ======================= Integration docs ======================= */}
        <section id="docs" className="section-shell pb-24 sm:pb-32">
          <div className="border-t border-ink/10 pt-12 sm:pt-16">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="eyebrow flex items-center gap-2.5 text-ink/45">
                  <span className="text-accent">03</span>
                  <span className="h-px w-8 bg-ink/20" />
                  Integration
                </p>
                <h2 className="display-h2 mt-4 max-w-[17ch] text-ink">
                  Three steps to gate <span className="font-normal italic text-ink/80">your own room.</span>
                </h2>
              </div>
              <p className="max-w-[44ch] text-[14.5px] leading-relaxed text-ink/55 lg:pb-1.5">
                One script tag, one backend call, one signed result. The reference stack is Bun + Hono for the API and Next.js for this playground, but
                any server that can POST JSON can verify a token.
              </p>
            </div>

            <div className="mt-9">
              <IntegrationDocs />
            </div>
          </div>
        </section>
      </main>

      {/* ======================= Footer ======================= */}
      <footer className="relative overflow-hidden border-t border-ink/10 bg-ink text-cream">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_120%_at_0%_0%,rgba(228,87,46,.16),transparent_55%)]" />
        <div className="section-shell relative grid gap-10 py-12 sm:py-14 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandMark inverted className="h-8 w-8" />
              <span className="font-display text-[24px] font-semibold tracking-[-0.025em]">IQaptcha</span>
            </div>
            <p className="mt-4 max-w-[46ch] text-[13.5px] leading-relaxed text-cream/60">
              Cognitive verification that measures fluid reasoning instead of asking you to tick a box. Open source, self-hostable and honest about its
              limits.
            </p>
            <p className="mt-3 max-w-[52ch] text-[12px] leading-relaxed text-cream/35">
              A speeded screening estimate of non-verbal reasoning — not a clinical IQ test. Please don’t use it for high-stakes decisions.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div>
              <h4 className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-cream/35">Explore</h4>
              <ul className="mt-3.5 space-y-2.5 text-[13px] text-cream/65">
                <li>
                  <a className="link-underline hover:text-cream" href="#playground">
                    Playground
                  </a>
                </li>
                <li>
                  <a className="link-underline hover:text-cream" href="#how">
                    How it works
                  </a>
                </li>
                <li>
                  <a className="link-underline hover:text-cream" href="#docs">
                    Integration
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-cream/35">Stack</h4>
              <ul className="mt-3.5 space-y-2.5 text-[13px] text-cream/65">
                <li>Bun workspaces</li>
                <li>Hono + Web Crypto</li>
                <li>Next.js + Tailwind</li>
              </ul>
            </div>
            <div>
              <h4 className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-cream/35">Docs</h4>
              <ul className="mt-3.5 space-y-2.5 font-mono text-[11.5px] text-cream/55">
                <li>README.md</li>
                <li>PSYCHOMETRICS.md</li>
                <li>.env.example</li>
              </ul>
            </div>
          </div>
        </div>
        <div className="relative border-t border-cream/10">
          <div className="section-shell flex flex-col gap-2 py-5 text-[11.5px] text-cream/35 sm:flex-row sm:items-center sm:justify-between">
            <span>© 2026 Hazem Ali · IQaptcha · MIT License</span>
            <span className="inline-flex items-center gap-2 font-mono text-[10px]">
              Built with Bun · Hono · Next.js
              <IconArrowRight className="h-3 w-3 text-cream/25" />
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
