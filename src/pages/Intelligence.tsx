import { Cloud, FlaskConical, Info, Microscope, ShieldCheck, Sparkles, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cloudAvailable, generateBriefing, type CloudBriefing } from '../ai/cloudIntelligence';
import { DataSourceBar } from '../components/DataSourceBar';
import { RegionMap } from '../components/RegionMap';
import { Badge, cx, Notice, PageHeader, SourceBadge, Spinner } from '../components/ui';
import { DEMO_DATASET_LABEL } from '../data/demoDataset';
import { aggregate } from '../privacy/aggregate';
import { formatMonthShort, formatPeriod } from '../privacy/period';
import { SENSITIVITY_LABEL } from '../privacy/sensitivity';
import { useRecords, type DataSource } from '../state/records';
import { useSession } from '../state/session';
import { SENSITIVITY_LEVELS, type Sensitivity } from '../types';

const SENS_COLOUR: Record<Sensitivity, string> = { standard: '#46785e', elevated: '#b8862f', high: '#9c4a32' };
const axis = { fontSize: 11, fill: '#7a7c73', fontFamily: 'JetBrains Mono, monospace' };
const tooltipStyle = { background: '#12261e', border: 'none', borderRadius: 10, color: '#f4efe4', fontSize: 12, padding: '8px 12px' };

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="bg-ivory-50 p-5 sm:p-6">
      <p className="text-xs font-medium text-ink-mute">{label}</p>
      <p className="mt-2 font-display text-5xl leading-none text-forest-900">{value}</p>
      <p className="mt-2 text-xs text-ink-soft">{note}</p>
    </div>
  );
}

