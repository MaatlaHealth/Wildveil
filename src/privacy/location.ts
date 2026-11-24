/**
 * Deterministic location generalisation.
 *
 * An exact coordinate is snapped to the south-west corner of a fixed grid cell.
 * The cell size grows with species sensitivity, so the most sensitive species
 * get the coarsest location. Only the cell id and a broad region label are
 * ever shared; the exact coordinate never leaves this module's caller.
 */
import type { CellSize, Sensitivity } from '../types';

export const CELL_SIZE_BY_SENSITIVITY: Record<Sensitivity, CellSize> = {
  standard: 0.25,
  elevated: 0.5,
  high: 1,
};

export interface GridCell {
  cellId: string;
  cellSizeDeg: CellSize;
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface BroadRegion {
  label: string;
  south: number;
  north: number;
  west: number;
  east: number;
}

/**
 * Broad named regions used for labelling. These are WILDVEIL's own approximate
 * rectangles for demonstration, not official conservation or administrative boundaries.
 */
export const BROAD_REGIONS: BroadRegion[] = [
  { label: 'Greater Lowveld', south: -26, north: -22, west: 30, east: 33 },
  { label: 'Maputaland Coast', south: -28, north: -26, west: 31, east: 33 },
  { label: 'Highveld Grasslands', south: -28, north: -25, west: 26, east: 30 },
  { label: 'Okavango Basin', south: -21, north: -18, west: 21, east: 25 },
  { label: 'Central Kalahari', south: -24, north: -21, west: 21, east: 26 },
  { label: 'Etosha Plains', south: -20, north: -18, west: 14, east: 18 },
  { label: 'Zambezi Valley', south: -18, north: -15, west: 27, east: 31 },
  { label: 'Eastern Cape Thicket', south: -34, north: -32, west: 24, east: 28 },
];

export function isValidCoordinate(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

const snap = (value: number, size: number) => {
  const snapped = Math.floor(value / size) * size;
  return Math.round(snapped * 100) / 100; // remove float noise; grid sizes have ≤2 decimals
};

export function cellFor(lat: number, lon: number, size: CellSize): GridCell {
  if (!isValidCoordinate(lat, lon)) throw new Error('Invalid coordinate');
  // Keep the cell inside the valid range at the +90 / +180 edges.
  const south = Math.min(snap(lat, size), 90 - size);
  const west = Math.min(snap(lon, size), 180 - size);
  return {
    cellId: `${size}:${south.toFixed(2)}:${west.toFixed(2)}`,
    cellSizeDeg: size,
    south,
    west,
    north: south + size,
    east: west + size,
  };
}

export function parseCellId(cellId: string): GridCell {
  const [sizeRaw, southRaw, westRaw] = cellId.split(':');
  const size = Number(sizeRaw) as CellSize;
  const south = Number(southRaw);
  const west = Number(westRaw);
  return { cellId, cellSizeDeg: size, south, west, north: south + size, east: west + size };
}

/** The 1° parent cell used for all aggregation and mapping. */
export function parentCell(cellId: string): GridCell {
  const cell = parseCellId(cellId);
  return cellFor(cell.south + cell.cellSizeDeg / 2, cell.west + cell.cellSizeDeg / 2, 1);
}

const hemi = (v: number, pos: string, neg: string) => `${Math.abs(v)}°${v < 0 ? neg : pos}`;

export function regionLabelFor(cell: GridCell): string {
  const lat = cell.south + cell.cellSizeDeg / 2;
  const lon = cell.west + cell.cellSizeDeg / 2;
  const named = BROAD_REGIONS.find((r) => lat >= r.south && lat < r.north && lon >= r.west && lon < r.east);
  if (named) return named.label;
  const p = cellFor(lat, lon, 1);
  return `Grid ${hemi(p.south, 'N', 'S')} ${hemi(p.west, 'E', 'W')}`;
}

export function generaliseLocation(lat: number, lon: number, sensitivity: Sensitivity) {
  const size = CELL_SIZE_BY_SENSITIVITY[sensitivity];
  const cell = cellFor(lat, lon, size);
  return { cellId: cell.cellId, label: regionLabelFor(cell), cellSizeDeg: size, cell };
}

/** Approximate edge length of a cell in km at the given latitude (for explanation only). */
export function cellEdgeKm(size: CellSize, lat: number): { ns: number; ew: number } {
  const ns = size * 111;
  const ew = size * 111 * Math.cos((lat * Math.PI) / 180);
  return { ns: Math.round(ns), ew: Math.max(1, Math.round(ew)) };
}
