import { Check, ChevronLeft, ChevronRight, FileSearch, FlaskConical, Lock, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HybridDigest, PayloadBlock } from '../components/ApprovalView';
import { DataSourceBar } from '../components/DataSourceBar';
import { Badge, cx, Notice, PageHeader, SensitivityBadge, Spinner } from '../components/ui';
import { fetchAudit } from '../firebase/services';
import { canonicalJson, sha256Hex } from '../privacy/firewall';
import { formatPeriod } from '../privacy/period';
import { useRecords, type DataSource } from '../state/records';
import { SENSITIVITY_LEVELS, type AuditRecord, type SharedObservation, type StoredObservation } from '../types';

const PAGE = 12;

const sharedOf = (r: StoredObservation): SharedObservation => {
  const { id: _i, ownerUid: _o, createdAt: _c, origin: _g, audit: _a, ...shared } = r;
  return shared;
};

const ORIGIN_LABEL = { demo: 'Synthetic', local: 'Local ledger', firestore: 'Firestore' } as const;

function Detail({ record, onClose }: { record: StoredObservation; onClose: () => void }) {
  const shared = useMemo(() => sharedOf(record), [record]);
  const [audit, setAudit] = useState<AuditRecord | null>(record.audit ?? null);
  const [auditState, setAuditState] = useState<'idle' | 'loading' | 'missing'>('idle');
  const [hash, setHash] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setAudit(record.audit ?? null);
    setAuditState('idle');
    setHash(null);
    void sha256Hex(canonicalJson(shared)).then((h) => live && setHash(h));
    if (!record.audit && record.origin === 'firestore') {
      setAuditState('loading');
      fetchAudit(record.id)
        .then((a) => {
          if (!live) return;
          setAudit(a);
          setAuditState(a ? 'idle' : 'missing');
        })
        .catch(() => live && setAuditState('missing'));
    }
    return () => {
      live = false;
    };
  }, [record, shared]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const hashMatches = audit && hash ? audit.payloadSha256 === hash : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="detail-h">
      <button type="button" className="absolute inset-0 cursor-default bg-forest-950/50 backdrop-blur-[2px]" aria-label="Close record" onClick={onClose} />
      <div className="rise relative h-full w-full max-w-2xl overflow-y-auto bg-ivory-100 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-ink/10 bg-ivory-100/95 px-6 py-4 backdrop-blur">
          <p className="eyebrow text-forest-600">Sanitised record</p>
          <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-ink/5" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        <div className="space-y-6 p-6">
          <div>
            <div className="flex flex-wrap gap-2">
              {record.synthetic && <Badge tone="ochre"><FlaskConical size={11} /> Synthetic demo record</Badge>}
              <Badge tone={record.identification.status === 'confirmed' ? 'forest' : 'outline'}>{record.identification.status === 'confirmed' ? 'Confirmed by contributor' : 'Provisional'}</Badge>
              <SensitivityBadge level={record.sensitivity} />
            </div>
            <h2 id="detail-h" className="mt-4 font-display text-4xl leading-tight text-forest-900">{record.species.commonName}</h2>
            {record.species.scientificName && <p className="text-ink-soft italic">{record.species.scientificName}</p>}
          </div>

          <dl className="card grid grid-cols-2 gap-x-6 gap-y-4 p-5 text-sm">
            <div><dt className="text-xs text-ink-mute">Generalised region</dt><dd className="font-semibold">{record.region?.label ?? 'Not shared'}</dd>{record.region && <dd className="font-mono text-[11px] text-ink-mute">{record.region.cellSizeDeg}° cell</dd>}</div>
            <div><dt className="text-xs text-ink-mute">Observation period</dt><dd className="font-semibold">{formatPeriod(record.period.value)}</dd></div>
            <div><dt className="text-xs text-ink-mute">Identification</dt><dd className="font-semibold capitalize">{record.identification.origin.replaceAll('_', ' ')}</dd></div>
            <div><dt className="text-xs text-ink-mute">AI confidence · source</dt><dd className="font-semibold capitalize">{record.identification.aiConfidence.replaceAll('_', ' ')} · {record.identification.inferenceSource.replaceAll('_', ' ')}</dd></div>
            <div><dt className="text-xs text-ink-mute">Submission status</dt><dd className="font-semibold">{record.origin === 'firestore' ? 'Stored in Cloud Firestore' : record.origin === 'local' ? 'Local ledger only' : 'Synthetic (never submitted)'}</dd></div>
            <div><dt className="text-xs text-ink-mute">Recorded</dt><dd className="font-semibold">{new Date(record.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-ink-mute">Sanitised notes</dt><dd>{record.notes || <span className="text-ink-mute">None</span>}</dd></div>
          </dl>

          <Notice tone="forest" icon={<Lock size={17} className="text-forest-600" />}>
            The original photograph, exact coordinates, exact time and device metadata were never transmitted or stored, so they cannot be shown here.
          </Notice>

          <section aria-labelledby="audit-h">
            <h3 id="audit-h" className="mb-3 text-[17px] font-semibold">Data-sharing audit</h3>
            {record.origin === 'demo' ? (
              <p className="card p-4 text-sm text-ink-soft">Synthetic records were generated directly in sanitised form, so they have no submission audit.</p>
            ) : auditState === 'loading' ? (
              <p className="flex items-center gap-2 text-sm"><Spinner /> Loading audit record…</p>
            ) : !audit ? (
              <p className="card p-4 text-sm text-ink-soft">No audit record is readable for this observation with your current access.</p>
            ) : (
              <div className="card divide-y divide-ink/8 text-sm">
                <div className="p-4">
                  <p className="text-xs text-ink-mute">Integrity</p>
                  <p className="mt-1 flex items-center gap-2 font-semibold">
                    {hashMatches === null ? <><Spinner /> Verifying…</> : hashMatches ? <><span className="flex h-5 w-5 items-center justify-center rounded-full bg-forest-700 text-ivory-50"><Check size={12} /></span> Stored record matches the hash approved at submission</> : <><span className="flex h-5 w-5 items-center justify-center rounded-full bg-clay-600 text-ivory-50"><X size={12} /></span> Stored record does not match the approved hash</>}
                  </p>
                  <p className="mt-1 font-mono text-[10.5px] break-all text-ink-mute">{audit.payloadSha256}</p>
                </div>
                <div className="grid gap-4 p-4 sm:grid-cols-2">
                  <div><p className="text-xs text-ink-mute">Shared fields</p><ul className="mt-1 space-y-0.5">{audit.sharedFields.map((f) => <li key={f}>{f}</li>)}</ul></div>
                  <div><p className="text-xs text-ink-mute">Withheld</p><ul className="mt-1 space-y-0.5 text-clay-700">{audit.withheldFields.map((f) => <li key={f}>{f}</li>)}</ul></div>
                </div>
                {audit.transformations.length > 0 && (
                  <div className="p-4"><p className="text-xs text-ink-mute">Transformations applied</p><ul className="mt-1 space-y-1.5">{audit.transformations.map((t) => <li key={t.field}><span className="font-semibold">{t.field}:</span> <span className="text-ink-soft">{t.rule}</span></li>)}</ul></div>
                )}
                <div className="p-4"><p className="text-xs text-ink-mute">Outbound checks at submission</p><ul className="mt-1 space-y-0.5">{audit.leakChecks.map((c) => <li key={c.name} className="flex items-center gap-2">{c.passed ? <Check size={13} className="text-forest-600" /> : <X size={13} className="text-clay-600" />}{c.name}</li>)}</ul></div>
                <div className="p-4"><p className="text-xs text-ink-mute">Consent · version {audit.consentVersion} · {new Date(audit.createdAt).toLocaleString()}</p><p className="mt-1 text-ink-soft">“{audit.consentStatement}”</p></div>
              </div>
            )}
          </section>

          <PayloadBlock payload={shared} hash={hash} />
          <HybridDigest observation={shared} />
        </div>
      </div>
    </div>
  );
}

