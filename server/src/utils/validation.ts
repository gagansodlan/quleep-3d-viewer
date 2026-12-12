import { MATERIAL_PRESETS } from '../models/ViewerSettings';
import type { ViewerSettingsDocument } from '../models/ViewerSettings';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  value?: ViewerSettingsDocument;
}

function asBoolean(value: unknown, field: string, errors: string[], fallback?: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (value === undefined && fallback !== undefined) return fallback;
  errors.push(`${field} must be a boolean`);
  return false;
}

function asUnitNumber(value: unknown, field: string, errors: string[], fallback?: number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1) return value;
  if (value === undefined && fallback !== undefined) return fallback;
  errors.push(`${field} must be a number between 0 and 1`);
  return 0;
}

function asHexColor(value: unknown, field: string, errors: string[], fallback?: string): string {
  if (typeof value === 'string' && HEX_COLOR.test(value)) return value.toLowerCase();
  if (value === undefined && fallback !== undefined) return fallback;
  errors.push(`${field} must be a hex colour like #12141a`);
  return '#000000';
}

/** Hand-rolled validation so every field reports its own error to the client. */
export function validateViewerSettings(input: unknown): ValidationResult {
  const errors: string[] = [];
  const body = (input ?? {}) as Record<string, unknown>;

  if (typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, errors: ['Body must be a JSON object'] };
  }

  const preset = typeof body.materialPreset === 'string' && (MATERIAL_PRESETS as readonly string[]).includes(body.materialPreset)
    ? (body.materialPreset as ViewerSettingsDocument['materialPreset'])
    : undefined;
  if (!preset) errors.push(`materialPreset must be one of ${MATERIAL_PRESETS.join(', ')}`);

  const value = {
    backgroundColor: asHexColor(body.backgroundColor, 'backgroundColor', errors),
    wireframe: asBoolean(body.wireframe, 'wireframe', errors, false),
    autoRotate: asBoolean(body.autoRotate, 'autoRotate', errors, false),
    environment: asBoolean(body.environment, 'environment', errors, true),
    materialPreset: preset ?? 'original',
    materialColor: asHexColor(body.materialColor, 'materialColor', errors, '#c8cdd6'),
    metalness: asUnitNumber(body.metalness, 'metalness', errors, 0.4),
    roughness: asUnitNumber(body.roughness, 'roughness', errors, 0.35),
    hotspots: asBoolean(body.hotspots, 'hotspots', errors, true),
  } as ViewerSettingsDocument;

  return { ok: errors.length === 0, errors, value };
}
