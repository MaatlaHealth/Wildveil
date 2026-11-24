import { describe, expect, it } from 'vitest';
import { buildDemoDataset } from '../data/demoDataset';
import { CELL_ID_PATTERN, sharedObservationSchema, type PrivateEvidence, type StoredObservation } from '../types';
import { aggregate, cloudDigest } from './aggregate';
import { readExif } from './exif';
import { injectExif } from './exifWriter';
import { canonicalJson, runFirewall, runLeakChecks, sha256Hex, type FirewallInput } from './firewall';
import { cellFor, generaliseLocation, parentCell } from './location';
import { stripMetadata } from './metadata';
import { sanitiseNotes } from './notes';
import { generalisePeriod, periodToMonth } from './period';
import { classifySensitivity } from './sensitivity';

const MINIMAL_JPEG = new Uint8Array([
  0xff, 0xd8,
  0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
  0xff, 0xfe, 0x00, 0x09, 0x73, 0x65, 0x63, 0x72, 0x65, 0x74, 0x21, // COM "secret!"
  0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x12, 0x34, 0x56,
  0xff, 0xd9,
]);

const SECRET = { lat: -24.98765, lon: 31.59214 };
const META = { ...SECRET, dateTime: '2026:11:20 06:42:10', make: 'TestCam', model: 'TC-9000X', serialNumber: 'SN123456789' };

const fileLike = (name: string, bytes: Uint8Array) =>
  ({ name, size: bytes.length, type: 'image/jpeg' }) as unknown as File;

describe('metadata stripping', () => {
  const withExif = injectExif(MINIMAL_JPEG, META);

  it('reads GPS from a JPEG that genuinely contains EXIF', async () => {
    const exif = await readExif(withExif);
    expect(exif?.gps?.lat).toBeCloseTo(SECRET.lat, 4);
    expect(exif?.gps?.lon).toBeCloseTo(SECRET.lon, 4);
    expect(exif?.model).toBe('TC-9000X');
    expect(exif?.serialNumber).toBe('SN123456789');
    expect(exif?.capturedAt).toBe('2026-11-20T06:42');
  });

  it('removes EXIF and comments but keeps image data byte-for-byte', async () => {
    const result = stripMetadata(withExif);
    expect(result.segments.filter((s) => s.stripped).map((s) => s.kind)).toEqual(['APP1', 'COM']);
    expect(result.removedBytes).toBeGreaterThan(100);
    expect(await readExif(result.bytes)).toBeNull();
    const text = new TextDecoder('latin1').decode(result.bytes);
    expect(text).not.toContain('TC-9000X');
    expect(text).not.toContain('SN123456789');
    expect(text).not.toContain('secret!');
    // SOI + JFIF + SOS..EOI preserved
    expect(result.bytes.length).toBe(MINIMAL_JPEG.length - 11);
    expect([...result.bytes.slice(-5)]).toEqual([0x34, 0x56, 0xff, 0xd9].length ? [...MINIMAL_JPEG.slice(-5)] : []);
  });

  it('strips PNG text and eXIf chunks', () => {
    const chunk = (type: string, data: number[]) => [
      (data.length >>> 24) & 255, (data.length >>> 16) & 255, (data.length >>> 8) & 255, data.length & 255,
      ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0,
    ];
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ...chunk('IHDR', new Array(13).fill(0)),
      ...chunk('tEXt', [...'Location\0-24.98765,31.59214'].map((c) => c.charCodeAt(0))),
      ...chunk('eXIf', [1, 2, 3, 4]),
      ...chunk('IDAT', [9, 9, 9]),
      ...chunk('IEND', []),
    ]);
    const result = stripMetadata(png);
    expect(result.segments.map((s) => s.kind)).toEqual(['tEXt', 'eXIf']);
    expect(new TextDecoder('latin1').decode(result.bytes)).not.toContain('24.98765');
    expect(new TextDecoder('latin1').decode(result.bytes)).toContain('IDAT');
  });

  it('rejects files that are not JPEG or PNG', () => {
    expect(() => stripMetadata(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0, 0, 0, 0, 0, 0]))).toThrow();
  });
});