export default function Evidence() {
  const [params, setParams] = useSearchParams();
  const [source, setSource] = useState<DataSource>('demo');
  const { records, loading, error, ownCount } = useRecords(source);
  const [q, setQ] = useState('');
  const [sens, setSens] = useState('');
  const [status, setStatus] = useState('');
  const [region, setRegion] = useState('');
  const [page, setPage] = useState(0);

  const regions = useMemo(() => [...new Set(records.map((r) => r.region?.label).filter((v): v is string => !!v))].sort(), [records]);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return records.filter(
      (r) =>
        (!needle || r.species.commonName.toLowerCase().includes(needle) || (r.species.scientificName ?? '').toLowerCase().includes(needle)) &&
        (!sens || r.sensitivity === sens) &&
        (!status || r.identification.status === status) &&
        (!region || r.region?.label === region),
    );
  }, [records, q, sens, status, region]);
  useEffect(() => setPage(0), [q, sens, status, region, source]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const selectedId = params.get('record');
  const selected = selectedId ? records.find((r) => r.id === selectedId) ?? null : null;
  const open = (id: string | null) => setParams(id ? { record: id } : {}, { replace: true });

  return (
    <div className="pb-24">
      <PageHeader
        eyebrow="Evidence Explorer"
        title="Inspect what was actually shared"
        lede="Every row is a sanitised record. Open one to see its exact stored payload, its audit trail and a hash check. Original evidence cannot appear here because it was never sent."
      />
      <div className="mx-auto max-w-7xl space-y-6 px-5 sm:px-8">
        <DataSourceBar source={source} onChange={setSource} ownCount={ownCount} />

        <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-mute" aria-hidden="true" />
            <input aria-label="Search species" className="field-input pl-9" placeholder="Search species" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select aria-label="Filter by region" className="field-input" value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">All regions</option>
            {regions.map((r) => <option key={r}>{r}</option>)}
          </select>
          <select aria-label="Filter by sensitivity" className="field-input" value={sens} onChange={(e) => setSens(e.target.value)}>
            <option value="">All sensitivity classes</option>
            {SENSITIVITY_LEVELS.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)} sensitivity</option>)}
          </select>
          <select aria-label="Filter by confirmation status" className="field-input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Confirmed and provisional</option>
            <option value="confirmed">Confirmed</option>
            <option value="provisional">Provisional</option>
          </select>
        </div>

        {loading && <p className="flex items-center gap-2 text-sm text-ink-soft" role="status"><Spinner /> Loading records…</p>}
        {error && <Notice tone="clay">{error}</Notice>}

        {!loading && filtered.length === 0 ? (
          <div className="card p-12 text-center">
            <FileSearch size={28} className="mx-auto text-ink-mute" aria-hidden="true" />
            <p className="mt-3 font-display text-3xl text-forest-900">{records.length === 0 ? 'No records to show' : 'No records match these filters'}</p>
            <p className="mt-1 text-sm text-ink-soft">{records.length === 0 ? 'Submit an observation, or switch to the demonstration data.' : 'Try clearing a filter.'}</p>
          </div>
        ) : (
          <>
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[46rem] text-left text-sm">
                  <thead className="border-b border-ink/10 text-xs text-ink-mute">
                    <tr>
                      {['Species', 'Region', 'Period', 'Identification', 'Sensitivity', 'Status'].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/8">
                    {rows.map((r) => (
                      <tr key={r.id} className={cx('cursor-pointer transition-colors hover:bg-forest-700/5', r.origin !== 'demo' && 'bg-sage-100/50')} onClick={() => open(r.id)}>
                        <td className="px-4 py-3">
                          <button type="button" className="text-left font-semibold underline-offset-4 hover:underline" onClick={(e) => { e.stopPropagation(); open(r.id); }}>{r.species.commonName}</button>
                          {r.species.scientificName && <span className="block text-xs text-ink-mute italic">{r.species.scientificName}</span>}
                        </td>
                        <td className="px-4 py-3">{r.region?.label ?? <span className="text-ink-mute">Not shared</span>}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{formatPeriod(r.period.value)}</td>
                        <td className="px-4 py-3"><span className="capitalize">{r.identification.status}</span><span className="block text-xs text-ink-mute">AI confidence: {r.identification.aiConfidence.replaceAll('_', ' ')}</span></td>
                        <td className="px-4 py-3"><SensitivityBadge level={r.sensitivity} /></td>
                        <td className="px-4 py-3"><Badge tone={r.origin === 'demo' ? 'ochre' : r.origin === 'firestore' ? 'forest' : 'outline'}>{ORIGIN_LABEL[r.origin]}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="flex items-center justify-between text-sm text-ink-soft">
              <p>{filtered.length.toLocaleString()} record{filtered.length === 1 ? '' : 's'}</p>
              <div className="flex items-center gap-2">
                <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-ink/15 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft size={18} /></button>
                <span className="font-mono text-xs">{page + 1} / {pages}</span>
                <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-ink/15 disabled:opacity-40" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight size={18} /></button>
              </div>
            </div>
          </>
        )}
      </div>
      {selected && <Detail record={selected} onClose={() => open(null)} />}
    </div>
  );
}
