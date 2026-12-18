export interface ClubBriefItem {
  kicker: string;
  title: string;
  body: string;
}

export interface Club {
  id: string;
  /** Public widget key (safe to ship to the browser). */
  siteKey: string;
  minIq: number;
  name: string;
  /** Short label for the threshold picker, e.g. "110+". */
  short: string;
  /** One-line description of the gate, shown in the dock. */
  blurb: string;
  /** Copy for the locked-room state. */
  room: string;
  /** Members-only content revealed after verification. */
  brief: ClubBriefItem[];
}

/**
 * Public playground configuration. These values are bundled into the browser.
 * The matching site secrets live only in app/api/verify/route.ts (server-side).
 */
export const CLUBS: readonly Club[] = [
  {
    id: 'lab',
    siteKey: 'iqaptcha_demo_100',
    minIq: 100,
    name: 'Open Lab',
    short: '100+',
    blurb: 'A friendly front door: average range or above.',
    room:
      'A friendly front door for curious generalists. If you can read a pattern, you belong in the room — no speciality required.',
    brief: [
      {
        kicker: 'Pattern of the week',
        title: 'Why a folded map is a rotation problem',
        body: 'Fold a paper cube from a cross-shaped net and you have solved a spatial problem three moves deep. This week we trace the same 24 rotations through packaging, origami and protein folds.',
      },
      {
        kicker: 'From the reading room',
        title: 'The checklist that makes hard problems easier',
        body: 'A short annotated excerpt on externalising working memory: why writing down the intermediate state frees up the part of your mind that does the transforming.',
      },
      {
        kicker: 'Members’ thread',
        title: 'What did you notice first in the 3×3 grid?',
        body: 'Forty-one readers describe the rules they spotted — rotation, fill parity, or the quiet dot count. The best explanations are surprisingly short.',
      },
    ],
  },
  {
    id: 'club',
    siteKey: 'iqaptcha_demo_110',
    minIq: 110,
    name: 'The 110 Club',
    short: '110+',
    blurb: 'Our flagship gate: above-average fluid reasoning.',
    room:
      'A members’ room for people who notice patterns other people walk past. Clear the IQ 110 gate to open the week’s puzzle brief, reading list and thread.',
    brief: [
      {
        kicker: 'Pattern of the week',
        title: 'The quiet symmetry of hexagonal tilings',
        body: 'Why the most efficient way to cover a floor is also a lesson in constraint stacking — and what it teaches about the rotation items that trip everyone up.',
      },
      {
        kicker: 'From the reading room',
        title: 'Judgment begins with a good picture',
        body: 'An excerpt on visual thinking: how experts compress a messy problem into a single mental image, and how to practise doing it faster.',
      },
      {
        kicker: 'Members’ thread',
        title: 'Show your working: one matrix, four readings',
        body: 'Members annotate the same progressive matrix and compare which rule they saw first. Spoiler: the fastest answer is not the most complete one.',
      },
    ],
  },
  {
    id: 'circle',
    siteKey: 'iqaptcha_demo_120',
    minIq: 120,
    name: 'The 120 Circle',
    short: '120+',
    blurb: 'A sharper gate for a more selective table.',
    room:
      'A sharper gate for a more selective table. The 120 Circle trades small talk for hard problems with clean answers.',
    brief: [
      {
        kicker: 'Pattern of the week',
        title: 'When a sequence lies to you',
        body: 'The first three terms suggest one rule; the fourth quietly forbids it. A field guide to holding several hypotheses at once without dropping the thread.',
      },
      {
        kicker: 'From the reading room',
        title: 'On mental rotation, twenty years later',
        body: 'What replication work has changed about Shepard and Metzler’s classic — and what it means for how we measure spatial ability now.',
      },
      {
        kicker: 'Members’ thread',
        title: 'Explain it in one sentence',
        body: 'Members compress this week’s trickiest overlay puzzle into a single sentence. The shortest entry so far is fourteen words.',
      },
    ],
  },
  {
    id: 'lounge',
    siteKey: 'iqaptcha_demo_130',
    minIq: 130,
    name: 'The 130 Lounge',
    short: '130+',
    blurb: 'Top ~2% by this battery. Bring your best spatial intuition.',
    room:
      'Top two percent by this battery. A quiet lounge for the beautifully obscure: cube rotations, high-order series, and very little small talk.',
    brief: [
      {
        kicker: 'Pattern of the week',
        title: 'The trefoil, the ring, and the orbit',
        body: 'Three glyphs that look almost identical at a glance — and why handedness is the only thing that separates a true rotation from a reflection.',
      },
      {
        kicker: 'From the reading room',
        title: 'Working memory is a stage, not a warehouse',
        body: 'Why flash-and-transform items reward a clean mental sketch more than raw storage capacity, and how to build one under time pressure.',
      },
      {
        kicker: 'Members’ thread',
        title: 'Design a puzzle you can’t solve',
        body: 'Members submit a rule that hides from them. The current winner uses three attributes and one deliberate red herring.',
      },
    ],
  },
];

export const DEFAULT_CLUB_ID = 'club';

export function getClub(id: string): Club {
  return CLUBS.find((c) => c.id === id) ?? (CLUBS[1] as Club);
}
