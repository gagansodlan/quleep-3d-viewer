import type { ModelRecord, SavedSettings, ViewerAppearance } from '../types';

// In dev, Vite proxies /api to the local Express server. In production this is
// set to the deployed API origin (e.g. https://quleep-3d-viewer-api.onrender.com).
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

async function parse<T>(response: Response): Promise<T> {
  const text = await response.text();
  const body = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const message =
      (body as { error?: string }).error ?? `Request failed with ${response.status}`;
    throw new Error(message);
  }
  return body as T;
}

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

/** Upload a .glb/.gltf file. The API stores it in MongoDB GridFS and returns a URL. */
export function uploadModel(file: File, onProgress?: (percent: number) => void): Promise<ModelRecord> {
  const form = new FormData();
  form.append('file', file);

  return new Promise<ModelRecord>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', apiUrl('/api/models'));
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });
    request.addEventListener('load', () => {
      try {
        const body = JSON.parse(request.responseText || '{}');
        if (request.status >= 200 && request.status < 300) resolve(body as ModelRecord);
        else reject(new Error((body as { error?: string }).error ?? `Upload failed with ${request.status}`));
      } catch {
        reject(new Error('Upload failed: the API returned an unreadable response'));
      }
    });
    request.addEventListener('error', () => reject(new Error('Upload failed: network error')));
    request.send(form);
  });
}

export async function listModels(): Promise<ModelRecord[]> {
  const response = await fetch(apiUrl('/api/models'));
  const body = await parse<{ models: ModelRecord[] }>(response);
  return body.models;
}

export async function saveSettings(appearance: ViewerAppearance): Promise<SavedSettings> {
  const response = await fetch(apiUrl('/api/settings'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(appearance),
  });
  return parse<SavedSettings>(response);
}

export async function fetchLatestSettings(): Promise<SavedSettings | null> {
  // Uses the list endpoint and takes the newest snapshot, so a first visit
  // with no saved settings is a clean 200 instead of a 404 in the console.
  const response = await fetch(apiUrl('/api/settings'));
  const body = await parse<{ settings: SavedSettings[] }>(response);
  return body.settings[0] ?? null;
}

export async function fetchHealth(): Promise<{ status: string; db: string }> {
  const response = await fetch(apiUrl('/api/health'));
  return parse<{ status: string; db: string }>(response);
}
