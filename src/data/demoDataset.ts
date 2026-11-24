/**
 * SYNTHETIC DEMONSTRATION DATASET
 *
 * Every record produced here is machine-generated, carries `synthetic: true`
 * and `origin: 'demo'`, and is labelled as synthetic everywhere it is shown.
 * None of it describes real wildlife sightings or real conservation findings.
 */
import type { Category, Sensitivity, StoredObservation } from '../types';
import { BROAD_REGIONS, CELL_SIZE_BY_SENSITIVITY, cellFor, regionLabelFor } from '../privacy/location';
import { GRANULARITY_BY_SENSITIVITY, isoWeek } from '../privacy/period';

interface DemoSpecies {
  commonName: string;
  scientificName: string;
  category: Category;
  sensitivity: Sensitivity;
  weight: number;
  regions: string[];
}

const SPECIES: DemoSpecies[] = [
  { commonName: 'Impala', scientificName: 'Aepyceros melampus', category: 'mammal', sensitivity: 'standard', weight: 14, regions: ['Greater Lowveld', 'Zambezi Valley', 'Okavango Basin', 'Maputaland Coast'] },
  { commonName: 'Plains zebra', scientificName: 'Equus quagga', category: 'mammal', sensitivity: 'standard', weight: 11, regions: ['Greater Lowveld', 'Etosha Plains', 'Okavango Basin', 'Highveld Grasslands'] },
  { commonName: 'Blue wildebeest', scientificName: 'Connochaetes taurinus', category: 'mammal', sensitivity: 'standard', weight: 9, regions: ['Greater Lowveld', 'Etosha Plains', 'Central Kalahari', 'Highveld Grasslands'] },
  { commonName: 'Giraffe', scientificName: 'Giraffa camelopardalis', category: 'mammal', sensitivity: 'standard', weight: 7, regions: ['Greater Lowveld', 'Etosha Plains', 'Okavango Basin'] },
  { commonName: 'Springbok', scientificName: 'Antidorcas marsupialis', category: 'mammal', sensitivity: 'standard', weight: 9, regions: ['Central Kalahari', 'Etosha Plains', 'Highveld Grasslands'] },
  { commonName: 'Lilac-breasted roller', scientificName: 'Coracias caudatus', category: 'bird', sensitivity: 'standard', weight: 8, regions: ['Greater Lowveld', 'Okavango Basin', 'Zambezi Valley', 'Maputaland Coast'] },
  { commonName: 'African fish eagle', scientificName: 'Icthyophaga vocifer', category: 'bird', sensitivity: 'standard', weight: 6, regions: ['Okavango Basin', 'Zambezi Valley', 'Maputaland Coast'] },
  { commonName: 'Nile crocodile', scientificName: 'Crocodylus niloticus', category: 'reptile', sensitivity: 'standard', weight: 4, regions: ['Okavango Basin', 'Zambezi Valley', 'Maputaland Coast', 'Greater Lowveld'] },
  { commonName: 'Cape bushbuck', scientificName: 'Tragelaphus sylvaticus', category: 'mammal', sensitivity: 'standard', weight: 5, regions: ['Eastern Cape Thicket', 'Maputaland Coast'] },
  { commonName: 'Blue crane', scientificName: 'Grus paradisea', category: 'bird', sensitivity: 'elevated', weight: 5, regions: ['Highveld Grasslands', 'Eastern Cape Thicket'] },
  { commonName: 'Leopard', scientificName: 'Panthera pardus', category: 'mammal', sensitivity: 'elevated', weight: 4, regions: ['Greater Lowveld', 'Okavango Basin', 'Eastern Cape Thicket'] },
  { commonName: 'Cheetah', scientificName: 'Acinonyx jubatus', category: 'mammal', sensitivity: 'elevated', weight: 3, regions: ['Central Kalahari', 'Etosha Plains'] },
  { commonName: 'White-backed vulture', scientificName: 'Gyps africanus', category: 'bird', sensitivity: 'high', weight: 4, regions: ['Greater Lowveld', 'Okavango Basin', 'Central Kalahari'] },
  { commonName: 'African wild dog', scientificName: 'Lycaon pictus', category: 'mammal', sensitivity: 'high', weight: 2, regions: ['Okavango Basin', 'Greater Lowveld'] },
  { commonName: 'African savanna elephant', scientificName: 'Loxodonta africana', category: 'mammal', sensitivity: 'high', weight: 6, regions: ['Okavango Basin', 'Zambezi Valley', 'Greater Lowveld', 'Etosha Plains'] },
  { commonName: "Temminck's pangolin", scientificName: 'Smutsia temminckii', category: 'mammal', sensitivity: 'high', weight: 1, regions: ['Central Kalahari', 'Greater Lowveld'] },
];

