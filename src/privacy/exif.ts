import exifr from 'exifr';
import type { ExifSummary } from '../types';

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

function toLocalIso(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}T${pad(v.getHours())}:${pad(v.getMinutes())}`;
  }
  return null;
}

/** Read EXIF locally. Nothing in here touches the network. */
export async function readExif(input: Blob | ArrayBuffer | Uint8Array): Promise<ExifSummary | null> {
  let tags: Record<string, unknown> | undefined;
  try {
    tags = await exifr.parse(input as never, { tiff: true, exif: true, gps: true, xmp: false, icc: false });
  } catch {
    return null;
  }
  if (!tags || Object.keys(tags).length === 0) return null;

  const lat = typeof tags.latitude === 'number' ? tags.latitude : null;
  const lon = typeof tags.longitude === 'number' ? tags.longitude : null;
  const gps =
    lat !== null && lon !== null && Number.isFinite(lat) && Number.isFinite(lon)
      ? { lat, lon, altitudeM: typeof tags.GPSAltitude === 'number' ? tags.GPSAltitude : null }
      : null;

  return {
    gps,
    capturedAt: toLocalIso(tags.DateTimeOriginal) ?? toLocalIso(tags.CreateDate) ?? toLocalIso(tags.ModifyDate),
    make: str(tags.Make),
    model: str(tags.Model),
    lens: str(tags.LensModel),
    software: str(tags.Software),
    serialNumber: str(tags.BodySerialNumber) ?? str(tags.SerialNumber),
    ownerName: str(tags.OwnerName) ?? str(tags.Artist),
    tagCount: Object.keys(tags).length,
  };
}