export default function Intelligence() {
  const session = useSession();
  const [source, setSource] = useState<DataSource>('demo');
  const { records, loading, error, ownCount } = useRecords(source);
  const { floor, defaultThreshold, source: thresholdSource } = session.thresholds;
  const [threshold, setThreshold] = useState(defaultThreshold);
  useEffect(() => setThreshold(defaultThreshold), [defaultThreshold]);

  const a = useMemo(() => aggregate(records, threshold), [records, threshold]);
  const [briefing, setBriefing] = useState<{ busy: boolean; data: CloudBriefing | null; error: string | null }>({ busy: false, data: null, error: null });
  const briefingStale = briefing.data !== null && briefing.data.threshold !== threshold;

  const runBriefing = async () => {
    setBriefing({ busy: true, data: null, error: null });
    const label = source === 'demo' ? `${DEMO_DATASET_LABEL} (SYNTHETIC, not real sightings)` : 'Approved sanitised observations';
    const r = await generateBriefing(a, label);
    setBriefing(r.ok ? { busy: false, data: r.briefing, error: null } : { busy: false, data: null, error: r.message });
  };

  const sensData = SENSITIVITY_LEVELS.map((level) => {
    const b = a.sensitivity.find((s) => s.key === level);
    return { level, label: SENSITIVITY_LABEL[level], count: b?.count ?? null, suppressed: b?.suppressed ?? false };
  });
  const sensMax = Math.max(1, ...sensData.map((s) => s.count ?? 0));
  const trendMaxRegion = Math.max(1, ...a.regionTrends.flatMap((r) => r.series.map((p) => p.count ?? 0)));
  const speciesTop = a.species.slice(0, 10);
  const empty = !loading && records.length === 0;

  return (
    <div className="pb-24">
      <PageHeader
        eyebrow="Conservation Intelligence"
        title="Regional patterns, without individual sightings"
        lede="Counts are computed in code from approved, sanitised observations. Buckets smaller than the privacy threshold are withheld. Nothing here shows a point location, because the data does not contain one."
      />

      <div className="mx-auto max-w-7xl space-y-10 px-5 sm:px-8">
        <DataSourceBar source={source} onChange={(s) => { setSource(s); setBriefing({ busy: false, data: null, error: null }); }} ownCount={ownCount} />

        {loading && <p className="flex items-center gap-2 text-sm text-ink-soft" role="status"><Spinner /> Loading sanitised observations…</p>}
        {error && <Notice tone="clay" icon={<TriangleAlert size={18} className="text-clay-600" />}>{error}</Notice>}
        {empty && !error && (source === 'demo' || session.user) && (
          <div className="card p-10 text-center">
            <p className="font-display text-3xl text-forest-900">No approved observations yet</p>
            <p className="mt-2 text-sm text-ink-soft">Once sanitised observations are shared, regional summaries appear here.</p>
          </div>
        )}

        {records.length > 0 && (
          <>
            {/* KPIs */}
            <section aria-label="Totals" className="grid gap-px overflow-hidden rounded-2xl border border-ink/10 bg-ink/10 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi label="Approved observations" value={a.totalRecords.toLocaleString()} note={`${Math.round(a.confirmedShare * 100)}% confirmed, the rest provisional`} />
              <Kpi label="Species at or above threshold" value={String(a.speciesCount)} note={a.suppressedSpeciesCount ? `${a.suppressedSpeciesCount} more withheld as too few` : 'None withheld'} />
              <Kpi label="Broad regions reported" value={String(a.regionCount)} note={`${a.regions.length - a.regionCount} region${a.regions.length - a.regionCount === 1 ? '' : 's'} below threshold`} />
              <Kpi label="Species diversity (Shannon H′)" value={a.shannonIndex.toFixed(2)} note="Over species that clear the threshold" />
            </section>

            {/* Threshold */}
            <section className="card grid gap-6 p-6 sm:p-7 lg:grid-cols-[1fr_1.3fr]" aria-labelledby="thr-h">
              <div>
                <p className="eyebrow flex items-center gap-2 text-forest-600"><ShieldCheck size={13} aria-hidden="true" /> Privacy threshold</p>
                <h2 id="thr-h" className="mt-2 font-display text-3xl text-forest-900">Show a bucket only if it holds at least <span className="text-forest-600">{threshold}</span> observations</h2>
                <label htmlFor="thr" className="sr-only">Privacy threshold</label>
                <input id="thr" type="range" min={floor} max={25} step={1} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="mt-5 h-11 w-full cursor-pointer accent-forest-700" />
                <div className="flex justify-between font-mono text-[11px] text-ink-mute"><span>{floor} (floor)</span><span>25</span></div>
                <p className="mt-3 text-xs text-ink-mute">
                  Default {defaultThreshold} and floor {floor} come from {thresholdSource === 'remote_config' ? 'Firebase Remote Config' : 'built-in defaults (Remote Config not active)'}. The interface cannot go below the floor.
                </p>
              </div>
              <div className="text-sm leading-relaxed text-ink-soft">
                <p>
                  A bucket is any cell of a breakdown: a map cell, a region, a species within a region, a region in one month. If a bucket holds fewer than {threshold} observations, its count is withheld, so a lone sighting of a rare animal cannot be read off a chart or handed to the AI model.
                </p>
                <p className="mt-3"><span className="font-semibold text-ink">{a.suppressedBucketCount} bucket{a.suppressedBucketCount === 1 ? ' is' : 's are'} currently withheld.</span> Raise the threshold and more disappear; that is the trade between detail and protection.</p>
                <p className="mt-3 flex gap-2 text-xs text-ink-mute"><Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" /> This is threshold suppression, not differential privacy. Overall totals are unsuppressed, and someone comparing several views over time could still infer small counts.</p>
              </div>
            </section>

            {/* Map + regions */}
            <section className="grid gap-6 lg:grid-cols-[1.5fr_1fr]" aria-labelledby="map-h">
              <div className="card p-5 sm:p-6">
                <h2 id="map-h" className="font-display text-3xl text-forest-900">Where observations cluster</h2>
                <p className="mt-1 mb-4 text-sm text-ink-soft">{a.mappedRecords.toLocaleString()} observations with a region, drawn as 1° grid cells.</p>
                {a.cells.length > 0 ? <RegionMap cells={a.cells} /> : <p className="py-16 text-center text-sm text-ink-mute">No observations carry a region yet.</p>}
              </div>
              <div className="card p-5 sm:p-6">
                <h2 className="font-display text-3xl text-forest-900">By broad region</h2>
                <ul className="mt-4 divide-y divide-ink/8">
                  {a.regions.map((r) => (
                    <li key={r.label} className="py-3.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-[15px] font-semibold">{r.label}</p>
                        <p className="font-mono text-sm">{r.suppressed ? <span className="text-ink-mute">withheld</span> : r.count}</p>
                      </div>
                      {!r.suppressed && (
                        <>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/8"><div className="h-full rounded-full bg-forest-600 transition-[width] duration-500" style={{ width: `${(r.count! / Math.max(1, a.regions[0].count ?? 1)) * 100}%` }} /></div>
                          <p className="mt-1.5 text-xs text-ink-mute">
                            {r.speciesRichness} species reported{r.species[0] ? `, most often ${r.species[0].name}` : ''}{r.suppressedSpeciesBuckets ? ` · ${r.suppressedSpeciesBuckets} withheld` : ''}
                          </p>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Trend + species */}
            <section className="grid gap-6 lg:grid-cols-2">
              <div className="card p-5 sm:p-6">
                <h2 className="font-display text-3xl text-forest-900">Observations over time</h2>
                <p className="mt-1 text-sm text-ink-soft">Approved observations per month, all regions. Reflects participation as much as wildlife.</p>
                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={a.trend.map((t) => ({ ...t, label: formatMonthShort(t.month) }))} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="wv-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2f5d46" stopOpacity={0.35} /><stop offset="100%" stopColor="#2f5d46" stopOpacity={0.02} /></linearGradient>
                      </defs>
                      <CartesianGrid stroke="#1b1c1a14" vertical={false} />
                      <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: '#1b1c1a22' }} interval="preserveStartEnd" />
                      <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: '#b3c2ae' }} itemStyle={{ color: '#f4efe4' }} formatter={(v) => [String(v), 'Observations']} />
                      <Area type="monotone" dataKey="count" stroke="#2f5d46" strokeWidth={2} fill="url(#wv-area)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="card p-5 sm:p-6">
                <h2 className="font-display text-3xl text-forest-900">Species reported most</h2>
                <p className="mt-1 text-sm text-ink-soft">Coloured by sensitivity class. Species below the threshold are not listed.</p>
                {speciesTop.length === 0 ? (
                  <p className="py-16 text-center text-sm text-ink-mute">No species clears the threshold.</p>
                ) : (
                  <div className="mt-4" style={{ height: Math.max(160, speciesTop.length * 30) }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={speciesTop} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap={6}>
                        <XAxis type="number" hide />
                        <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12, fill: '#1b1c1a' }} tickLine={false} axisLine={false} />
                        <Tooltip cursor={{ fill: '#1b1c1a0a' }} contentStyle={tooltipStyle} labelStyle={{ color: '#b3c2ae' }} itemStyle={{ color: '#f4efe4' }} formatter={(v) => [String(v), 'Observations']} />
                        <Bar dataKey="count" radius={[0, 5, 5, 0]} label={{ position: 'right', fontSize: 11, fill: '#4b4e48', fontFamily: 'JetBrains Mono, monospace' }}>
                          {speciesTop.map((s) => <Cell key={s.name} fill={SENS_COLOUR[s.sensitivity]} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-4 text-xs text-ink-soft">
                  {SENSITIVITY_LEVELS.map((l) => <span key={l} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SENS_COLOUR[l] }} />{SENSITIVITY_LABEL[l]}</span>)}
                </div>
              </div>
            </section>

            {/* Sensitivity + activity grid */}
            <section className="grid gap-6 xl:grid-cols-[1fr_1.6fr]">
              <div className="card p-5 sm:p-6">
                <h2 className="font-display text-3xl text-forest-900">Sensitivity classes</h2>
                <p className="mt-1 text-sm text-ink-soft">Higher classes are stored with coarser location and time.</p>
                <ul className="mt-5 space-y-4">
                  {sensData.map((s) => (
                    <li key={s.level}>
                      <div className="flex items-baseline justify-between text-sm"><span className="font-semibold">{s.label}</span><span className="font-mono">{s.suppressed ? <span className="text-ink-mute">withheld</span> : (s.count ?? 0)}</span></div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink/8"><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${((s.count ?? 0) / sensMax) * 100}%`, background: SENS_COLOUR[s.level] }} /></div>
                      <p className="mt-1 text-xs text-ink-mute">{s.level === 'standard' ? '0.25° cell · week' : s.level === 'elevated' ? '0.5° cell · month' : '1° cell · month'}</p>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card overflow-hidden p-5 sm:p-6">
                <h2 className="font-display text-3xl text-forest-900">Regional activity by month</h2>
                <p className="mt-1 text-sm text-ink-soft">Darker means more observations. A dot marks a month withheld for being below the threshold.</p>
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[34rem] border-separate border-spacing-1 text-xs">
                    <thead>
                      <tr>
                        <th scope="col" className="w-40 text-left font-medium text-ink-mute">Region</th>
                        {a.months.map((m) => <th key={m} scope="col" className="font-mono text-[10px] font-normal text-ink-mute">{formatMonthShort(m).slice(0, 3)}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {a.regionTrends.map((r) => (
                        <tr key={r.label}>
                          <th scope="row" className="pr-2 text-left text-[12.5px] font-semibold whitespace-nowrap">{r.label}</th>
                          {r.series.map((p) => (
                            <td
                              key={p.month}
                              title={`${r.label}, ${formatPeriod(p.month)}: ${p.count === null ? 'withheld' : p.count}`}
                              className={cx('h-8 rounded text-center font-mono text-[10px]', p.count === null ? 'bg-ink/5 text-ink-mute' : (p.count ?? 0) / trendMaxRegion > 0.5 ? 'text-ivory-50' : 'text-ink')}
                              style={p.count ? { background: `rgba(47,93,70,${0.12 + 0.88 * (p.count / trendMaxRegion)})` } : undefined}
                            >
                              {p.count === null ? '·' : p.count || ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Statistical flags */}
            <section aria-labelledby="flags-h">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="max-w-2xl">
                  <p className="eyebrow flex items-center gap-2 text-ochre-600"><Microscope size={13} aria-hidden="true" /> Requires human review</p>
                  <h2 id="flags-h" className="mt-2 font-display text-4xl text-forest-900">Unusual clusters</h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                    A simple rule, not AI: a region-month is flagged when its count is at least twice the average of the previous three months and clears the threshold. A flag means “worth a look”, nothing more. More observers produce the same pattern as more animals.
                  </p>
                </div>
              </div>
              {a.flags.length === 0 ? (
                <p className="card mt-5 p-6 text-sm text-ink-soft">No region-month meets the rule at this threshold.</p>
              ) : (
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {a.flags.map((f) => (
                    <article key={f.id} className="card border-ochre-500/30 p-5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="ochre">Statistical flag · unverified</Badge>
                        {source === 'demo' && <Badge tone="outline"><FlaskConical size={11} /> Synthetic</Badge>}
                      </div>
                      <h3 className="mt-3 text-[17px] font-semibold">{f.regionLabel} · {formatPeriod(f.month)}</h3>
                      <p className="mt-1 text-sm text-ink-soft">
                        <span className="font-mono text-ink">{f.count}</span> observations against a three-month average of <span className="font-mono text-ink">{f.baselineMean}</span> (<span className="font-mono text-ink">{f.ratio}×</span>).
                      </p>
                      {f.topSpecies.length > 0 && <p className="mt-2 text-xs text-ink-mute">Most reported: {f.topSpecies.map((s) => `${s.name} (${s.count})`).join(', ')}</p>}
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Cloud briefing */}
            <section className="overflow-hidden rounded-3xl bg-forest-900 text-ivory-50" aria-labelledby="cloud-h">
              <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-[1fr_1.4fr]">
                <div>
                  <p className="eyebrow flex items-center gap-2 text-sage-300"><Cloud size={13} aria-hidden="true" /> Path 3 · InferenceMode.ONLY_IN_CLOUD</p>
                  <h2 id="cloud-h" className="mt-3 font-display text-4xl leading-tight">Preliminary briefing</h2>
                  <p className="mt-3 text-sm leading-relaxed text-ivory-50/70">
                    A cloud model reads the thresholded aggregates on this page and suggests which patterns may merit expert attention. It receives no records, no cell ids and no notes. It is instructed not to compute numbers, and any signal naming a region or species absent from the input is discarded.
                  </p>
                  {cloudAvailable() ? (
                    <button type="button" className="btn btn-light mt-6" onClick={() => void runBriefing()} disabled={briefing.busy}>
                      {briefing.busy ? <Spinner /> : <Sparkles size={16} aria-hidden="true" />} {briefing.data ? 'Regenerate briefing' : 'Generate briefing'}
                    </button>
                  ) : (
                    <p className="mt-6 rounded-xl border border-ivory-50/15 bg-ivory-50/5 p-4 text-sm text-ivory-50/80">
                      Cloud inference is disabled because no Firebase project is configured. Add the environment variables in the README and enable Firebase AI Logic to use this.
                    </p>
                  )}
                </div>

                <div aria-live="polite" className="min-h-40">
                  {!briefing.data && !briefing.error && !briefing.busy && (
                    <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-ivory-50/20 p-8 text-center text-sm text-ivory-50/50">No briefing has been generated in this session.</div>
                  )}
                  {briefing.busy && <p className="flex items-center gap-2 text-sm" role="status"><Spinner /> Sending thresholded aggregates to the cloud model…</p>}
                  {briefing.error && <div className="rounded-2xl bg-clay-700/40 p-5 text-sm">{briefing.error}</div>}
                  {briefing.data && (
                    <div className="rounded-2xl bg-ivory-100 p-6 text-ink">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="ochre">Preliminary signals · AI-generated · not verified</Badge>
                        <SourceBadge source={briefing.data.reportedSource} />
                        {source === 'demo' && <Badge tone="outline"><FlaskConical size={11} /> Based on synthetic data</Badge>}
                      </div>
                      {briefingStale && <p className="mt-3 text-xs text-clay-700">The threshold has changed since this briefing was generated (it used {briefing.data.threshold}). Regenerate to match the page.</p>}
                      <p className="mt-4 text-sm leading-relaxed">{briefing.data.overview}</p>
                      <div className="mt-5 space-y-4">
                        {briefing.data.signals.map((s, i) => (
                          <article key={i} className="rounded-xl border border-ink/10 bg-ivory-50 p-4">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <h3 className="text-[15px] font-semibold">{s.title}</h3>
                              <span className="font-mono text-[11px] text-ink-mute uppercase">{s.reviewPriority} review</span>
                            </div>
                            <p className="mt-1 text-xs text-ink-mute">{s.region}{s.species.length ? ` · ${s.species.join(', ')}` : ''}</p>
                            <dl className="mt-3 space-y-2 text-[13px] leading-relaxed">
                              <div><dt className="font-semibold">What the aggregates show</dt><dd className="text-ink-soft">{s.evidence}</dd></div>
                              <div><dt className="font-semibold">Why an expert might look</dt><dd className="text-ink-soft">{s.whyReview}</dd></div>
                              <div><dt className="font-semibold">Ordinary explanations</dt><dd className="text-ink-soft">{s.alternativeExplanations}</dd></div>
                            </dl>
                          </article>
                        ))}
                        {briefing.data.signals.length === 0 && <p className="text-sm text-ink-soft">The model did not identify any signal it could ground in the supplied aggregates.</p>}
                      </div>
                      <p className="mt-4 text-xs leading-relaxed text-ink-soft"><strong>Stated limitations:</strong> {briefing.data.dataLimitations}</p>
                      <p className="mt-3 font-mono text-[10.5px] text-ink-mute">
                        model {briefing.data.model} · input {briefing.data.inputBytes.toLocaleString()} bytes · threshold {briefing.data.threshold} · {(briefing.data.durationMs / 1000).toFixed(1)} s
                        {briefing.data.discardedUngrounded > 0 && ` · ${briefing.data.discardedUngrounded} ungrounded signal(s) discarded`}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
