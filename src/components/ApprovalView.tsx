import { ArrowRight, Check, CircleCheck, Database, HardDrive, Lock, Shuffle, Sparkles, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { digestSanitisedObservation, hybridAvailable, type HybridResult } from '../ai/hybridText';
import { canonicalJson, CONSENT_STATEMENT, type FirewallResult } from '../privacy/firewall';
import type { SharedObservation, StoredObservation } from '../types';
import { cx, Notice, SourceBadge, Spinner } from './ui';

type Destination = { kind: 'firestore'; projectId: string } | { kind: 'local' };

export function PayloadBlock({ payload, hash }: { payload: SharedObservation; hash: string | null }) {
  const json = canonicalJson(payload, 2);
  return (
    <div className="overflow-hidden rounded-xl border border-forest-900 bg-forest-950 text-ivory-50">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ivory-50/10 px-4 py-2.5">
        <span className="eyebrow text-sage-300">Exact payload · {new TextEncoder().encode(canonicalJson(payload)).length} bytes</span>
        <span className="font-mono text-[10.5px] text-ivory-50/50" title="SHA-256 of the canonical payload">sha256 {hash ? `${hash.slice(0, 16)}…` : 'computing…'}</span>
      </div>
      <pre className="max-h-96 overflow-auto p-4 font-mono text-[12px] leading-relaxed" tabIndex={0} aria-label="Sanitised payload JSON">{json}</pre>
    </div>
  );
}

/** PATH 2 demonstration: PREFER_ON_DEVICE on an approved, sanitised record. */
export function HybridDigest({ observation }: { observation: SharedObservation }) {
  const [state, setState] = useState<{ busy: boolean; result: HybridResult | null }>({ busy: false, result: null });
  const available = hybridAvailable();
  const run = async () => {
    setState({ busy: true, result: null });
    setState({ busy: false, result: await digestSanitisedObservation(observation) });
  };
  return (
    <section className="card p-6" aria-labelledby="hyb-h">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow text-forest-600">Path 2 · InferenceMode.PREFER_ON_DEVICE</p>
          <h3 id="hyb-h" className="mt-2 text-[17px] font-semibold">Summarise this sanitised record</h3>
        </div>
        <Shuffle size={19} className="text-forest-600" aria-hidden="true" />
      </div>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        Only the sanitised fields above are used, so a cloud fallback is acceptable here. The badge shows where the request actually ran, as reported by the SDK.
      </p>
      {!available ? (
        <Notice className="mt-4" icon={<TriangleAlert size={17} />}>Hybrid inference needs a configured Firebase project, because it may fall back to the cloud. See “How it works” for setup.</Notice>
      ) : (
        <button type="button" className="btn btn-ghost mt-4" onClick={() => void run()} disabled={state.busy}>
          {state.busy ? <Spinner /> : <Sparkles size={15} aria-hidden="true" />} {state.result ? 'Run again' : 'Run hybrid summary'}
        </button>
      )}
      <div aria-live="polite">
        {state.result?.ok && (
          <div className="mt-4 rounded-xl bg-sage-100 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <SourceBadge source={state.result.reportedSource} />
              <span className="font-mono text-[11px] text-ink-mute">{(state.result.durationMs / 1000).toFixed(1)} s · tag: {state.result.digest.behaviourTag.replaceAll('_', ' ')}</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed">{state.result.digest.summary}</p>
            {state.result.reportedSource === 'in_cloud' && <p className="mt-2 text-xs text-ink-soft">The on-device model was not used for this request, so the SDK fell back to the cloud model.</p>}
            <p className="mt-2 text-xs text-ink-mute">AI-generated summary of the record. Not stored.</p>
          </div>
        )}
        {state.result && !state.result.ok && <Notice tone="clay" className="mt-4" icon={<TriangleAlert size={17} className="text-clay-600" />}>{state.result.message}</Notice>}
      </div>
    </section>
  );
}

interface ApprovalProps {
  result: FirewallResult;
  payloadHash: string | null;
  destination: Destination;
  submitting: boolean;
  error: string | null;
  onBack: () => void;
  onCancel: () => void;
  onApprove: () => void;
}

export function ApprovalView({ result, payloadHash, destination, submitting, error, onBack, onCancel, onApprove }: ApprovalProps) {
  const [consent, setConsent] = useState(false);
  const withheld = result.decisions.filter((d) => d.action === 'excluded');
  const transformed = result.decisions.filter((d) => d.action === 'transformed');

  return (
    <div className="rise mt-8">
      <div className="max-w-2xl">
        <p className="eyebrow text-forest-600">Final approval</p>
        <h2 className="mt-2 font-display text-4xl leading-tight text-forest-900 sm:text-5xl">Approve exactly what is shared</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">Nothing has been sent. This is the complete payload. If you approve, these bytes and an audit record are saved. Nothing else.</p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <section aria-labelledby="will-h">
          <h3 id="will-h" className="mb-3 flex items-center gap-2 text-[17px] font-semibold"><Check size={18} className="text-forest-600" aria-hidden="true" /> What will be shared</h3>
          <PayloadBlock payload={result.payload} hash={payloadHash} />

          <h3 className="mt-7 mb-3 text-[17px] font-semibold">Outbound checks</h3>
          <ul className="card divide-y divide-ink/8">
            {result.leakChecks.map((c) => (
              <li key={c.name} className="flex items-start gap-3 p-4">
                <span className={cx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full', c.passed ? 'bg-forest-700 text-ivory-50' : 'bg-clay-600 text-ivory-50')}>
                  {c.passed ? <Check size={12} /> : <X size={12} />}
                </span>
                <div>
                  <p className="text-sm font-semibold">{c.name}</p>
                  <p className="text-xs text-ink-soft">{c.detail}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-mute">These checks run on the serialised payload itself and block submission if any fails.</p>
        </section>

        <div className="space-y-6">
          <section className="rounded-2xl bg-forest-900 p-6 text-ivory-50" aria-labelledby="stay-h">
            <h3 id="stay-h" className="flex items-center gap-2 text-[17px] font-semibold"><Lock size={17} className="text-clay-100" aria-hidden="true" /> What stays private</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {withheld.map((d) => (
                <li key={d.field} className="flex gap-2.5"><X size={15} className="mt-0.5 shrink-0 text-clay-100" aria-hidden="true" /><span>{d.field}</span></li>
              ))}
              {transformed.map((d) => (
                <li key={d.field} className="flex gap-2.5"><Shuffle size={15} className="mt-0.5 shrink-0 text-sage-300" aria-hidden="true" /><span>The exact {d.field.toLowerCase()} (only the {d.field === 'Field notes' ? 'redacted' : 'generalised'} version is shared)</span></li>
              ))}
            </ul>
          </section>

          <section className="card p-6" aria-labelledby="why-h">
            <h3 id="why-h" className="text-[17px] font-semibold">Why it is shared</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              To be counted in regional summaries of which species are being observed, where broadly, and when. Analysts see sanitised records and thresholded aggregates. A cloud AI model may interpret those aggregates to suggest patterns for expert review.
            </p>
            <div className="mt-4 flex items-start gap-3 rounded-lg bg-ink/[0.04] p-3 text-sm">
              {destination.kind === 'firestore' ? <Database size={17} className="mt-0.5 shrink-0 text-forest-600" aria-hidden="true" /> : <HardDrive size={17} className="mt-0.5 shrink-0 text-ochre-600" aria-hidden="true" />}
              <p>
                <span className="font-semibold">Destination: </span>
                {destination.kind === 'firestore'
                  ? <>Cloud Firestore, project <span className="font-mono text-[12.5px]">{destination.projectId}</span>, under an anonymous contributor identity.</>
                  : 'This browser only. No Firebase project is configured, so the sanitised record is saved to a local ledger and nothing is sent to any server.'}
              </p>
            </div>
          </section>

          <section className="card border-forest-600/30 p-6">
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="mt-1 h-5 w-5 accent-forest-700" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span className="text-sm leading-relaxed">{CONSENT_STATEMENT}</span>
            </label>
            {error && <Notice tone="clay" className="mt-4" icon={<TriangleAlert size={17} className="text-clay-600" />}>{error}</Notice>}
            <button type="button" className="btn btn-primary mt-5 w-full" disabled={!consent || submitting || !result.allChecksPassed || !payloadHash} onClick={onApprove}>
              {submitting ? <><Spinner /> Sharing…</> : <>Approve and share <ArrowRight size={16} aria-hidden="true" /></>}
            </button>
            <div className="mt-3 flex gap-3">
              <button type="button" className="btn btn-ghost flex-1" onClick={onBack} disabled={submitting}>Back</button>
              <button type="button" className="btn btn-danger flex-1" onClick={onCancel} disabled={submitting}>Cancel, share nothing</button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export function ReceiptView({ record, onAnother }: { record: StoredObservation; onAnother: () => void }) {
  const { id, ownerUid: _o, createdAt: _c, origin, audit, ...payload } = record;
  const local = origin === 'local';
  return (
    <div className="rise mt-8">
      <div className="flex items-start gap-4">
        <CircleCheck size={40} className="shrink-0 text-forest-600" aria-hidden="true" />
        <div>
          <h2 className="font-display text-4xl leading-tight text-forest-900 sm:text-5xl">{local ? 'Saved to the local ledger' : 'Sanitised observation shared'}</h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
            {local
              ? 'No Firebase project is configured, so this record lives only in this browser. Nothing was sent to a server. Your photograph and exact location have been cleared from this page.'
              : 'The payload below and its audit record were written to Cloud Firestore. Your photograph and exact location were never sent.'}
          </p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <PayloadBlock payload={payload} hash={audit?.payloadSha256 ?? null} />
          <dl className="card mt-5 grid gap-x-6 gap-y-4 p-5 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-ink-mute">Record id</dt><dd className="font-mono text-[12.5px] break-all">{id}</dd></div>
            <div><dt className="text-xs text-ink-mute">Destination</dt><dd className="font-semibold">{local ? 'Local ledger (this browser)' : 'Cloud Firestore'}</dd></div>
            <div className="sm:col-span-2"><dt className="text-xs text-ink-mute">Payload SHA-256 (in the audit record)</dt><dd className="font-mono text-[11.5px] break-all">{audit?.payloadSha256}</dd></div>
          </dl>
        </div>
        <div className="space-y-5">
          <HybridDigest observation={payload} />
          <div className="flex flex-col gap-3">
            <Link to={`/evidence?record=${encodeURIComponent(id)}`} className="btn btn-primary">Inspect the audit trail <ArrowRight size={16} aria-hidden="true" /></Link>
            <Link to="/intelligence" className="btn btn-ghost">Explore conservation intelligence</Link>
            <button type="button" className="btn btn-ghost" onClick={onAnother}>Submit another observation</button>
          </div>
        </div>
      </div>
    </div>
  );
}