const NOTES = [
  '',
  '',
  '',
  'Small group, grazing.',
  'Single adult seen briefly.',
  'Adults with young.',
  'Observed at a distance, resting.',
  'Moving through open woodland.',
  'Heard first, then seen.',
  'Feeding; undisturbed by observer.',
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

export const DEMO_DATASET_LABEL = 'WILDVEIL synthetic demonstration dataset';

/** Deterministically generate the synthetic dataset for the 12 months ending at `now`. */
export function buildDemoDataset(now = new Date()): StoredObservation[] {
  const rand = mulberry32(20261124);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const records: StoredObservation[] = [];
  const totalWeight = SPECIES.reduce((n, s) => n + s.weight, 0);

  const months: { y: number; m: number }[] = [];
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ y: d.getFullYear(), m: d.getMonth() + 1 });
  }

  const add = (sp: DemoSpecies, regionLabel: string, y: number, m: number) => {
    const region = BROAD_REGIONS.find((r) => r.label === regionLabel)!;
    // A synthetic point is drawn only to choose a grid cell; the point itself is discarded here.
    const lat = region.south + rand() * (region.north - region.south - 0.01);
    const lon = region.west + rand() * (region.east - region.west - 0.01);
    const size = CELL_SIZE_BY_SENSITIVITY[sp.sensitivity];
    const cell = cellFor(lat, lon, size);
    const day = 1 + Math.floor(rand() * 28);
    const gran = GRANULARITY_BY_SENSITIVITY[sp.sensitivity];
    const wk = isoWeek(y, m, day);
    const period = gran === 'month' ? `${y}-${pad(m)}` : `${wk.year}-W${pad(wk.week)}`;
    const roll = rand();
    const confirmed = roll > 0.22;
    const manual = roll > 0.86;
    const n = records.length + 1;
    records.push({
      id: `demo-${String(n).padStart(4, '0')}`,
      ownerUid: `demo-contributor-${1 + Math.floor(rand() * 24)}`,
      createdAt: new Date(Date.UTC(y, m - 1, Math.min(28, day + 1), 12)).toISOString(),
      origin: 'demo',
      schemaVersion: 1,
      species: { commonName: sp.commonName, scientificName: sp.scientificName },
      category: sp.category,
      identification: {
        status: confirmed ? 'confirmed' : 'provisional',
        origin: manual ? 'manual' : rand() > 0.85 ? 'ai_suggestion_corrected' : 'ai_suggestion_confirmed',
        aiConfidence: manual ? 'not_applicable' : confirmed ? pick(['high', 'high', 'medium'] as const) : pick(['medium', 'low'] as const),
        inferenceSource: manual ? 'none' : 'on_device',
      },
      region: { cellId: cell.cellId, label: regionLabelFor(cell), cellSizeDeg: size },
      period: { value: period, granularity: gran },
      sensitivity: sp.sensitivity,
      notes: pick(NOTES),
      synthetic: true,
    });
  };

  months.forEach(({ y, m }, idx) => {
    // Gentle seasonal shape plus slow growth in participation.
    const seasonal = 1 + 0.35 * Math.sin(((m - 2) / 12) * Math.PI * 2);
    const volume = Math.round((40 + idx * 2) * seasonal);
    for (let i = 0; i < volume; i += 1) {
      let roll = rand() * totalWeight;
      let sp = SPECIES[0];
      for (const s of SPECIES) {
        roll -= s.weight;
        if (roll <= 0) {
          sp = s;
          break;
        }
      }
      add(sp, pick(sp.regions), y, m);
    }
  });

  // An engineered synthetic spike so the "unusual cluster" workflow can be demonstrated.
  const last = months[months.length - 1];
  const vulture = SPECIES.find((s) => s.commonName === 'White-backed vulture')!;
  const elephant = SPECIES.find((s) => s.commonName === 'African savanna elephant')!;
  for (let i = 0; i < 16; i += 1) add(vulture, 'Okavango Basin', last.y, last.m);
  for (let i = 0; i < 7; i += 1) add(elephant, 'Okavango Basin', last.y, last.m);

  return records;
}
