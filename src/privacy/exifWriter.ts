/**
 * Minimal EXIF (APP1) writer. Used ONLY to build the clearly-labelled synthetic
 * sample photograph and test fixtures, so the Privacy Firewall can be
 * demonstrated with a file that genuinely contains GPS metadata.
 */

export interface SampleExif {
  lat: number;
  lon: number;
  dateTime: string; // "YYYY:MM:DD HH:MM:SS"
  make: string;
  model: string;
  serialNumber?: string;
}

type Entry = { tag: number; type: number; count: number; value: Uint8Array };

const enc = new TextEncoder();
const asciiZ = (s: string) => enc.encode(s + '\0');

function u16(n: number) {
  return new Uint8Array([(n >> 8) & 0xff, n & 0xff]);
}
function u32(n: number) {
  return new Uint8Array([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}
function rationals(pairs: [number, number][]) {
  const out = new Uint8Array(pairs.length * 8);
  pairs.forEach(([n, d], i) => {
    out.set(u32(n), i * 8);
    out.set(u32(d), i * 8 + 4);
  });
  return out;
}
function dms(value: number): [number, number][] {
  const abs = Math.abs(value);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = Math.round((mFloat - m) * 60 * 10000);
  return [
    [d, 1],
    [m, 1],
    [s, 10000],
  ];
}

/** Serialise one IFD (big-endian). `base` is this IFD's offset from the TIFF header. */
function buildIfd(entries: Entry[], base: number): Uint8Array {
  const sorted = [...entries].sort((a, b) => a.tag - b.tag);
  const dirSize = 2 + sorted.length * 12 + 4;
  let dataOffset = base + dirSize;
  const dir: number[] = [...u16(sorted.length)];
  const extra: number[] = [];
  for (const e of sorted) {
    dir.push(...u16(e.tag), ...u16(e.type), ...u32(e.count));
    if (e.value.length <= 4) {
      const padded = new Uint8Array(4);
      padded.set(e.value);
      dir.push(...padded);
    } else {
      dir.push(...u32(dataOffset));
      extra.push(...e.value);
      if (e.value.length % 2) extra.push(0);
      dataOffset += e.value.length + (e.value.length % 2);
    }
  }
  dir.push(0, 0, 0, 0);
  return new Uint8Array([...dir, ...extra]);
}

function ifdSize(entries: Entry[]) {
  return (
    2 + entries.length * 12 + 4 +
    entries.reduce((n, e) => n + (e.value.length > 4 ? e.value.length + (e.value.length % 2) : 0), 0)
  );
}

export function buildExifSegment(meta: SampleExif): Uint8Array {
  const exifEntries: Entry[] = [
    { tag: 0x9003, type: 2, count: 20, value: asciiZ(meta.dateTime) }, // DateTimeOriginal
  ];
  if (meta.serialNumber) {
    const v = asciiZ(meta.serialNumber);
    exifEntries.push({ tag: 0xa431, type: 2, count: v.length, value: v }); // BodySerialNumber
  }
  const gpsEntries: Entry[] = [
    { tag: 0x0001, type: 2, count: 2, value: asciiZ(meta.lat < 0 ? 'S' : 'N') },
    { tag: 0x0002, type: 5, count: 3, value: rationals(dms(meta.lat)) },
    { tag: 0x0003, type: 2, count: 2, value: asciiZ(meta.lon < 0 ? 'W' : 'E') },
    { tag: 0x0004, type: 5, count: 3, value: rationals(dms(meta.lon)) },
  ];
  const make = asciiZ(meta.make);
  const model = asciiZ(meta.model);
  const ifd0Template: Entry[] = [
    { tag: 0x010f, type: 2, count: make.length, value: make },
    { tag: 0x0110, type: 2, count: model.length, value: model },
    { tag: 0x0132, type: 2, count: 20, value: asciiZ(meta.dateTime) },
    { tag: 0x8769, type: 4, count: 1, value: u32(0) },
    { tag: 0x8825, type: 4, count: 1, value: u32(0) },
  ];
  const ifd0Offset = 8;
  const exifOffset = ifd0Offset + ifdSize(ifd0Template);
  const gpsOffset = exifOffset + ifdSize(exifEntries);
  ifd0Template[3].value = u32(exifOffset);
  ifd0Template[4].value = u32(gpsOffset);

  const tiff = new Uint8Array([
    0x4d, 0x4d, 0x00, 0x2a, ...u32(ifd0Offset), // "MM", 42, offset to IFD0
    ...buildIfd(ifd0Template, ifd0Offset),
    ...buildIfd(exifEntries, exifOffset),
    ...buildIfd(gpsEntries, gpsOffset),
  ]);
  const payload = new Uint8Array([...enc.encode('Exif\0\0'), ...tiff]);
  return new Uint8Array([0xff, 0xe1, ...u16(payload.length + 2), ...payload]);
}

/** Insert an EXIF APP1 segment directly after the JPEG SOI marker. */
export function injectExif(jpeg: Uint8Array, meta: SampleExif): Uint8Array {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('Not a JPEG');
  const segment = buildExifSegment(meta);
  const out = new Uint8Array(jpeg.length + segment.length);
  out.set(jpeg.subarray(0, 2), 0);
  out.set(segment, 2);
  out.set(jpeg.subarray(2), 2 + segment.length);
  return out;
}
