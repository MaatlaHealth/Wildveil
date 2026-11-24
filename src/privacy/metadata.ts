/**
 * Deterministic, byte-level metadata inspection and stripping for JPEG and PNG.
 *
 * No LLM is involved. The pixel data is not re-encoded: metadata-bearing
 * segments/chunks are removed from the container and everything else is
 * copied through untouched.
 *
 * Limitation (stated in the UI too): this removes embedded metadata only.
 * It cannot remove what is visible in the pixels (landmarks, signage, terrain).
 */
import type { MetadataSegment } from '../types';

export type ImageKind = 'jpeg' | 'png';

export function detectImageKind(bytes: Uint8Array): ImageKind | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length > 8 && pngSig.every((b, i) => bytes[i] === b)) return 'png';
  return null;
}

export interface StripResult {
  kind: ImageKind;
  bytes: Uint8Array;
  segments: MetadataSegment[];
  removedBytes: number;
}

const ascii = (bytes: Uint8Array, start: number, len: number) =>
  String.fromCharCode(...bytes.subarray(start, Math.min(bytes.length, start + len)));

/* ------------------------------ JPEG ------------------------------ */

function describeJpegSegment(marker: number, bytes: Uint8Array, dataStart: number): { label: string; strip: boolean } {
  if (marker === 0xe1) {
    const head = ascii(bytes, dataStart, 30);
    if (head.startsWith('Exif')) return { label: 'EXIF (camera, time, GPS)', strip: true };
    if (head.startsWith('http://ns.adobe.com/xap') || head.startsWith('http://ns.adobe.com/xmp'))
      return { label: 'XMP (editing and location tags)', strip: true };
    return { label: 'APP1 application data', strip: true };
  }
  if (marker === 0xe0) return { label: 'JFIF header', strip: false };
  if (marker === 0xe2) {
    const head = ascii(bytes, dataStart, 12);
    // The ICC colour profile affects rendering and carries no location data.
    if (head.startsWith('ICC_PROFILE')) return { label: 'ICC colour profile', strip: false };
    return { label: 'APP2 application data (MPF / FlashPix)', strip: true };
  }
  if (marker === 0xed) return { label: 'IPTC / Photoshop (captions, bylines, places)', strip: true };
  if (marker === 0xee) return { label: 'Adobe colour transform', strip: false };
  if (marker >= 0xe3 && marker <= 0xef) return { label: `APP${marker - 0xe0} application data`, strip: true };
  if (marker === 0xfe) return { label: 'Embedded comment', strip: true };
  return { label: 'Image data', strip: false };
}

function stripJpeg(bytes: Uint8Array): StripResult {
  const out: Uint8Array[] = [bytes.subarray(0, 2)];
  const segments: MetadataSegment[] = [];
  let removed = 0;
  let pos = 2;

  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) throw new Error('Malformed JPEG: expected a segment marker.');
    const marker = bytes[pos + 1];
    // Start of scan: the remainder is entropy-coded image data. Copy it verbatim.
    if (marker === 0xda) {
      out.push(bytes.subarray(pos));
      pos = bytes.length;
      break;
    }
    if (marker === 0xff) {
      pos += 1; // fill byte
      continue;
    }
    // Standalone markers without a length.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(bytes.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }
    const length = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (length < 2 || pos + 2 + length > bytes.length) throw new Error('Malformed JPEG: bad segment length.');
    const total = 2 + length;
    const isMeta = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    if (isMeta) {
      const { label, strip } = describeJpegSegment(marker, bytes, pos + 4);
      segments.push({ kind: marker === 0xfe ? 'COM' : `APP${marker - 0xe0}`, label, bytes: total, stripped: strip });
      if (strip) removed += total;
      else out.push(bytes.subarray(pos, pos + total));
    } else {
      out.push(bytes.subarray(pos, pos + total));
    }
    pos += total;
  }

  return { kind: 'jpeg', bytes: concat(out), segments, removedBytes: removed };
}

/* ------------------------------- PNG ------------------------------ */

const PNG_STRIP: Record<string, string> = {
  eXIf: 'EXIF (camera, time, GPS)',
  tEXt: 'Text metadata',
  zTXt: 'Compressed text metadata',
  iTXt: 'International text / XMP metadata',
  tIME: 'Last-modified timestamp',
};

function stripPng(bytes: Uint8Array): StripResult {
  const out: Uint8Array[] = [bytes.subarray(0, 8)];
  const segments: MetadataSegment[] = [];
  let removed = 0;
  let pos = 8;
  while (pos + 12 <= bytes.length) {
    const length =
      ((bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]) >>> 0;
    const type = ascii(bytes, pos + 4, 4);
    const total = 12 + length;
    if (pos + total > bytes.length) throw new Error('Malformed PNG: bad chunk length.');
    if (type in PNG_STRIP) {
      segments.push({ kind: type, label: PNG_STRIP[type], bytes: total, stripped: true });
      removed += total;
    } else {
      out.push(bytes.subarray(pos, pos + total));
    }
    pos += total;
    if (type === 'IEND') break;
  }
  return { kind: 'png', bytes: concat(out), segments, removedBytes: removed };
}

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((n, p) => n + p.length, 0);
  const result = new Uint8Array(size);
  let offset = 0;
  for (const p of parts) {
    result.set(p, offset);
    offset += p.length;
  }
  return result;
}

/** Inspect and strip metadata. Throws for anything that is not a well-formed JPEG or PNG. */
export function stripMetadata(bytes: Uint8Array): StripResult {
  const kind = detectImageKind(bytes);
  if (kind === 'jpeg') return stripJpeg(bytes);
  if (kind === 'png') return stripPng(bytes);
  throw new Error('Unsupported file: only JPEG and PNG photographs are accepted.');
}
