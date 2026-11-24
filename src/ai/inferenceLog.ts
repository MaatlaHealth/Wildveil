/**
 * Local log of every inference attempt. Records what the SDK actually
 * reported on `result.response.inferenceSource`, never a guess.
 * Details stored here are generic status strings; no evidence or payloads.
 */
import { useSyncExternalStore } from 'react';
import type { InferenceLogEntry } from '../types';

const KEY = 'wildveil.inferenceLog.v1';
const MAX = 40;

function load(): InferenceLogEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as InferenceLogEntry[]) : [];
  } catch {
    return [];
  }
}

let entries: InferenceLogEntry[] = typeof localStorage === 'undefined' ? [] : load();
const listeners = new Set<() => void>();

export function logInference(entry: Omit<InferenceLogEntry, 'id' | 'at'>): InferenceLogEntry {
  const full: InferenceLogEntry = { ...entry, id: crypto.randomUUID(), at: new Date().toISOString() };
  entries = [full, ...entries].slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    /* storage unavailable: keep in memory */
  }
  listeners.forEach((l) => l());
  return full;
}

export function clearInferenceLog() {
  entries = [];
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useInferenceLog(): InferenceLogEntry[] {
  return useSyncExternalStore(subscribe, () => entries);
}

/** Normalise the SDK's inferenceSource value without inventing one. */
export function normaliseSource(value: unknown): 'on_device' | 'in_cloud' | null {
  if (typeof value !== 'string') return null;
  const v = value.toLowerCase();
  return v === 'on_device' ? 'on_device' : v === 'in_cloud' ? 'in_cloud' : null;
}
