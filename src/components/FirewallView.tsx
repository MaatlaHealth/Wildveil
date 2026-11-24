import { ArrowRight, Ban, Check, Download, Eye, ImageOff, Lock, Shuffle, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { FirewallResult } from '../privacy/firewall';
import { cellEdgeKm } from '../privacy/location';
import type { StripResult } from '../privacy/metadata';
import { formatPeriod } from '../privacy/period';
import { SENSITIVITY_LABEL } from '../privacy/sensitivity';
import { SENSITIVITY_LEVELS, type AiSuggestion, type FieldAction, type PrivateEvidence, type Sensitivity } from '../types';
import { Badge, cx, Notice, SensitivityBadge } from './ui';

const ACTION_META: Record<FieldAction, { label: string; icon: typeof Check; chip: string }> = {
  retained: { label: 'Retained', icon: Check, chip: 'bg-forest-700/12 text-forest-700' },
  transformed: { label: 'Transformed', icon: Shuffle, chip: 'bg-ochre-100 text-ochre-600' },
  excluded: { label: 'Excluded', icon: Ban, chip: 'bg-clay-100 text-clay-700' },
};

export function ActionChip({ action }: { action: FieldAction }) {
  const { label, icon: Icon, chip } = ACTION_META[action];
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap', chip)}>
      <Icon size={12} aria-hidden="true" /> {label}
    </span>
  );
}