describe('location generalisation', () => {
  it('snaps to grid cells and never returns the exact point', () => {
    const g = generaliseLocation(SECRET.lat, SECRET.lon, 'standard');
    expect(g.cellId).toBe('0.25:-25.00:31.50');
    expect(g.label).toBe('Greater Lowveld');
    expect(generaliseLocation(SECRET.lat, SECRET.lon, 'high').cellId).toBe('1:-25.00:31.00');
    expect(generaliseLocation(SECRET.lat, SECRET.lon, 'elevated').cellId).toBe('0.5:-25.00:31.50');
  });

  it('produces ids matching the pattern enforced by Firestore rules', () => {
    for (const [lat, lon] of [[89.99, 179.99], [-90, -180], [0, 0], [-0.1, -0.1], [51.5074, -0.1278]]) {
      for (const size of [0.25, 0.5, 1] as const) {
        expect(cellFor(lat, lon, size).cellId).toMatch(CELL_ID_PATTERN);
      }
    }
    expect(parentCell('0.25:-24.75:31.75').cellId).toBe('1:-25.00:31.00');
  });

  it('labels unnamed areas by 1° grid', () => {
    expect(generaliseLocation(51.5074, -0.1278, 'standard').label).toBe('Grid 51°N 1°W');
  });
});

describe('period generalisation', () => {
  it('reduces dates to ISO week or month', () => {
    expect(generalisePeriod('2026-11-24T06:42', 'standard')).toEqual({ value: '2026-W48', granularity: 'week' });
    expect(generalisePeriod('2026-11-24T06:42', 'high')).toEqual({ value: '2026-11', granularity: 'month' });
    expect(generalisePeriod('2027-01-01', 'standard').value).toBe('2026-W53');
    expect(periodToMonth('2026-W48')).toBe('2026-11');
  });
});

describe('notes redaction', () => {
  it('removes coordinates, landmarks, contact details and times', () => {
    const out = sanitiseNotes(
      'Two adults near the Crocodile Bridge gate at 06:40, about 3 km north of the dam. GPS -24.98765, 31.59214 or 24°59\'15"S. Call +27 82 555 0199 or me@example.org. Calm behaviour.',
    );
    expect(out.text).not.toMatch(/24\.98|31\.59|Crocodile|06:40|555|example\.org|3 km/);
    expect(out.text).toContain('Calm behaviour');
    expect(out.redactions.map((r) => r.kind)).toEqual(
      expect.arrayContaining(['coordinates', 'landmark reference', 'time of day', 'phone number', 'email address', 'distance and direction']),
    );
  });

  it('leaves harmless notes untouched and caps length', () => {
    expect(sanitiseNotes('Adults with two calves, grazing.').text).toBe('Adults with two calves, grazing.');
    const long = sanitiseNotes('calm '.repeat(100));
    expect(long.text.length).toBeLessThanOrEqual(280);
    expect(long.truncated).toBe(true);
  });
});

describe('sensitivity table', () => {
  it('classifies illustrative species groups', () => {
    expect(classifySensitivity('White rhinoceros', 'Ceratotherium simum').level).toBe('high');
    expect(classifySensitivity('Leopard', null).level).toBe('elevated');
    expect(classifySensitivity('Impala', 'Aepyceros melampus').level).toBe('standard');
  });
});

