/**
 * Central configuration for the three inference paths.
 * Change models, modes and schemas here, nowhere else.
 */
import { InferenceMode } from 'firebase/ai';
import { CATEGORIES, SENSITIVITY_LEVELS } from '../types';

const cloudModel = (import.meta.env.VITE_CLOUD_MODEL as string | undefined)?.trim() || undefined;

export const AI_CONFIG = {
  /** Cloud model for fallback and cloud-only paths. Undefined = SDK default. */
  cloudModel,
  paths: {
    protected_image: {
      mode: InferenceMode.ONLY_ON_DEVICE,
      title: 'Protected image analysis',
      input: 'Original photograph (JPEG or PNG)',
      guarantee: 'Fails closed. Never falls back to the cloud.',
    },
    hybrid_text: {
      mode: InferenceMode.PREFER_ON_DEVICE,
      title: 'Hybrid sanitised-text inference',
      input: 'Approved, sanitised observation text only',
      guarantee: 'Runs on-device when available, otherwise in the cloud. The actual source is reported.',
    },
    cloud_intelligence: {
      mode: InferenceMode.ONLY_IN_CLOUD,
      title: 'Cloud conservation intelligence',
      input: 'Threshold-safe aggregates of approved observations',
      guarantee: 'Statistics are computed in code. The model only interprets them.',
    },
  },
  acceptedImageTypes: ['image/jpeg', 'image/png'] as const,
  /** Longest edge sent to the on-device model. Downscaling happens locally on a canvas. */
  analysisMaxEdgePx: 1024,
} as const;

/* JSON Schemas (plain JSON Schema objects, accepted on-device and in-cloud). */

export const IMAGE_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    animalVisible: { type: 'boolean' },
    commonName: { type: 'string' },
    scientificName: { type: 'string' },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    uncertaintyNote: { type: 'string' },
    visibleCharacteristics: { type: 'array', items: { type: 'string' }, maxItems: 5 },
    category: { type: 'string', enum: [...CATEGORIES] },
    possibleSensitivity: { type: 'string', enum: [...SENSITIVITY_LEVELS] },
    explanation: { type: 'string' },
    visibleLocationClues: { type: 'array', items: { type: 'string' }, maxItems: 4 },
  },
  required: [
    'animalVisible',
    'commonName',
    'confidence',
    'uncertaintyNote',
    'visibleCharacteristics',
    'category',
    'possibleSensitivity',
    'explanation',
    'visibleLocationClues',
  ],
  additionalProperties: false,
} as const;

export const IMAGE_ANALYSIS_PROMPT = `You are assisting a wildlife observer. Look at the photograph and propose which species is shown.
Respond with JSON only.
- commonName: the most likely species' English common name. If you cannot tell, use "Unknown".
- scientificName: only if you are confident; otherwise an empty string.
- confidence: high, medium or low. Be conservative.
- uncertaintyNote: one sentence on what makes this uncertain or which similar species it could be.
- visibleCharacteristics: up to 5 short visible features that support the suggestion.
- category: one of mammal, bird, reptile, amphibian, fish, invertebrate, plant, other.
- possibleSensitivity: "high" if the species is commonly targeted by poaching or illegal trade, "elevated" if it is vulnerable to disturbance or persecution, otherwise "standard".
- explanation: two short sentences explaining the suggestion.
- animalVisible: false if no animal or plant subject is clearly visible.
- visibleLocationClues: list anything visible that could reveal where the photo was taken (signs, buildings, roads, fences, distinctive landmarks, vehicles with markings). Empty list if none.
Never guess a place name. Do not describe people.`;

export const DIGEST_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    behaviourTag: {
      type: 'string',
      enum: ['feeding', 'resting', 'moving', 'breeding_or_young', 'vocalising', 'not_described'],
    },
  },
  required: ['summary', 'behaviourTag'],
  additionalProperties: false,
} as const;

export const SIGNALS_SCHEMA = {
  type: 'object',
  properties: {
    overview: { type: 'string' },
    signals: {
      type: 'array',
      maxItems: 4,
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          region: { type: 'string' },
          species: { type: 'array', items: { type: 'string' } },
          evidence: { type: 'string' },
          whyReview: { type: 'string' },
          alternativeExplanations: { type: 'string' },
          reviewPriority: { type: 'string', enum: ['routine', 'elevated'] },
        },
        required: ['title', 'region', 'species', 'evidence', 'whyReview', 'alternativeExplanations', 'reviewPriority'],
      },
    },
    dataLimitations: { type: 'string' },
  },
  required: ['overview', 'signals', 'dataLimitations'],
} as const;
