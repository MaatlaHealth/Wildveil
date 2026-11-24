import { Check, Cloud, Cpu, Shuffle, Trash2, X } from 'lucide-react';
import { AI_CONFIG } from '../ai/config';
import { clearInferenceLog, useInferenceLog } from '../ai/inferenceLog';
import { localAnalysisPrecheck } from '../ai/protectedImage';
import { Badge, cx, Notice, PageHeader, SourceBadge } from '../components/ui';
import { clearLocalLedger, useLocalLedger } from '../data/localLedger';
import { firebaseProjectId, getAppCheckState, isFirebaseConfigured } from '../firebase/app';
import { useSession } from '../state/session';
import type { InferencePath } from '../types';

const ICONS: Record<InferencePath, typeof Cpu> = { protected_image: Cpu, hybrid_text: Shuffle, cloud_intelligence: Cloud };
const PATH_LABEL: Record<InferencePath, string> = { protected_image: 'Path 1 · Protected image', hybrid_text: 'Path 2 · Hybrid text', cloud_intelligence: 'Path 3 · Cloud intelligence' };

const NEVER = ['Original photographs', 'Exact coordinates', 'Exact dates and times', 'EXIF and device metadata', 'File names', 'Unredacted notes'];

const LIMITS = [
  'AI species suggestions can be wrong. They are labelled as suggestions and a person confirms, corrects or marks them uncertain.',
  'Generalising a location lowers disclosure risk. It does not remove it: a rare species in a small protected area can still be narrowed down.',
  'Notes redaction is pattern-based and will miss unusual phrasing. Contributors review the result and can withhold notes.',
  'Metadata stripping does not change pixels. A photograph can still show where it was taken, which is why photographs are not shared.',
  'The privacy threshold is suppression, not differential privacy. Analysts with access to sanitised records see them individually.',
  'The sensitivity table and named regions are illustrative, not authoritative conservation lists or boundaries.',
  'A cloud briefing is a prompt for expert review. It is not a verified conservation finding.',
];

