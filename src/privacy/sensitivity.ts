/**
 * Deterministic sensitivity classification.
 *
 * An illustrative rule table, NOT an authoritative conservation-status list.
 * A deployment would replace it with a list maintained by conservation experts.
 * The classification can only ever be raised by the AI suggestion or the user,
 * never lowered below what this table says.
 */
import type { Sensitivity } from '../types';

interface Rule {
  level: Sensitivity;
  terms: string[];
  reason: string;
}

const RULES: Rule[] = [
  {
    level: 'high',
    terms: ['rhino', 'diceros', 'ceratotherium', 'pangolin', 'smutsia', 'manis', 'elephant', 'loxodonta', 'cycad', 'encephalartos'],
    reason: 'Species group widely targeted by poaching or illegal trade.',
  },
  {
    level: 'high',
    terms: ['vulture', 'gyps', 'torgos', 'necrosyrtes', 'wild dog', 'painted wolf', 'lycaon', 'geometric tortoise', 'sungazer'],
    reason: 'Species group highly vulnerable to poisoning, persecution or collection.',
  },
  {
    level: 'elevated',
    terms: ['lion', 'panthera', 'leopard', 'cheetah', 'acinonyx', 'ground hornbill', 'bucorvus', 'crane', 'parrot', 'martial eagle', 'tortoise', 'chameleon', 'succulent'],
    reason: 'Species group subject to disturbance, persecution or collection pressure.',
  },
];

const RANK: Record<Sensitivity, number> = { standard: 0, elevated: 1, high: 2 };

export function maxSensitivity(...levels: Sensitivity[]): Sensitivity {
  return levels.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'standard' as Sensitivity);
}

export function classifySensitivity(commonName: string, scientificName: string | null): { level: Sensitivity; reason: string } {
  const haystack = `${commonName} ${scientificName ?? ''}`.toLowerCase();
  let best: { level: Sensitivity; reason: string } = {
    level: 'standard',
    reason: 'No rule in the sensitivity table matched this species.',
  };
  for (const rule of RULES) {
    if (rule.terms.some((t) => new RegExp(`(^|[^a-z])${t}`, 'i').test(haystack)) && RANK[rule.level] > RANK[best.level]) {
      best = { level: rule.level, reason: rule.reason };
    }
  }
  return best;
}

export const SENSITIVITY_LABEL: Record<Sensitivity, string> = {
  standard: 'Standard',
  elevated: 'Elevated',
  high: 'High',
};
