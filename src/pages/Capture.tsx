import { Camera, Check, Cpu, FlaskConical, ImagePlus, LocateFixed, MapPinOff, RotateCcw, ShieldCheck, Sparkles, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analysePhotograph, localAnalysisPrecheck, prepareDeviceModel } from '../ai/protectedImage';
import { ApprovalView, ReceiptView } from '../components/ApprovalView';
import { FirewallView } from '../components/FirewallView';
import { Badge, cx, Notice, PageHeader, SourceBadge, Spinner } from '../components/ui';
import { addToLocalLedger, rememberSubmission } from '../data/localLedger';
import { buildSamplePhoto } from '../data/samplePhoto';
import { firebaseProjectId } from '../firebase/env';
import { submitToFirestore } from '../firebase/services';
import { readExif } from '../privacy/exif';
import { canonicalJson, CONSENT_STATEMENT, CONSENT_VERSION, runFirewall, sha256Hex } from '../privacy/firewall';
import { isValidCoordinate } from '../privacy/location';
import { stripMetadata, type StripResult } from '../privacy/metadata';
import { useSession } from '../state/session';
import { CATEGORIES, type AiSuggestion, type Category, type ExactLocation, type ExifSummary, type PrivateEvidence, type Sensitivity, type StoredObservation } from '../types';

type Step = 'capture' | 'identify' | 'firewall' | 'approve' | 'receipt';
const STEPS: { id: Step; label: string }[] = [
  { id: 'capture', label: 'Capture' },
  { id: 'identify', label: 'Identify' },
  { id: 'firewall', label: 'Privacy Firewall' },
  { id: 'approve', label: 'Approve' },
  { id: 'receipt', label: 'Shared' },
];

type DeviceState =
  | { phase: 'idle' }
  | { phase: 'preparing'; progress: number }
  | { phase: 'analysing' }
  | { phase: 'done'; durationMs: number }
  | { phase: 'failed'; message: string };

const nowLocal = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const MAX_BYTES = 25 * 1024 * 1024;