export function RedactedText({ text }: { text: string }) {
  const parts = text.split(/(\[removed: [^\]]+\])/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('[removed:') ? (
          <mark key={i} className="rounded bg-forest-900 px-1.5 py-0.5 font-mono text-[11px] text-ivory-50">{p.slice(1, -1)}</mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

/** Abstract diagram of the grid cell. No map tiles are requested, so the exact point is not disclosed to a tile server. */
function CellDiagram({ variant, fx, fy }: { variant: 'private' | 'shared'; fx: number; fy: number }) {
  const s = 132;
  const x = 14 + fx * s;
  const y = 14 + fy * s;
  const dark = variant === 'private';
  const line = dark ? 'rgba(244,239,228,0.28)' : 'rgba(27,28,26,0.22)';
  return (
    <svg viewBox="0 0 160 160" className="h-36 w-36 shrink-0" role="img" aria-label={dark ? 'Exact position inside the grid cell' : 'Only the grid cell is shared'}>
      <defs>
        <pattern id="wv-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="#2f5d46" strokeWidth="2.2" opacity="0.4" />
        </pattern>
      </defs>
      <rect x="14" y="14" width={s} height={s} fill={dark ? 'transparent' : 'url(#wv-hatch)'} stroke={dark ? '#f4efe4' : '#12261e'} strokeWidth="1.5" />
      {[1, 2, 3].map((i) => (
        <g key={i}>
          <line x1={14 + (s / 4) * i} y1="14" x2={14 + (s / 4) * i} y2={14 + s} stroke={line} strokeDasharray="2 3" />
          <line x1="14" y1={14 + (s / 4) * i} x2={14 + s} y2={14 + (s / 4) * i} stroke={line} strokeDasharray="2 3" />
        </g>
      ))}
      {dark && (
        <>
          <line x1={x} y1="14" x2={x} y2={14 + s} stroke="#e2a48c" strokeWidth="0.75" />
          <line x1="14" y1={y} x2={14 + s} y2={y} stroke="#e2a48c" strokeWidth="0.75" />
          <circle cx={x} cy={y} r="9" fill="#e2a48c" opacity="0.25" />
          <circle cx={x} cy={y} r="4" fill="#e2a48c" />
        </>
      )}
    </svg>
  );
}

function Row({ label, children, dark }: { label: string; children: ReactNode; dark?: boolean }) {
  return (
    <div className={cx('border-b py-3 last:border-0', dark ? 'border-ivory-50/10' : 'border-ink/8')}>
      <dt className={cx('text-[11px] font-medium', dark ? 'text-ivory-50/50' : 'text-ink-mute')}>{label}</dt>
      <dd className="mt-1 min-w-0 text-sm break-words">{children}</dd>
    </div>
  );
}

interface Props {
  evidence: PrivateEvidence;
  previewUrl: string | null;
  result: FirewallResult;
  suggestion: AiSuggestion | null;
  strip: StripResult | null;
  stripVerified: boolean | null;
  includeNotes: boolean;
  onIncludeNotes: (v: boolean) => void;
  userSensitivity: Sensitivity | null;
  onUserSensitivity: (v: Sensitivity | null) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function FirewallView(props: Props) {
  const { evidence, previewUrl, result, suggestion, strip, stripVerified } = props;
  const { payload, decisions, cell } = result;
  const [ack, setAck] = useState(false);
  const loc = evidence.location;
  const exif = evidence.exif;
  const counts = {
    retained: decisions.filter((d) => d.action === 'retained').length,
    transformed: decisions.filter((d) => d.action === 'transformed').length,
    excluded: decisions.filter((d) => d.action === 'excluded').length,
  };
  const fx = loc && cell ? (loc.lon - cell.west) / cell.cellSizeDeg : 0.5;
  const fy = loc && cell ? 1 - (loc.lat - cell.south) / cell.cellSizeDeg : 0.5;
  const km = cell ? cellEdgeKm(cell.cellSizeDeg, cell.south + cell.cellSizeDeg / 2) : null;
  const clues = suggestion?.visibleLocationClues ?? [];
  const removable = strip?.segments.filter((s) => s.stripped) ?? [];

  const downloadStripped = () => {
    if (!strip) return;
    const blob = new Blob([strip.bytes as BlobPart], { type: strip.kind === 'jpeg' ? 'image/jpeg' : 'image/png' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wildveil-stripped.${strip.kind === 'jpeg' ? 'jpg' : 'png'}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div className="rise mt-8">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <p className="eyebrow text-forest-600">Deterministic code · no AI involved in this step</p>
          <h2 className="mt-2 font-display text-4xl leading-tight text-forest-900 sm:text-5xl">The Privacy Firewall</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
            On the left, everything this browser knows about your observation. On the right, the only data that would be shared. Nothing has been sent yet.
          </p>
        </div>
        <div className="flex gap-2">
          <ActionChip action="retained" /> <span className="font-mono text-sm">{counts.retained}</span>
          <ActionChip action="transformed" /> <span className="font-mono text-sm">{counts.transformed}</span>
          <ActionChip action="excluded" /> <span className="font-mono text-sm">{counts.excluded}</span>
        </div>
      </div>

      {/* ---------------- side-by-side comparison ---------------- */}
      <div className="mt-8 grid overflow-hidden rounded-3xl border border-ink/15 shadow-xl shadow-forest-950/10 lg:grid-cols-[1fr_auto_1fr]">
        <section className="bg-forest-900 p-6 text-ivory-50 sm:p-8" aria-labelledby="private-h">
          <div className="flex items-center justify-between gap-3">
            <h3 id="private-h" className="eyebrow flex items-center gap-2 text-clay-100"><Lock size={13} aria-hidden="true" /> Private evidence</h3>
            <span className="text-xs text-ivory-50/50">Never leaves this device</span>
          </div>

          <div className="mt-5 flex gap-4">
            {previewUrl && <img src={previewUrl} alt="Original photograph (private)" className="h-36 w-36 shrink-0 rounded-xl object-cover ring-1 ring-ivory-50/15" />}
            {loc && cell && <CellDiagram variant="private" fx={fx} fy={fy} />}
          </div>

          <dl className="mt-4">
            <Row dark label="Original photograph"><span className="font-mono text-[13px]">{evidence.file.name} · {(evidence.file.size / 1024).toFixed(0)} KB</span></Row>
            <Row dark label="Exact coordinates">
              {loc ? <span className="font-mono text-[15px] text-clay-100">{loc.lat.toFixed(5)}, {loc.lon.toFixed(5)}</span> : <span className="text-ivory-50/50">Not provided</span>}
            </Row>
            <Row dark label="Original timestamp"><span className="font-mono text-[13px]">{evidence.observedAt.replace('T', ' ')}</span></Row>
            {exif && (
              <Row dark label={`EXIF metadata · ${exif.tagCount} tags`}>
                <ul className="space-y-0.5 font-mono text-[12.5px] text-ivory-50/80">
                  {exif.gps && <li>GPS {exif.gps.lat.toFixed(5)}, {exif.gps.lon.toFixed(5)}{exif.gps.altitudeM !== null ? ` · alt ${Math.round(exif.gps.altitudeM)} m` : ''}</li>}
                  {exif.capturedAt && <li>Captured {exif.capturedAt.replace('T', ' ')}</li>}
                  {(exif.make || exif.model) && <li>Camera {[exif.make, exif.model].filter(Boolean).join(' ')}</li>}
                  {exif.lens && <li>Lens {exif.lens}</li>}
                  {exif.software && <li>Software {exif.software}</li>}
                  {exif.serialNumber && <li>Serial {exif.serialNumber}</li>}
                  {exif.ownerName && <li>Owner {exif.ownerName}</li>}
                </ul>
              </Row>
            )}
            {!exif && <Row dark label="EXIF metadata"><span className="text-ivory-50/50">None found in this file</span></Row>}
            {evidence.notes.trim() && <Row dark label="Your notes, as written"><span className="text-ivory-50/85">“{evidence.notes.trim()}”</span></Row>}
            <Row dark label="Sensitive details detected">
              <ul className="flex flex-wrap gap-1.5">
                {exif?.gps && <li className="rounded-full bg-clay-600/40 px-2.5 py-1 text-xs">Embedded GPS</li>}
                {exif?.serialNumber && <li className="rounded-full bg-clay-600/40 px-2.5 py-1 text-xs">Device serial</li>}
                {result.notes.redactions.map((r) => <li key={r.kind} className="rounded-full bg-clay-600/40 px-2.5 py-1 text-xs first-letter:uppercase">{r.kind} in notes ×{r.count}</li>)}
                {clues.length > 0 && <li className="rounded-full bg-clay-600/40 px-2.5 py-1 text-xs">Possible visual location clues</li>}
                {!exif?.gps && !exif?.serialNumber && result.notes.redactions.length === 0 && clues.length === 0 && <li className="text-ivory-50/50">None detected by the rules</li>}
              </ul>
            </Row>
          </dl>
        </section>

        <div className="relative flex items-center justify-center overflow-hidden bg-forest-700 px-4 py-3 lg:w-16 lg:py-0" aria-hidden="true">
          <div className="veil-sweep pointer-events-none absolute inset-0 hidden bg-gradient-to-b from-transparent via-sage-300/30 to-transparent lg:block" />
          <span className="eyebrow relative flex items-center gap-2 text-ivory-50 lg:[writing-mode:vertical-rl] lg:rotate-180">
            Firewall <ArrowRight size={13} className="rotate-90 lg:rotate-180" />
          </span>
        </div>

        <section className="bg-ivory-50 p-6 sm:p-8" aria-labelledby="shared-h">
          <div className="flex items-center justify-between gap-3">
            <h3 id="shared-h" className="eyebrow flex items-center gap-2 text-forest-600"><Eye size={13} aria-hidden="true" /> Proposed shared observation</h3>
            <span className="text-xs text-ink-mute">Awaiting your approval</span>
          </div>

          <div className="mt-5 flex gap-4">
            <div className="flex h-36 w-36 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-ink/25 text-center text-ink-mute">
              <ImageOff size={22} aria-hidden="true" />
              <span className="mt-2 text-[11px] leading-tight font-medium">No photograph<br />is shared</span>
            </div>
            {cell && <CellDiagram variant="shared" fx={fx} fy={fy} />}
          </div>

          <dl className="mt-4">
            <Row label={payload.identification.status === 'confirmed' ? 'Species · confirmed by you' : 'Species · provisional'}>
              <span className="font-display text-[26px] leading-tight text-forest-900">{payload.species.commonName}</span>
              {payload.species.scientificName && <span className="ml-2 text-sm text-ink-soft italic">{payload.species.scientificName}</span>}
            </Row>
            <Row label="Generalised region">
              {payload.region ? (
                <>
                  <span className="text-[15px] font-semibold">{payload.region.label}</span>
                  <span className="mt-0.5 block text-xs text-ink-mute">
                    {payload.region.cellSizeDeg}° grid cell{km ? `, about ${km.ns} × ${km.ew} km` : ''} · id <span className="font-mono">{payload.region.cellId}</span>
                  </span>
                </>
              ) : (
                <span className="text-ink-mute">No region (no location provided)</span>
              )}
            </Row>
            <Row label="Observation period"><span className="text-[15px] font-semibold">{formatPeriod(payload.period.value)}</span><span className="ml-2 text-xs text-ink-mute">to the {payload.period.granularity}</span></Row>
            <Row label="Sensitivity classification"><SensitivityBadge level={payload.sensitivity} /></Row>
            <Row label="Sanitised notes">{payload.notes ? <span className="leading-relaxed">“<RedactedText text={payload.notes} />”</span> : <span className="text-ink-mute">None shared</span>}</Row>
            <Row label="Category · identification"><span className="capitalize">{payload.category}</span> · {payload.identification.origin.replaceAll('_', ' ')}</Row>
          </dl>
        </section>
      </div>

      {/* ---------------- field ledger ---------------- */}
      <section className="mt-10" aria-labelledby="ledger-h">
        <h3 id="ledger-h" className="font-display text-3xl text-forest-900">Field by field</h3>
        <div className="card mt-4 divide-y divide-ink/8 overflow-hidden">
          {decisions.map((d) => (
            <div key={d.field} className="grid gap-x-6 gap-y-2 p-4 sm:p-5 lg:grid-cols-[11rem_1fr_1fr_8rem] lg:items-start">
              <p className="text-sm font-semibold">{d.field}</p>
              <div className="min-w-0">
                <p className="text-[11px] text-ink-mute lg:hidden">Private</p>
                <p className={cx('font-mono text-[12.5px] break-words', d.action !== 'retained' && 'text-clay-700 line-through decoration-clay-600/40')}>{d.privateValue}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-ink-mute lg:hidden">Shared</p>
                <p className="text-[13.5px] font-semibold break-words">{d.sharedValue ? <RedactedText text={d.sharedValue} /> : <span className="font-normal text-ink-mute">Nothing</span>}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">{d.rule}</p>
              </div>
              <div className="lg:justify-self-end"><ActionChip action={d.action} /></div>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------- controls ---------------- */}
      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <section className="card p-6" aria-labelledby="ctl-h">
          <h3 id="ctl-h" className="text-[17px] font-semibold">Your controls</h3>
          <label className="mt-4 flex cursor-pointer items-start gap-3">
            <input type="checkbox" className="mt-1 h-4.5 w-4.5 accent-forest-700" checked={props.includeNotes} onChange={(e) => props.onIncludeNotes(e.target.checked)} disabled={!evidence.notes.trim()} />
            <span className="text-sm"><span className="font-semibold">Share sanitised notes</span><span className="block text-xs leading-relaxed text-ink-mute">Redaction is rule-based and cannot catch every phrasing. Read the shared version above, and untick this if anything identifying remains.</span></span>
          </label>
          <div className="mt-5">
            <label htmlFor="sens" className="field-label">Sensitivity</label>
            <select
              id="sens"
              className="field-input"
              value={props.userSensitivity ?? ''}
              onChange={(e) => props.onUserSensitivity((e.target.value || null) as Sensitivity | null)}
            >
              <option value="">Automatic ({SENSITIVITY_LABEL[result.sensitivity.tableLevel]} from the rule table{suggestion ? `, AI suggests ${SENSITIVITY_LABEL[suggestion.possibleSensitivity]}` : ''})</option>
              {SENSITIVITY_LEVELS.filter((l) => l !== 'standard').map((l) => <option key={l} value={l}>Raise to {SENSITIVITY_LABEL[l]}</option>)}
            </select>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-mute">Higher sensitivity means a coarser grid cell and period. It can be raised here, never lowered below the rule table. The table is illustrative, not an authoritative conservation list.</p>
          </div>
        </section>

        <section className="card p-6" aria-labelledby="pix-h">
          <h3 id="pix-h" className="flex items-center gap-2 text-[17px] font-semibold"><TriangleAlert size={17} className="text-ochre-600" aria-hidden="true" /> What metadata stripping cannot do</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            WILDVEIL does not share your photograph. If you share it elsewhere, removing metadata is not enough: landmarks, signs, roads and terrain in the picture can still reveal where it was taken.
          </p>
          {clues.length > 0 ? (
            <div className="mt-3 rounded-lg bg-ochre-100/70 p-3 text-sm">
              <p className="font-semibold">The on-device model noticed possible location clues:</p>
              <ul className="mt-1 list-disc pl-5">{clues.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
          ) : (
            <p className="mt-3 text-xs text-ink-mute">{suggestion ? 'The on-device model did not list visual location clues. That is not a guarantee. Check the picture yourself.' : 'The photo was not analysed for visual clues. Check the picture yourself.'}</p>
          )}
          {strip && (
            <div className="mt-4 border-t border-ink/10 pt-4">
              <p className="text-sm">
                <span className="font-semibold">{removable.length} metadata block{removable.length === 1 ? '' : 's'}</span> ({strip.removedBytes.toLocaleString()} bytes) can be removed from a local copy.
                {removable.length > 0 && stripVerified && <Badge tone="forest" className="ml-2"><Check size={11} /> Verified by re-reading</Badge>}
              </p>
              {removable.length > 0 && (
                <ul className="mt-2 space-y-0.5 font-mono text-[11.5px] text-ink-soft">
                  {removable.map((s, i) => <li key={i}>{s.kind} · {s.label} · {s.bytes.toLocaleString()} B</li>)}
                </ul>
              )}
              <label className="mt-3 flex cursor-pointer items-start gap-3">
                <input type="checkbox" className="mt-1 h-4.5 w-4.5 accent-forest-700" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                <span className="text-sm">I have looked at the photograph and understand it may still reveal a location visually.</span>
              </label>
              <button type="button" className="btn btn-ghost mt-3" disabled={!ack} onClick={downloadStripped}>
                <Download size={15} aria-hidden="true" /> Save a metadata-stripped copy to this device
              </button>
            </div>
          )}
        </section>
      </div>

      {!result.allChecksPassed && (
        <Notice tone="clay" icon={<TriangleAlert size={18} className="text-clay-600" />} title="An outbound check failed" className="mt-6">
          {result.leakChecks.filter((c) => !c.passed).map((c) => c.detail).join(' ')} Submission is blocked. Untick “Share sanitised notes” or edit your notes on the first step.
        </Notice>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" className="btn btn-ghost" onClick={props.onBack}>Back</button>
        <button type="button" className="btn btn-primary flex-1 sm:flex-none sm:px-8" onClick={props.onContinue} disabled={!result.allChecksPassed}>
          Review and approve <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
