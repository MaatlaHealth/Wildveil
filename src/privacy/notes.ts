/**
 * Deterministic redaction of free-text notes. Pattern based, no LLM.
 *
 * This is a heuristic: it reliably removes structured location data
 * (coordinates, plus codes, links, contact details, clock times) and common
 * landmark phrasing, but it cannot understand every sentence. The UI therefore
 * always shows the result and lets the contributor exclude notes entirely.
 */

export interface Redaction {
  kind: string;
  count: number;
}

export interface SanitisedNotes {
  text: string;
  redactions: Redaction[];
  truncated: boolean;
}

export const NOTES_MAX = 280;

const LANDMARK =
  'gate|camp|lodge|waterhole|water hole|dam|bridge|road|hide|picnic site|rest camp|pan|koppie|junction|fence|tower|village|farm|river crossing|lookout|viewpoint|trailhead';

const RULES: { kind: string; pattern: RegExp }[] = [
  { kind: 'link', pattern: /\b(?:https?:\/\/|www\.)\S+/gi },
  { kind: 'email address', pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { kind: 'what3words address', pattern: /\/{3}[a-z]+\.[a-z]+\.[a-z]+/gi },
  { kind: 'plus code', pattern: /\b[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}\b/g },
  {
    kind: 'coordinates',
    pattern: /\d{1,3}\s*°\s*\d{1,2}\s*['′’]\s*(?:\d{1,2}(?:\.\d+)?\s*["″”]?)?\s*[NSEW]\b/gi,
  },
  { kind: 'coordinates', pattern: /-?\d{1,3}\.\d{3,}\s*°?(?:\s*[NSEW]\b)?\s*[,;/ ]\s*-?\d{1,3}\.\d{3,}\s*°?(?:\s*[NSEW]\b)?/gi },
  { kind: 'coordinates', pattern: /\b(?:[NSEW]\s?-?\d{1,3}\.\d{2,}|-?\d{1,3}\.\d{3,}\s?°?\s?[NSEW]\b|-?\d{1,3}\.\d{4,})/g },
  { kind: 'phone number', pattern: /(?<![\w.])\+?\d[\d\s().-]{7,}\d(?![\w.])/g },
  {
    kind: 'distance and direction',
    pattern:
      /\b(?:about|approx\.?|approximately|roughly|around|some)?\s*\d+(?:\.\d+)?\s?(?:km|kms|kilomet(?:er|re)s?|m|met(?:er|re)s?|miles?|mi)\s+(?:north|south|east|west|n|s|e|w|ne|nw|se|sw|north-?east|north-?west|south-?east|south-?west|from|of|past|before|after|beyond|along|up|down)\b[^.;,\n]*/gi,
  },
  {
    kind: 'landmark reference',
    pattern: new RegExp(
      `\\b(?:near|at|by|behind|beside|opposite|next to|outside|inside|close to|just past|past|towards|along|on)\\s+(?:the\\s+)?(?:[\\w'’-]+\\s+){0,3}?(?:${LANDMARK})\\b(?:\\s+(?:[A-Z][\\w-]*|\\d+[A-Za-z]?))?`,
      'gi',
    ),
  },
  { kind: 'time of day', pattern: /\b(?:[01]?\d|2[0-3])[:h][0-5]\d(?:\s?[ap]\.?m\.?)?|\b(?:1[0-2]|0?[1-9])\s?[ap]\.?m\b\.?/gi },
];

export function sanitiseNotes(raw: string): SanitisedNotes {
  let text = raw.replace(/[\u0000-\u001f\u007f]+/g, ' ');
  const counts = new Map<string, number>();
  for (const { kind, pattern } of RULES) {
    text = text.replace(pattern, () => {
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
      return `[removed: ${kind}]`;
    });
  }
  text = text.replace(/\s+/g, ' ').trim();
  let truncated = false;
  if (text.length > NOTES_MAX) {
    text = text.slice(0, NOTES_MAX - 1).trimEnd() + '…';
    truncated = true;
  }
  return {
    text,
    redactions: [...counts.entries()].map(([kind, count]) => ({ kind, count })),
    truncated,
  };
}