describe('privacy firewall', () => {
  const evidence: PrivateEvidence = {
    file: fileLike('IMG_20261120_rhino_crash.jpg', MINIMAL_JPEG),
    exif: {
      gps: { ...SECRET, altitudeM: 312 },
      capturedAt: '2026-11-20T06:42',
      make: 'TestCam',
      model: 'TC-9000X',
      lens: null,
      software: null,
      serialNumber: 'SN123456789',
      ownerName: null,
      tagCount: 9,
    },
    segments: [{ kind: 'APP1', label: 'EXIF', bytes: 180, stripped: true }],
    location: { ...SECRET, accuracyM: null, source: 'exif' },
    observedAt: '2026-11-20T06:42',
    notes: 'Mother and calf at -24.98765, 31.59214 near the old ranger camp. Seen 06:42.',
  };
  const input: FirewallInput = {
    evidence,
    species: { commonName: 'White rhinoceros', scientificName: 'Ceratotherium simum' },
    category: 'mammal',
    status: 'confirmed',
    origin: 'ai_suggestion_confirmed',
    aiConfidence: 'high',
    inferenceSource: 'on_device',
    aiSensitivity: 'elevated',
    userSensitivity: null,
    includeNotes: true,
  };

  it('produces a payload with no exact coordinates, time, file name or device data', () => {
    const result = runFirewall(input);
    const json = JSON.stringify(result.payload);
    expect(result.sensitivity.level).toBe('high');
    expect(result.payload.region).toEqual({ cellId: '1:-25.00:31.00', label: 'Greater Lowveld', cellSizeDeg: 1 });
    expect(result.payload.period).toEqual({ value: '2026-11', granularity: 'month' });
    for (const secret of ['24.98', '31.59', '06:42', '2026-11-20', 'IMG_', 'TC-9000X', 'SN123', 'TestCam', 'ranger']) {
      expect(json).not.toContain(secret);
    }
    expect(result.allChecksPassed).toBe(true);
    expect(sharedObservationSchema.safeParse(result.payload).success).toBe(true);
    expect(result.decisions.find((d) => d.field === 'Location')?.action).toBe('transformed');
    expect(result.decisions.find((d) => d.field === 'Original photograph')?.action).toBe('excluded');
  });

  it('never lowers sensitivity below the table value', () => {
    expect(runFirewall({ ...input, aiSensitivity: 'standard', userSensitivity: 'standard' }).payload.sensitivity).toBe('high');
  });

  it('leak checks fail closed on a tampered payload', () => {
    const { payload } = runFirewall(input);
    const withCoords = { ...payload, notes: 'at -24.98765 31.59214' };
    expect(runLeakChecks(withCoords, evidence).every((c) => c.passed)).toBe(false);
    const withExtra = { ...payload, lat: -24.98 };
    expect(runLeakChecks(withExtra, evidence).find((c) => c.name.includes('schema'))?.passed).toBe(false);
    const withDate = { ...payload, notes: 'seen 2026-11-20' };
    expect(runLeakChecks(withDate, evidence).find((c) => c.name.includes('date'))?.passed).toBe(false);
    const withImage = { ...payload, notes: 'data:image/jpeg;base64,AAAA' };
    expect(runLeakChecks(withImage, evidence).find((c) => c.name.includes('image'))?.passed).toBe(false);
  });

  it('strict schema rejects unknown fields such as coordinates', () => {
    const { payload } = runFirewall(input);
    expect(sharedObservationSchema.safeParse({ ...payload, latitude: 1 }).success).toBe(false);
    expect(sharedObservationSchema.safeParse({ ...payload, region: { ...payload.region, cellId: '1:-24.98765:31.59214' } }).success).toBe(false);
  });

  it('hashes the canonical payload deterministically', async () => {
    const { payload } = runFirewall(input);
    const a = await sha256Hex(canonicalJson(payload));
    const b = await sha256Hex(canonicalJson(JSON.parse(JSON.stringify(payload))));
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('aggregation and thresholds', () => {
  const demo = buildDemoDataset(new Date(2026, 10, 24));

  it('demo dataset is entirely synthetic, valid and coordinate-free', () => {
    expect(demo.length).toBeGreaterThan(300);
    for (const r of demo) {
      expect(r.synthetic).toBe(true);
      expect(r.origin).toBe('demo');
      const { id: _i, ownerUid: _o, createdAt: _c, origin: _g, audit: _a, ...shared } = r;
      expect(sharedObservationSchema.safeParse(shared).success).toBe(true);
    }
  });

  it('suppresses every bucket below the threshold', () => {
    const k = 5;
    const a = aggregate(demo, k);
    for (const r of a.regions) {
      if (r.suppressed) expect(r.count).toBeNull();
      else expect(r.count!).toBeGreaterThanOrEqual(k);
      for (const s of r.species) expect(s.count).toBeGreaterThanOrEqual(k);
    }
    for (const c of a.cells) if (!c.suppressed) expect(c.count!).toBeGreaterThanOrEqual(k);
    for (const s of a.species) expect(s.count).toBeGreaterThanOrEqual(k);
    for (const t of a.regionTrends) for (const p of t.series) if (p.count !== null && p.count !== 0) expect(p.count).toBeGreaterThanOrEqual(k);
  });

  it('a higher threshold exposes fewer buckets', () => {
    expect(aggregate(demo, 20).suppressedBucketCount).toBeGreaterThan(aggregate(demo, 3).suppressedBucketCount);
  });

  it('a single observation in a region is never exposed', () => {
    const lone: StoredObservation = { ...demo[0], id: 'x', region: { cellId: '1:50.00:10.00', label: 'Grid 50°N 10°E', cellSizeDeg: 1 }, species: { commonName: 'Lone species', scientificName: null } };
    const a = aggregate([...demo, lone], 5);
    expect(a.regions.find((r) => r.label === 'Grid 50°N 10°E')).toMatchObject({ count: null, suppressed: true, species: [] });
    const digest = JSON.stringify(cloudDigest(a, 'test'));
    expect(digest).not.toContain('Lone species');
    expect(digest).not.toContain('Grid 50°N 10°E');
  });

  it('flags the engineered synthetic spike deterministically', () => {
    const a = aggregate(demo, 5);
    expect(a.flags.some((f) => f.regionLabel === 'Okavango Basin' && f.month === '2026-11')).toBe(true);
  });

  it('cloud digest carries no record ids, cell ids, owners or notes', () => {
    const digest = JSON.stringify(cloudDigest(aggregate(demo, 5), 'test'));
    expect(digest).not.toMatch(/demo-\d{4}|demo-contributor|cellId|ownerUid|notes/);
    expect(digest).not.toMatch(/-?\d+\.\d{3,}/);
  });
});
