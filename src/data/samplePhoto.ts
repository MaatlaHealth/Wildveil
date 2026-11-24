/**
 * Builds a clearly-labelled SYNTHETIC sample file in the browser: a simple
 * drawn scene, encoded as a real JPEG, with real EXIF tags (GPS, timestamp,
 * camera, serial) written into it. It exists so the Privacy Firewall can be
 * demonstrated on a file that genuinely contains sensitive metadata, even when
 * the judge has no geotagged wildlife photo to hand. The coordinates are invented.
 */
import { injectExif } from '../privacy/exifWriter';

export const SAMPLE_EXIF = {
  lat: -24.98765,
  lon: 31.59214,
  dateTime: '2026:11:20 06:42:10',
  make: 'SampleCam',
  model: 'Synthetic SC-1',
  serialNumber: 'SYNTH-0048213',
};

function drawScene(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#e9c98f');
  sky.addColorStop(1, '#f3e3c2');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f7edd6';
  ctx.beginPath();
  ctx.arc(w * 0.76, h * 0.3, h * 0.085, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#9aa784';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.58);
  ctx.bezierCurveTo(w * 0.25, h * 0.5, w * 0.5, h * 0.6, w, h * 0.52);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();
  ctx.fillStyle = '#5d7355';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.68);
  ctx.bezierCurveTo(w * 0.3, h * 0.62, w * 0.6, h * 0.72, w, h * 0.66);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();

  // Flat-topped tree
  ctx.fillStyle = '#23372b';
  ctx.fillRect(w * 0.16, h * 0.42, w * 0.012, h * 0.26);
  ctx.beginPath();
  ctx.ellipse(w * 0.166, h * 0.41, w * 0.11, h * 0.04, 0, 0, Math.PI * 2);
  ctx.fill();

  // Simple antelope-like silhouette
  ctx.save();
  ctx.translate(w * 0.5, h * 0.6);
  const u = h * 0.012;
  ctx.fillStyle = '#1c2a22';
  ctx.beginPath();
  ctx.ellipse(0, 0, u * 9, u * 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  [-6.5, -4.5, 4.5, 6.5].forEach((x) => ctx.fillRect(x * u, u * 2, u * 1.1, u * 10));
  ctx.beginPath();
  ctx.moveTo(u * 6, -u * 2);
  ctx.lineTo(u * 10, -u * 10);
  ctx.lineTo(u * 12.5, -u * 9.2);
  ctx.lineTo(u * 9.5, u * 0.5);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(u * 12.4, -u * 10.4, u * 2.6, u * 1.5, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = u * 0.55;
  ctx.strokeStyle = '#1c2a22';
  ctx.beginPath();
  ctx.moveTo(u * 11.2, -u * 11.5);
  ctx.quadraticCurveTo(u * 9.5, -u * 17, u * 11.5, -u * 20);
  ctx.moveTo(u * 12.4, -u * 11.6);
  ctx.quadraticCurveTo(u * 12, -u * 17, u * 14.5, -u * 19.5);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#3b4f3d';
  ctx.fillRect(0, h * 0.86, w, h * 0.14);
  ctx.fillStyle = 'rgba(244,239,228,0.92)';
  ctx.font = `600 ${Math.round(h * 0.034)}px sans-serif`;
  ctx.fillText('SYNTHETIC SAMPLE · NOT A REAL SIGHTING', w * 0.04, h * 0.945);
}

export async function buildSamplePhoto(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 853;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  drawScene(ctx, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encoding failed'))), 'image/jpeg', 0.9),
  );
  const withExif = injectExif(new Uint8Array(await blob.arrayBuffer()), SAMPLE_EXIF);
  return new File([withExif as BlobPart], 'SYNTHETIC-sample-IMG_4821.jpg', { type: 'image/jpeg' });
}