export default function Capture() {
  const session = useSession();
  const [step, setStep] = useState<Step>('capture');
  const [cancelled, setCancelled] = useState(false);

  // Private evidence (held in memory only)
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [exif, setExif] = useState<ExifSummary | null>(null);
  const [strip, setStrip] = useState<StripResult | null>(null);
  const [stripVerified, setStripVerified] = useState<boolean | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [observedAt, setObservedAt] = useState(nowLocal);
  const [location, setLocation] = useState<ExactLocation | null>(null);
  const [manualLat, setManualLat] = useState('');
  const [manualLon, setManualLon] = useState('');
  const [geoState, setGeoState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const [notes, setNotes] = useState('');

  // Identification
  const [device, setDevice] = useState<DeviceState>({ phase: 'idle' });
  const [suggestion, setSuggestion] = useState<AiSuggestion | null>(null);
  const [commonName, setCommonName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [category, setCategory] = useState<Category>('mammal');
  const [uncertain, setUncertain] = useState(false);

  // Firewall controls
  const [includeNotes, setIncludeNotes] = useState(true);
  const [userSensitivity, setUserSensitivity] = useState<Sensitivity | null>(null);

  // Submission
  const [payloadHash, setPayloadHash] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<StoredObservation | null>(null);

  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const go = (next: Step) => {
    setStep(next);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const reset = useCallback((wasCancelled = false) => {
    setFile(null);
    setPreviewUrl(null);
    setExif(null);
    setStrip(null);
    setStripVerified(null);
    setFileError(null);
    setObservedAt(nowLocal());
    setLocation(null);
    setManualLat('');
    setManualLon('');
    setGeoState({ busy: false, error: null });
    setNotes('');
    setDevice({ phase: 'idle' });
    setSuggestion(null);
    setCommonName('');
    setScientificName('');
    setCategory('mammal');
    setUncertain(false);
    setIncludeNotes(true);
    setUserSensitivity(null);
    setPayloadHash(null);
    setSubmitError(null);
    setReceipt(null);
    setCancelled(wasCancelled);
    setStep('capture');
  }, []);

  /* ----------------------------- file ----------------------------- */
  const acceptFile = async (f: File) => {
    setFileError(null);
    setCancelled(false);
    if (f.type !== 'image/jpeg' && f.type !== 'image/png') {
      setFileError('Please choose a JPEG or PNG photograph. Other formats cannot be analysed on-device.');
      return;
    }
    if (f.size > MAX_BYTES) {
      setFileError('That file is larger than 25 MB. Please choose a smaller photograph.');
      return;
    }
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const stripped = stripMetadata(bytes);
      const meta = await readExif(bytes);
      const after = await readExif(stripped.bytes);
      setFile(f);
      setPreviewUrl(URL.createObjectURL(f));
      setStrip(stripped);
      setStripVerified(after === null);
      setExif(meta);
      setSuggestion(null);
      setDevice({ phase: 'idle' });
      if (meta?.gps) setLocation({ lat: meta.gps.lat, lon: meta.gps.lon, accuracyM: null, source: 'exif' });
      else setLocation(null);
      if (meta?.capturedAt) setObservedAt(meta.capturedAt);
    } catch {
      setFileError('That file could not be read as a JPEG or PNG image.');
    }
  };

  const useSample = async () => {
    try {
      await acceptFile(await buildSamplePhoto());
      setNotes('Single adult grazing about 200 m past the north gate at 06:40. Calm, not disturbed.');
    } catch {
      setFileError('The sample could not be generated in this browser.');
    }
  };

  /* --------------------------- location --------------------------- */
  const useDeviceLocation = () => {
    if (!('geolocation' in navigator)) {
      setGeoState({ busy: false, error: 'This browser does not provide device location.' });
      return;
    }
    setGeoState({ busy: true, error: null });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracyM: pos.coords.accuracy ?? null, source: 'device' });
        setGeoState({ busy: false, error: null });
      },
      (err) => setGeoState({ busy: false, error: err.code === err.PERMISSION_DENIED ? 'Location permission was declined. You can enter coordinates manually or continue without a location.' : 'Your location could not be determined.' }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  const applyManual = () => {
    const lat = Number(manualLat);
    const lon = Number(manualLon);
    if (manualLat.trim() === '' || manualLon.trim() === '' || !isValidCoordinate(lat, lon)) {
      setGeoState({ busy: false, error: 'Enter a latitude between −90 and 90 and a longitude between −180 and 180.' });
      return;
    }
    setLocation({ lat, lon, accuracyM: null, source: 'manual' });
    setGeoState({ busy: false, error: null });
  };

  /* ---------------------------- analysis -------------------------- */
  const runAnalysis = async () => {
    if (!file) return;
    setSuggestion(null);
    setDevice({ phase: 'preparing', progress: 0 });
    const prep = await prepareDeviceModel((fraction) => setDevice({ phase: 'preparing', progress: fraction }));
    if (!prep.ok) {
      setDevice({ phase: 'failed', message: prep.message });
      return;
    }
    setDevice({ phase: 'analysing' });
    const result = await analysePhotograph(file);
    if (!result.ok) {
      setDevice({ phase: 'failed', message: result.message });
      return;
    }
    setSuggestion(result.suggestion);
    setCommonName(result.suggestion.animalVisible && result.suggestion.commonName.toLowerCase() !== 'unknown' ? result.suggestion.commonName : '');
    setScientificName(result.suggestion.scientificName ?? '');
    setCategory(result.suggestion.category);
    setUncertain(result.suggestion.confidence !== 'high');
    setDevice({ phase: 'done', durationMs: result.durationMs });
  };

  /* ---------------------------- firewall -------------------------- */
  const evidence: PrivateEvidence | null = useMemo(
    () => (file ? { file, exif, segments: strip?.segments ?? [], location, observedAt, notes } : null),
    [file, exif, strip, location, observedAt, notes],
  );

  const firewall = useMemo(() => {
    if (!evidence || !commonName.trim() || step === 'capture' || step === 'identify') return null;
    const sameAsAi = suggestion && suggestion.commonName.trim().toLowerCase() === commonName.trim().toLowerCase();
    try {
      return runFirewall({
        evidence,
        species: { commonName, scientificName: scientificName.trim() || null },
        category,
        status: uncertain ? 'provisional' : 'confirmed',
        origin: suggestion ? (sameAsAi ? 'ai_suggestion_confirmed' : 'ai_suggestion_corrected') : 'manual',
        aiConfidence: suggestion ? suggestion.confidence : 'not_applicable',
        inferenceSource: suggestion ? 'on_device' : 'none',
        aiSensitivity: suggestion?.possibleSensitivity ?? null,
        userSensitivity,
        includeNotes,
      });
    } catch {
      return null;
    }
  }, [evidence, commonName, scientificName, category, uncertain, suggestion, userSensitivity, includeNotes, step]);

  useEffect(() => {
    let live = true;
    setPayloadHash(null);
    if (firewall) void sha256Hex(canonicalJson(firewall.payload)).then((h) => live && setPayloadHash(h));
    return () => {
      live = false;
    };
  }, [firewall]);

  const submit = async () => {
    if (!firewall || !firewall.allChecksPassed || !payloadHash) return;
    setSubmitting(true);
    setSubmitError(null);
    const audit = {
      payloadSha256: payloadHash,
      sharedFields: firewall.decisions.filter((d) => d.sharedValue !== null).map((d) => d.field),
      withheldFields: firewall.decisions.filter((d) => d.action === 'excluded').map((d) => d.field),
      transformations: firewall.decisions.filter((d) => d.action === 'transformed').map((d) => ({ field: d.field, rule: d.rule })),
      leakChecks: firewall.leakChecks.map((c) => ({ name: c.name, passed: c.passed })),
      consentVersion: CONSENT_VERSION,
      consentStatement: CONSENT_STATEMENT,
    };
    try {
      if (session.configured) {
        const user = session.user ?? (await session.signInAnonymous());
        if (!user) throw new Error('auth');
        const { id } = await submitToFirestore(user.uid, firewall.payload, audit);
        const createdAt = new Date().toISOString();
        const record: StoredObservation = {
          ...firewall.payload,
          id,
          ownerUid: user.uid,
          createdAt,
          origin: 'firestore',
          audit: { ...audit, observationId: id, createdAt, destination: 'firestore' },
        };
        rememberSubmission(record);
        setReceipt(record);
      } else {
        setReceipt(addToLocalLedger(firewall.payload, audit));
      }
      // The private evidence is no longer needed: drop it from memory.
      setFile(null);
      setPreviewUrl(null);
      setExif(null);
      setStrip(null);
      setLocation(null);
      setNotes('');
      setSuggestion(null);
      go('receipt');
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setSubmitError(
        `The sanitised observation could not be saved${code ? ` (${code})` : ''}. Nothing else was sent. Check sign-in and Firestore rules, then try again.`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const stepIndex = STEPS.findIndex((s) => s.id === step);
  const precheck = useMemo(localAnalysisPrecheck, []);
  const canIdentify = !!file && /^\d{4}-\d{2}-\d{2}/.test(observedAt);

  return (
    <div className="pb-24">
      <PageHeader
        eyebrow="Field Capture"
        title="Submit an observation"
        lede="Your photograph is read and analysed in this browser. You will see and approve the exact data before anything is shared."
      />

      <div ref={topRef} className="mx-auto max-w-7xl scroll-mt-20 px-5 sm:px-8">
        <ol className="flex items-center gap-1 overflow-x-auto border-b border-ink/10 pb-4" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s.id} className="flex shrink-0 items-center gap-1" aria-current={i === stepIndex ? 'step' : undefined}>
              <span
                className={cx(
                  'flex items-center gap-2 rounded-full py-1.5 pr-3.5 pl-1.5 text-[13px] font-semibold transition-colors',
                  i === stepIndex ? 'bg-forest-900 text-ivory-50' : i < stepIndex ? 'text-forest-700' : 'text-ink-mute',
                )}
              >
                <span className={cx('flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px]', i === stepIndex ? 'bg-ivory-50 text-forest-900' : i < stepIndex ? 'bg-forest-700 text-ivory-50' : 'border border-ink/20')}>
                  {i < stepIndex ? <Check size={13} /> : i + 1}
                </span>
                {s.label}
              </span>
              {i < STEPS.length - 1 && <span className="mx-1 h-px w-5 bg-ink/15" aria-hidden="true" />}
            </li>
          ))}
        </ol>

        {cancelled && step === 'capture' && (
          <Notice tone="forest" icon={<ShieldCheck size={18} className="text-forest-600" />} title="Submission cancelled. Nothing was shared." className="mt-6">
            The photograph and all details were discarded from this page's memory.
          </Notice>
        )}

        {/* ------------------------- STEP 1 ------------------------- */}
        {step === 'capture' && (
          <div className="rise mt-8 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
            <section aria-labelledby="photo-h">
              <h2 id="photo-h" className="font-display text-3xl text-forest-900">Photograph</h2>
              <p className="mt-1 text-sm text-ink-soft">JPEG or PNG. It stays on this device.</p>

              <input ref={fileInput} type="file" accept="image/jpeg,image/png" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; if (f) void acceptFile(f); e.target.value = ''; }} />
              <input ref={cameraInput} type="file" accept="image/jpeg,image/png" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; if (f) void acceptFile(f); e.target.value = ''; }} />

              {!file ? (
                <div
                  className="mt-5 flex min-h-80 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ink/20 bg-ivory-50 p-8 text-center transition-colors hover:border-forest-600/60"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) void acceptFile(f);
                  }}
                >
                  <ImagePlus size={30} className="text-forest-600" aria-hidden="true" />
                  <p className="mt-4 text-[17px] font-semibold">Drop a wildlife photograph here</p>
                  <p className="mt-1 text-sm text-ink-mute">or choose how to add one</p>
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <button type="button" className="btn btn-primary" onClick={() => fileInput.current?.click()}>
                      <ImagePlus size={16} aria-hidden="true" /> Choose a file
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => cameraInput.current?.click()}>
                      <Camera size={16} aria-hidden="true" /> Take a photo
                    </button>
                  </div>
                  <button type="button" className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-forest-700 underline-offset-4 hover:underline" onClick={() => void useSample()}>
                    <FlaskConical size={15} aria-hidden="true" /> No photo to hand? Use the synthetic sample with embedded GPS
                  </button>
                </div>
              ) : (
                <div className="mt-5">
                  <div className="relative overflow-hidden rounded-2xl border border-ink/10 bg-forest-950">
                    <img src={previewUrl ?? ''} alt="Preview of your original photograph" className="max-h-[28rem] w-full object-contain" />
                    <Badge tone="dark" className="absolute top-3 left-3">Original · on this device only</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="min-w-0 truncate font-mono text-xs text-ink-mute">{file.name} · {(file.size / 1024).toFixed(0)} KB</p>
                    <button type="button" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink" onClick={() => reset()}>
                      <RotateCcw size={14} aria-hidden="true" /> Remove
                    </button>
                  </div>
                  <Notice tone={exif?.gps ? 'clay' : 'neutral'} icon={exif?.gps ? <TriangleAlert size={18} className="text-clay-600" /> : <MapPinOff size={18} />} title={exif?.gps ? 'This file contains embedded GPS coordinates' : exif ? 'Embedded metadata found, without GPS' : 'No EXIF metadata found in this file'} className="mt-3">
                    {exif?.gps
                      ? 'They were read locally and will be withheld. The Privacy Firewall will show exactly how.'
                      : exif
                        ? `${exif.tagCount} metadata tags were read locally. None will be shared.`
                        : 'Many apps strip metadata when photos are shared. You can still add a location yourself.'}
                  </Notice>
                </div>
              )}
              {fileError && (
                <Notice tone="clay" icon={<TriangleAlert size={18} className="text-clay-600" />} className="mt-4">
                  {fileError}
                </Notice>
              )}
            </section>

            <section aria-labelledby="details-h" className="card self-start p-6 sm:p-7">
              <h2 id="details-h" className="font-display text-3xl text-forest-900">Observation details</h2>
              <p className="mt-1 text-sm text-ink-soft">Enter them precisely. They are generalised before sharing.</p>

              <div className="mt-6">
                <label htmlFor="observedAt" className="field-label">When did you see it?</label>
                <input id="observedAt" type="datetime-local" className="field-input" value={observedAt} max={nowLocal()} onChange={(e) => setObservedAt(e.target.value)} />
                {exif?.capturedAt && observedAt === exif.capturedAt && <p className="mt-1.5 text-xs text-ink-mute">Taken from the photo's EXIF timestamp.</p>}
              </div>

              <fieldset className="mt-6">
                <legend className="field-label">Where? <span className="font-normal text-ink-mute">(optional)</span></legend>
                {location ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-clay-600/25 bg-clay-50 px-3.5 py-3">
                    <div>
                      <p className="font-mono text-sm">{location.lat.toFixed(5)}, {location.lon.toFixed(5)}</p>
                      <p className="mt-0.5 text-xs text-ink-mute">
                        Exact · private · from {location.source === 'exif' ? 'photo GPS' : location.source === 'device' ? `this device${location.accuracyM ? ` (±${Math.round(location.accuracyM)} m)` : ''}` : 'manual entry'}
                      </p>
                    </div>
                    <button type="button" className="min-h-11 px-2 text-sm font-semibold text-ink-soft hover:text-ink" onClick={() => setLocation(null)}>Clear</button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {exif?.gps && (
                        <button type="button" className="btn btn-ghost" onClick={() => setLocation({ lat: exif.gps!.lat, lon: exif.gps!.lon, accuracyM: null, source: 'exif' })}>Use photo GPS</button>
                      )}
                      <button type="button" className="btn btn-ghost" onClick={useDeviceLocation} disabled={geoState.busy}>
                        {geoState.busy ? <Spinner /> : <LocateFixed size={16} aria-hidden="true" />} Use this device's location
                      </button>
                    </div>
                    <p className="text-xs text-ink-mute">Your browser will ask permission first. Or enter decimal coordinates:</p>
                    <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                      <input aria-label="Latitude" inputMode="decimal" placeholder="Latitude" className="field-input font-mono" value={manualLat} onChange={(e) => setManualLat(e.target.value)} />
                      <input aria-label="Longitude" inputMode="decimal" placeholder="Longitude" className="field-input font-mono" value={manualLon} onChange={(e) => setManualLon(e.target.value)} />
                      <button type="button" className="btn btn-ghost" onClick={applyManual}>Set</button>
                    </div>
                  </div>
                )}
                {geoState.error && <p className="mt-2 text-sm text-clay-700" role="alert">{geoState.error}</p>}
              </fieldset>

              <div className="mt-6">
                <label htmlFor="notes" className="field-label">Notes <span className="font-normal text-ink-mute">(optional)</span></label>
                <textarea id="notes" rows={3} maxLength={1000} className="field-input py-2.5" placeholder="Behaviour, group size, anything useful." value={notes} onChange={(e) => setNotes(e.target.value)} />
                <p className="mt-1.5 text-xs text-ink-mute">Coordinates, landmarks, times and contact details are redacted automatically before sharing.</p>
              </div>

              <button type="button" className="btn btn-primary mt-7 w-full" disabled={!canIdentify} onClick={() => go('identify')}>
                Continue to identification
              </button>
              {!file && <p className="mt-2 text-center text-xs text-ink-mute">Add a photograph to continue.</p>}
            </section>
          </div>
        )}

        {/* ------------------------- STEP 2 ------------------------- */}
        {step === 'identify' && file && (
          <div className="rise mt-8 grid gap-8 lg:grid-cols-[1fr_1.15fr]">
            <div>
              <div className="overflow-hidden rounded-2xl border border-ink/10 bg-forest-950">
                <img src={previewUrl ?? ''} alt="Your original photograph" className="max-h-[30rem] w-full object-contain" />
              </div>
              <p className="mt-3 flex items-center gap-2 text-xs text-ink-mute"><ShieldCheck size={14} aria-hidden="true" /> Held in this tab's memory only. Not uploaded.</p>
            </div>

            <div className="space-y-6">
              <section className="card p-6 sm:p-7" aria-labelledby="ai-h">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="eyebrow text-forest-600">Path 1 · InferenceMode.ONLY_ON_DEVICE</p>
                    <h2 id="ai-h" className="mt-2 font-display text-3xl text-forest-900">On-device analysis</h2>
                  </div>
                  <Cpu size={22} className="text-forest-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  The browser's built-in model looks at the photograph on this device. If it is unavailable, analysis stops here. There is no cloud fallback for photographs.
                </p>

                {device.phase === 'idle' && (
                  <>
                    <button type="button" className="btn btn-primary mt-5" onClick={() => void runAnalysis()}>
                      <Sparkles size={16} aria-hidden="true" /> Analyse on this device
                    </button>
                    {!precheck.supported && <p className="mt-3 text-xs leading-relaxed text-ink-mute">{precheck.message} You can still try, or enter the species yourself below.</p>}
                  </>
                )}

                {device.phase === 'preparing' && (
                  <div className="mt-5" role="status" aria-live="polite">
                    <div className="flex items-center justify-between text-sm font-medium">
                      <span className="flex items-center gap-2"><Spinner /> Preparing the on-device model</span>
                      <span className="font-mono text-xs">{Math.round(device.progress * 100)}%</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10">
                      <div className="h-full rounded-full bg-forest-600 transition-[width] duration-300" style={{ width: `${Math.max(4, device.progress * 100)}%` }} />
                    </div>
                    <p className="mt-2 text-xs text-ink-mute">The first run may download the model. Later runs start immediately.</p>
                  </div>
                )}

                {device.phase === 'analysing' && (
                  <p className="mt-5 flex items-center gap-2 text-sm font-medium" role="status" aria-live="polite"><Spinner /> Analysing the photograph locally…</p>
                )}

                {device.phase === 'failed' && (
                  <div className="mt-5 space-y-3">
                    <Notice tone="clay" icon={<TriangleAlert size={18} className="text-clay-600" />} title="Local analysis is unavailable">
                      {device.message} Your photograph has not left this device and no cloud model was contacted. You can enter the species yourself below.
                    </Notice>
                    <button type="button" className="btn btn-ghost" onClick={() => void runAnalysis()}>Try again</button>
                  </div>
                )}

                {device.phase === 'done' && suggestion && (
                  <div className="mt-5 rounded-xl border border-forest-600/25 bg-sage-100 p-5" aria-live="polite">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="ochre">AI suggestion · needs your confirmation</Badge>
                      <SourceBadge source="on_device" />
                      <span className="font-mono text-[11px] text-ink-mute">{(device.durationMs / 1000).toFixed(1)} s</span>
                    </div>
                    {suggestion.animalVisible ? (
                      <>
                        <p className="mt-4 font-display text-3xl leading-tight text-forest-900">{suggestion.commonName}</p>
                        {suggestion.scientificName && <p className="text-sm text-ink-soft italic">{suggestion.scientificName}</p>}
                      </>
                    ) : (
                      <p className="mt-4 font-semibold">The model could not see a clear wildlife subject.</p>
                    )}
                    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                      <div><dt className="text-xs text-ink-mute">Model confidence</dt><dd className="font-semibold capitalize">{suggestion.confidence}</dd></div>
                      <div><dt className="text-xs text-ink-mute">Suggested category</dt><dd className="font-semibold capitalize">{suggestion.category}</dd></div>
                    </dl>
                    <p className="mt-3 text-sm leading-relaxed">{suggestion.explanation}</p>
                    {suggestion.visibleCharacteristics.length > 0 && (
                      <ul className="mt-3 flex flex-wrap gap-1.5">
                        {suggestion.visibleCharacteristics.map((c) => (
                          <li key={c} className="rounded-full bg-ivory-50 px-2.5 py-1 text-xs">{c}</li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-3 text-xs leading-relaxed text-ink-soft"><strong>Uncertainty:</strong> {suggestion.uncertaintyNote}</p>
                  </div>
                )}
              </section>

              <section className="card p-6 sm:p-7" aria-labelledby="id-h">
                <h2 id="id-h" className="font-display text-3xl text-forest-900">Your identification</h2>
                <p className="mt-1 text-sm text-ink-soft">{suggestion ? 'Confirm the suggestion or correct it. Your answer is what gets shared.' : 'Enter what you saw. You can run the on-device analysis first if you like.'}</p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cn" className="field-label">Species (common name)</label>
                    <input id="cn" className="field-input" maxLength={80} value={commonName} onChange={(e) => setCommonName(e.target.value)} placeholder="e.g. Impala" autoComplete="off" />
                  </div>
                  <div>
                    <label htmlFor="sn" className="field-label">Scientific name <span className="font-normal text-ink-mute">(optional)</span></label>
                    <input id="sn" className="field-input italic" maxLength={100} value={scientificName} onChange={(e) => setScientificName(e.target.value)} placeholder="e.g. Aepyceros melampus" autoComplete="off" />
                  </div>
                  <div>
                    <label htmlFor="cat" className="field-label">Category</label>
                    <select id="cat" className="field-input capitalize" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                      {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 self-end rounded-lg border border-ink/15 bg-white px-3.5 py-2.5">
                    <input type="checkbox" className="h-4.5 w-4.5 accent-forest-700" checked={uncertain} onChange={(e) => setUncertain(e.target.checked)} />
                    <span className="text-sm"><span className="font-semibold">I'm not certain</span><span className="block text-xs text-ink-mute">Share as provisional</span></span>
                  </label>
                </div>
                <div className="mt-7 flex flex-wrap gap-3">
                  <button type="button" className="btn btn-ghost" onClick={() => go('capture')}>Back</button>
                  <button type="button" className="btn btn-primary flex-1" disabled={!commonName.trim()} onClick={() => go('firewall')}>
                    Open the Privacy Firewall
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ------------------------- STEP 3 ------------------------- */}
        {step === 'firewall' && evidence && firewall && (
          <FirewallView
            evidence={evidence}
            previewUrl={previewUrl}
            result={firewall}
            suggestion={suggestion}
            strip={strip}
            stripVerified={stripVerified}
            includeNotes={includeNotes}
            onIncludeNotes={setIncludeNotes}
            userSensitivity={userSensitivity}
            onUserSensitivity={setUserSensitivity}
            onBack={() => go('identify')}
            onContinue={() => go('approve')}
          />
        )}

        {/* ------------------------- STEP 4 ------------------------- */}
        {step === 'approve' && evidence && firewall && (
          <ApprovalView
            result={firewall}
            payloadHash={payloadHash}
            destination={session.configured ? { kind: 'firestore', projectId: firebaseProjectId ?? '' } : { kind: 'local' }}
            submitting={submitting}
            error={submitError}
            onBack={() => go('firewall')}
            onCancel={() => reset(true)}
            onApprove={() => void submit()}
          />
        )}

        {/* ------------------------- STEP 5 ------------------------- */}
        {step === 'receipt' && receipt && <ReceiptView record={receipt} onAnother={() => reset()} />}
      </div>
    </div>
  );
}
