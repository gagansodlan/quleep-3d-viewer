export type MaterialPreset = 'original' | 'studio' | 'clay' | 'chrome' | 'glass';

/** Everything the viewer can change and persist to MongoDB. */
export interface ViewerAppearance {
  backgroundColor: string;
  wireframe: boolean;
  autoRotate: boolean;
  environment: boolean;
  materialPreset: MaterialPreset;
  materialColor: string;
  metalness: number;
  roughness: number;
  hotspots: boolean;
}

export interface SavedSettings extends ViewerAppearance {
  id: string;
  createdAt: string;
}

export interface ModelRecord {
  id: string;
  name: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  createdAt: string;
}

export interface ModelLoadInfo {
  name: string;
  meshes: number;
  triangles: number;
  dimensions: { x: number; y: number; z: number };
}

export const DEFAULT_APPEARANCE: ViewerAppearance = {
  backgroundColor: '#12141a',
  wireframe: false,
  autoRotate: false,
  environment: true,
  materialPreset: 'original',
  materialColor: '#c8cdd6',
  metalness: 0.4,
  roughness: 0.35,
  hotspots: true,
};

export const MATERIAL_PRESETS: { value: MaterialPreset; label: string }[] = [
  { value: 'original', label: 'Original materials' },
  { value: 'studio', label: 'Studio PBR' },
  { value: 'clay', label: 'Clay render' },
  { value: 'chrome', label: 'Polished metal' },
  { value: 'glass', label: 'Glass' },
];

export const BACKGROUND_SWATCHES = [
  '#12141a',
  '#f5f5f2',
  '#20242e',
  '#e8e2d6',
  '#0b1220',
  '#1f3b34',
];