function StatusRow({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <span className={cx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full', ok ? 'bg-forest-700 text-ivory-50' : 'bg-ink/15 text-ink-soft')}>{ok ? <Check size={12} /> : <X size={12} />}</span>
      <div><p className="text-sm font-semibold">{label}</p><p className="text-xs text-ink-soft">{detail}</p></div>
    </li>
  );
}

export default function System() {
  const log = useInferenceLog();
  const ledger = useLocalLedger();
  const session = useSession();
  const pre = localAnalysisPrecheck();
  const appCheck = getAppCheckState();

  return (
    <div className="pb-24">
      <PageHeader
        eyebrow="How it works"
        title="Three inference paths, one rule: match the model to the data"
        lede="Where each request runs is decided by how sensitive its input is. This page shows the configuration, what this browser can do, and a log of what the SDK actually reported."
      />
      <div className="mx-auto max-w-7xl space-y-12 px-5 sm:px-8">
        <section className="grid gap-5 lg:grid-cols-3" aria-label="Inference paths">
          {(Object.keys(AI_CONFIG.paths) as InferencePath[]).map((key, i) => {
            const p = AI_CONFIG.paths[key];
            const Icon = ICONS[key];
            return (
              <article key={key} className="card flex flex-col p-6">
                <div className="flex items-center justify-between"><span className="font-mono text-[11px] text-ink-mute">PATH {i + 1}</span><Icon size={20} className="text-forest-600" aria-hidden="true" /></div>
                <h2 className="mt-6 font-display text-[28px] leading-tight text-forest-900">{p.title}</h2>
                <dl className="mt-4 flex-1 space-y-3 text-sm">
                  <div><dt className="text-xs text-ink-mute">Input</dt><dd>{p.input}</dd></div>
                  <div><dt className="text-xs text-ink-mute">Behaviour</dt><dd>{p.guarantee}</dd></div>
                </dl>
                <code className="mt-5 self-start rounded-md bg-forest-900 px-2.5 py-1.5 font-mono text-[11.5px] text-ivory-50">mode: "{p.mode}"</code>
              </article>
            );
          })}
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="card p-6">
            <h2 className="font-display text-3xl text-forest-900">This browser and project</h2>
            <ul className="mt-3 divide-y divide-ink/8">
              <StatusRow ok={pre.supported} label="Built-in model API (Prompt API)" detail={pre.supported ? 'Exposed by this browser. Whether the model itself is ready is only known once you run Path 1.' : 'Not exposed by this browser. Path 1 will fail closed; species can be entered manually.'} />
              <StatusRow ok={isFirebaseConfigured} label="Firebase project" detail={isFirebaseConfigured ? `Configured: ${firebaseProjectId}` : 'Not configured. Paths 2 and 3 are disabled and submissions stay in this browser.'} />
              <StatusRow ok={appCheck !== 'not_configured'} label="Firebase App Check" detail={appCheck === 'active' ? 'reCAPTCHA Enterprise provider initialised.' : appCheck === 'debug' ? 'Debug provider active (development only).' : 'No site key configured.'} />
              <StatusRow ok={!!session.user} label="Authentication" detail={session.user ? `Signed in${session.user.isAnonymous ? ' anonymously' : ''} with role “${session.user.role}”.` : 'Not signed in. An anonymous contributor identity is created when you first submit.'} />
              <StatusRow ok={session.thresholds.source === 'remote_config'} label="Remote Config thresholds" detail={`Default ${session.thresholds.defaultThreshold}, floor ${session.thresholds.floor}, from ${session.thresholds.source === 'remote_config' ? 'Remote Config' : 'built-in defaults'}.`} />
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-ink-mute">
              On-device inference currently needs Chrome 139 or later on desktop. On older versions, enable <span className="font-mono">chrome://flags/#prompt-api-for-gemini-nano-multimodal-input</span> and restart.
            </p>
          </div>

          <div className="rounded-2xl bg-forest-900 p-6 text-ivory-50">
            <h2 className="font-display text-3xl">What never leaves the device</h2>
            <ul className="mt-4 grid gap-2.5 text-sm sm:grid-cols-2">
              {NEVER.map((n) => <li key={n} className="flex items-center gap-2.5"><X size={15} className="shrink-0 text-clay-100" aria-hidden="true" />{n}</li>)}
            </ul>
            <p className="mt-5 text-sm leading-relaxed text-ivory-50/70">
              The shared record has a strict schema with no field that could hold any of these. The same whitelist is enforced again by Firestore security rules, so the restriction does not depend on the interface behaving.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-ivory-50/70">
              One detail found while building: the Firebase SDK only creates its on-device adapter when the browser exposes the built-in model. Without it, a request would be routed to the cloud whatever the mode. WILDVEIL therefore checks for the adapter itself and refuses to hand a photograph to the SDK when it is absent.
            </p>
          </div>
        </section>

        <section aria-labelledby="log-h">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="log-h" className="font-display text-4xl text-forest-900">Inference log</h2>
              <p className="mt-1 text-sm text-ink-soft">Each entry records the mode requested and the source the SDK reported in <span className="font-mono text-[12.5px]">result.response.inferenceSource</span>. Kept in this browser only.</p>
            </div>
            {log.length > 0 && <button type="button" className="btn btn-ghost" onClick={clearInferenceLog}><Trash2 size={15} aria-hidden="true" /> Clear log</button>}
          </div>
          {log.length === 0 ? (
            <p className="card mt-5 p-8 text-center text-sm text-ink-soft">No inference has been attempted in this browser yet. Run an analysis in Field Capture to see entries here.</p>
          ) : (
            <ul className="card mt-5 divide-y divide-ink/8">
              {log.map((e) => (
                <li key={e.id} className="grid gap-2 p-4 sm:grid-cols-[13rem_1fr_auto] sm:items-center">
                  <div><p className="text-sm font-semibold">{PATH_LABEL[e.path]}</p><p className="font-mono text-[11px] text-ink-mute">{e.mode}</p></div>
                  <p className="text-sm text-ink-soft">{e.detail}</p>
                  <div className="flex items-center gap-2 sm:justify-end">
                    {e.outcome === 'success' ? <SourceBadge source={e.reportedSource} /> : <Badge tone={e.outcome === 'failed_closed' ? 'clay' : 'outline'}>{e.outcome === 'failed_closed' ? 'Failed closed' : 'Error'}</Badge>}
                    <span className="font-mono text-[11px] whitespace-nowrap text-ink-mute">{new Date(e.at).toLocaleTimeString()}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="card p-6">
            <h2 className="font-display text-3xl text-forest-900">Known limits</h2>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-ink-soft">
              {LIMITS.map((l) => <li key={l} className="flex gap-3"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-mute" />{l}</li>)}
            </ul>
          </div>
          <div className="card self-start p-6">
            <h2 className="font-display text-3xl text-forest-900">Local data</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">This browser holds {ledger.length} sanitised record{ledger.length === 1 ? '' : 's'} from your own submissions, with their audit entries. No photographs or coordinates are stored.</p>
            <button type="button" className="btn btn-danger mt-4" disabled={ledger.length === 0} onClick={() => { if (window.confirm('Remove all sanitised records saved in this browser? Records already in Firestore are not affected.')) clearLocalLedger(); }}>
              <Trash2 size={15} aria-hidden="true" /> Clear local ledger
            </button>
            <Notice className="mt-4">Clearing removes only this browser's copy.</Notice>
          </div>
        </section>
      </div>
    </div>
  );
}
