import { ArrowRight, ArrowUpRight, Ban, Check, Cloud, Cpu, EyeOff, Lock, Shuffle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Contours } from '../components/ui';

const PRIVATE_ROWS = [
  { k: 'Photograph', v: 'IMG_4821.jpg · 4.2 MB' },
  { k: 'GPS position', v: '−24.98765, 31.59214' },
  { k: 'Captured', v: '20 Nov 2026 · 06:42:10' },
  { k: 'Device', v: 'Camera body · serial no.' },
  { k: 'Field notes', v: '“…200 m past the north gate”' },
];

const SHARED_ROWS = [
  { k: 'Species', v: 'White rhinoceros', tag: 'retained' },
  { k: 'Region', v: 'Greater Lowveld · 1° cell', tag: 'generalised' },
  { k: 'Period', v: 'November 2026', tag: 'generalised' },
  { k: 'Sensitivity', v: 'High', tag: 'retained' },
  { k: 'Notes', v: '“…[removed: landmark]”', tag: 'redacted' },
];

function FirewallVisual() {
  return (
    <figure className="rise rise-2 relative">
      <div className="grid overflow-hidden rounded-3xl border border-ivory-50/15 bg-forest-950/60 shadow-2xl shadow-black/30 sm:grid-cols-[1fr_auto_1fr]">
        <div className="p-5 sm:p-6">
          <p className="eyebrow flex items-center gap-2 text-clay-100/80">
            <Lock size={12} aria-hidden="true" /> Private evidence
          </p>
          <p className="mt-1 text-xs text-ivory-50/50">Stays on your device</p>
          <ul className="mt-5 space-y-3">
            {PRIVATE_ROWS.map((r) => (
              <li key={r.k} className="border-b border-ivory-50/8 pb-3 last:border-0">
                <p className="text-[11px] text-ivory-50/45">{r.k}</p>
                <p className="mt-0.5 truncate font-mono text-[12.5px] text-ivory-50/85">{r.v}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center justify-center overflow-hidden border-y border-ivory-50/10 bg-forest-800 px-3 py-3 sm:w-14 sm:border-x sm:border-y-0 sm:py-0">
          <div className="veil-sweep pointer-events-none absolute inset-x-0 top-0 hidden h-full bg-gradient-to-b from-transparent via-sage-400/25 to-transparent sm:block" />
          <span className="eyebrow relative text-sage-300 sm:[writing-mode:vertical-rl] sm:rotate-180">Privacy Firewall</span>
        </div>

        <div className="bg-ivory-100 p-5 text-ink sm:p-6">
          <p className="eyebrow flex items-center gap-2 text-forest-600">
            <Check size={12} aria-hidden="true" /> Shared observation
          </p>
          <p className="mt-1 text-xs text-ink-mute">Only after you approve</p>
          <ul className="mt-5 space-y-3">
            {SHARED_ROWS.map((r) => (
              <li key={r.k} className="border-b border-ink/8 pb-3 last:border-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-ink-mute">{r.k}</p>
                  <span className="font-mono text-[10px] text-forest-600 uppercase">{r.tag}</span>
                </div>
                <p className="mt-0.5 truncate text-[13.5px] font-semibold">{r.v}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-ivory-50/45">Illustrative example. Values are invented for explanation.</figcaption>
    </figure>
  );
}

const RULES = [
  { icon: Check, title: 'Retained', body: 'The species you confirmed and its sensitivity class. The minimum needed to count what is being seen, and where, broadly.', tone: 'text-forest-600' },
  { icon: Shuffle, title: 'Transformed', body: 'Exact coordinates snap to a grid cell of 28 to 111 km. Exact dates reduce to a week or a month. Notes are pattern-redacted.', tone: 'text-ochre-600' },
  { icon: Ban, title: 'Excluded', body: 'The photograph itself, EXIF GPS, capture time, camera, serial numbers and file name never leave the browser.', tone: 'text-clay-600' },
];

const PATHS = [
  {
    mode: 'ONLY_ON_DEVICE',
    icon: Cpu,
    title: 'Protected image analysis',
    body: 'Your original photograph is analysed by the model built into the browser. If that model is unavailable, analysis stops. It never falls back to the cloud.',
  },
  {
    mode: 'PREFER_ON_DEVICE',
    icon: Shuffle,
    title: 'Hybrid text inference',
    body: 'Already-sanitised records are summarised on-device when possible, in the cloud when not. The interface shows which one actually ran.',
  },
  {
    mode: 'ONLY_IN_CLOUD',
    icon: Cloud,
    title: 'Cloud conservation intelligence',
    body: 'A cloud model interprets thresholded regional aggregates. The numbers are computed in code. The model only suggests what may merit expert review.',
  },
];

const STEPS = [
  ['Capture', 'Add a photograph, a date and a location. Everything is read locally.'],
  ['Analyse on-device', 'The built-in model proposes a species. You confirm, correct or mark it uncertain.'],
  ['Inspect the firewall', 'See each field side by side: what is kept, changed or withheld, and why.'],
  ['Approve', 'Review the exact payload, byte for byte. Nothing is sent until you approve.'],
  ['Contribute', 'Your sanitised observation joins regional intelligence, with an audit record you can verify.'],
];

export default function Landing() {
  return (
    <>
      <section className="relative overflow-hidden bg-forest-900 text-ivory-50">
        <Contours className="pointer-events-none absolute inset-0 h-full w-full text-sage-400/[0.13]" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 pt-16 pb-20 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-16 lg:pt-24 lg:pb-28">
          <div>
            <p className="eyebrow rise text-sage-300">Privacy-preserving wildlife intelligence</p>
            <h1 className="rise rise-1 mt-5 font-display text-[clamp(2.9rem,7.4vw,5.6rem)] leading-[0.95] tracking-tight">
              Wildlife intelligence. <em className="text-sage-300">Without exposing wildlife.</em>
            </h1>
            <p className="rise rise-2 mt-6 max-w-xl text-lg leading-relaxed text-ivory-50/75">
              Contribute observations, protect sensitive locations and help conservation teams understand what is happening across ecosystems.
            </p>
            <div className="rise rise-3 mt-9 flex flex-wrap gap-3">
              <Link to="/capture" className="btn btn-light">
                Submit an observation <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/intelligence" className="btn btn-ghost-light">
                Explore conservation intelligence
              </Link>
            </div>
            <p className="rise rise-4 mt-8 flex items-center gap-2 text-sm text-ivory-50/55">
              <EyeOff size={15} aria-hidden="true" /> Your photograph and exact coordinates are never uploaded.
            </p>
          </div>
          <FirewallVisual />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <div>
            <p className="eyebrow text-forest-600">The problem</p>
            <h2 className="mt-4 font-display text-4xl leading-[1.05] tracking-tight text-forest-900 sm:text-5xl">A helpful sighting can become a map for the wrong person.</h2>
          </div>
          <div className="space-y-6 text-[17px] leading-relaxed text-ink-soft">
            <p>
              Observations from visitors, guides and residents are valuable to conservation teams. But a photograph carries more than an animal. It can
              carry GPS coordinates, a timestamp accurate to the second, and scenery that someone could recognise.
            </p>
            <p>
              For species targeted by poaching, trafficking or disturbance, that detail is a liability. So people either overshare, or stop sharing at
              all. WILDVEIL is built for the space between: contribute what conservation needs, and nothing that puts an animal at risk.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-ink/10 bg-ivory-50">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className="eyebrow text-forest-600">The Privacy Firewall</p>
            <h2 className="mt-4 font-display text-4xl leading-[1.05] tracking-tight text-forest-900 sm:text-5xl">Every field is retained, transformed or excluded. You see which, and why.</h2>
            <p className="mt-5 text-[17px] leading-relaxed text-ink-soft">
              Sanitisation is ordinary, deterministic code that runs in your browser and is covered by tests. No language model decides what is safe to
              share.
            </p>
          </div>
          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-ink/10 bg-ink/10 md:grid-cols-3">
            {RULES.map(({ icon: Icon, title, body, tone }) => (
              <div key={title} className="bg-ivory-50 p-7">
                <Icon className={tone} size={22} aria-hidden="true" />
                <h3 className="mt-5 font-display text-3xl text-forest-900">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{body}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 max-w-3xl text-sm leading-relaxed text-ink-mute">
            A limit worth stating: removing metadata does not remove what is visible in a picture. Landmarks and terrain can still identify a place,
            which is why WILDVEIL does not share photographs by default.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="eyebrow text-forest-600">Hybrid AI, used deliberately</p>
            <h2 className="mt-4 font-display text-4xl leading-[1.05] tracking-tight text-forest-900 sm:text-5xl">Three inference paths. Each matched to how sensitive its input is.</h2>
          </div>
          <Link to="/system" className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest-700 underline-offset-4 hover:underline">
            See the live inference log <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          {PATHS.map(({ mode, icon: Icon, title, body }, i) => (
            <article key={mode} className="card flex flex-col p-7">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-ink-mute">PATH {i + 1}</span>
                <Icon size={20} className="text-forest-600" aria-hidden="true" />
              </div>
              <h3 className="mt-8 font-display text-[28px] leading-tight text-forest-900">{title}</h3>
              <p className="mt-3 flex-1 text-[15px] leading-relaxed text-ink-soft">{body}</p>
              <code className="mt-6 inline-block self-start rounded-md bg-forest-900 px-2.5 py-1.5 font-mono text-[11.5px] text-ivory-50">InferenceMode.{mode}</code>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-forest-900 text-ivory-50">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
          <p className="eyebrow text-sage-300">From sighting to signal</p>
          <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="border-t border-ivory-50/20 pt-5">
                <span className="font-display text-5xl text-sage-400">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="mt-4 text-[17px] font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ivory-50/65">{body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-16 flex flex-col items-start justify-between gap-6 border-t border-ivory-50/15 pt-10 md:flex-row md:items-center">
            <p className="max-w-xl font-display text-3xl leading-tight sm:text-4xl">Protect what you discover. Reveal only what conservation needs.</p>
            <Link to="/capture" className="btn btn-light shrink-0">
              Submit an observation <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
