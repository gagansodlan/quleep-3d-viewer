#!/usr/bin/env node
/**
 * API smoke test. Exercises the real HTTP surface against a running server.
 *
 *   node scripts/smoke.mjs                      # uses http://localhost:4000
 *   BASE_URL=https://api.example.com node scripts/smoke.mjs
 *   GLB=/path/to/model.glb node scripts/smoke.mjs
 *
 * Exits non-zero on the first failed assertion so it can gate a deploy.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BASE_URL = (process.env.BASE_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const here = path.dirname(fileURLToPath(import.meta.url));
const GLB_PATH = process.env.GLB ?? path.join(here, '..', '..', 'client', 'public', 'models', 'DamagedHelmet.glb');

let failures = 0;

function check(name, condition, detail = '') {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${name}${detail ? ` - ${detail}` : ''}`);
  }
}

async function json(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { raw: text };
  }
}

console.log(`Smoke testing ${BASE_URL}`);

// 1. health
const healthResponse = await fetch(`${BASE_URL}/api/health`);
const health = await json(healthResponse);
check('GET /api/health returns 200', healthResponse.status === 200, `got ${healthResponse.status}`);
check('database is connected', health.db === 'connected', `db=${health.db}`);

// 2. settings round trip
const settings = {
  backgroundColor: '#123456',
  wireframe: true,
  autoRotate: false,
  environment: true,
  materialPreset: 'studio',
  materialColor: '#abcdef',
  metalness: 0.5,
  roughness: 0.25,
  hotspots: true,
};
const saveResponse = await fetch(`${BASE_URL}/api/settings`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(settings),
});
const saved = await json(saveResponse);
check('POST /api/settings returns 201', saveResponse.status === 201, `got ${saveResponse.status}`);
check('saved document echoes the payload', saved.backgroundColor === settings.backgroundColor && saved.wireframe === true);

const latest = await json(await fetch(`${BASE_URL}/api/settings/latest`));
check('GET /api/settings/latest returns the newest snapshot', latest.id === saved.id, `got ${latest.id}`);

// 3. validation rejects a bad payload
const invalidResponse = await fetch(`${BASE_URL}/api/settings`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ backgroundColor: 'not-a-colour', materialPreset: 'nope' }),
});
check('invalid settings are rejected with 422', invalidResponse.status === 422, `got ${invalidResponse.status}`);

// 4. upload a real model
const modelBytes = await readFile(GLB_PATH);
const form = new FormData();
form.append('file', new Blob([modelBytes], { type: 'model/gltf-binary' }), path.basename(GLB_PATH));
const uploadResponse = await fetch(`${BASE_URL}/api/models`, { method: 'POST', body: form });
const uploaded = await json(uploadResponse);
check('POST /api/models returns 201', uploadResponse.status === 201, `got ${uploadResponse.status}`);
check('upload response has an absolute url', typeof uploaded.url === 'string' && uploaded.url.startsWith('http'), uploaded.url);

if (uploaded.url) {
  const fileResponse = await fetch(uploaded.url);
  const buffer = await fileResponse.arrayBuffer();
  check('uploaded file streams back', fileResponse.status === 200 && buffer.byteLength === modelBytes.byteLength,
    `status=${fileResponse.status} bytes=${buffer.byteLength}/${modelBytes.byteLength}`);
  check('served with the glTF content type', (fileResponse.headers.get('content-type') ?? '').includes('model/gltf-binary'));
}

// 5. rejects a file that is not a model
const badForm = new FormData();
badForm.append('file', new Blob([Buffer.from('not a model')], { type: 'application/octet-stream' }), 'bad.glb');
const badResponse = await fetch(`${BASE_URL}/api/models`, { method: 'POST', body: badForm });
check('non-glTF bytes are rejected with 400', badResponse.status === 400, `got ${badResponse.status}`);

console.log(failures === 0 ? '\nAll checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
