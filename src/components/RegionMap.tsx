import 'leaflet/dist/leaflet.css';
import type { LatLngBoundsExpression } from 'leaflet';
import { useEffect, useMemo } from 'react';
import { MapContainer, Rectangle, TileLayer, Tooltip, useMap } from 'react-leaflet';
import type { CellSummary } from '../privacy/aggregate';

const SCALE = ['#c9dcc0', '#9cbd97', '#6c9b73', '#3f7554', '#1d4b36'];

export function colourFor(count: number, max: number) {
  const idx = Math.min(SCALE.length - 1, Math.floor((count / Math.max(1, max)) * SCALE.length));
  return SCALE[idx];
}

function FitBounds({ bounds }: { bounds: LatLngBoundsExpression | null }) {
  const map = useMap();
  useEffect(() => {
    if (bounds) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 7 });
  }, [map, bounds]);
  return null;
}

/**
 * Regional map. Draws 1° grid cells only. There are no point markers because
 * the data contains no points: records carry a cell id, never a coordinate.
 */
export function RegionMap({ cells }: { cells: CellSummary[] }) {
  const max = useMemo(() => Math.max(1, ...cells.map((c) => c.count ?? 0)), [cells]);
  const bounds = useMemo<LatLngBoundsExpression | null>(() => {
    if (cells.length === 0) return null;
    const s = Math.min(...cells.map((c) => c.cell.south));
    const n = Math.max(...cells.map((c) => c.cell.north));
    const w = Math.min(...cells.map((c) => c.cell.west));
    const e = Math.max(...cells.map((c) => c.cell.east));
    return [
      [s, w],
      [n, e],
    ];
  }, [cells]);

  return (
    <div>
      <MapContainer center={[-24, 26]} zoom={5} minZoom={2} maxZoom={7} scrollWheelZoom={false} className="h-[26rem] w-full" attributionControl>
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
        <FitBounds bounds={bounds} />
        {cells.map((c) => (
          <Rectangle
            key={c.cell.cellId}
            bounds={[
              [c.cell.south, c.cell.west],
              [c.cell.north, c.cell.east],
            ]}
            pathOptions={
              c.suppressed
                ? { color: '#7a7c73', weight: 1, dashArray: '3 4', fillColor: '#7a7c73', fillOpacity: 0.12 }
                : { color: '#12261e', weight: 1, fillColor: colourFor(c.count!, max), fillOpacity: 0.78 }
            }
          >
            <Tooltip sticky className="wv-tooltip">
              <strong>{c.label}</strong>
              <br />
              {c.suppressed ? 'Below the privacy threshold. Count withheld.' : `${c.count} approved observations in this 1° cell`}
            </Tooltip>
          </Rectangle>
        ))}
      </MapContainer>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-soft">
        <span className="flex items-center gap-1.5">
          Fewer
          {SCALE.map((c) => (
            <span key={c} className="h-3 w-6 rounded-sm" style={{ background: c }} />
          ))}
          More (max {max})
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-6 rounded-sm border border-dashed border-ink-mute bg-ink-mute/15" /> Below threshold, count withheld
        </span>
        <span className="text-ink-mute">Smallest unit shown: a 1° cell, roughly 111 km north to south.</span>
      </div>
    </div>
  );
}
