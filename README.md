# 3D Product Viewer

A MERN + Three.js product viewer built for the Quleep full-stack test assignment.

Load a GLB/GLTF model, orbit it with rotate / zoom / pan, switch lighting and materials, upload your own model, and save
the viewer state to MongoDB so it comes back on reload.

![Viewer screenshot](docs/screenshot-viewer.png)

![Wireframe mode with a hotspot open](docs/screenshot-wireframe.png)

## Features

- **Three.js viewer** — `GLTFLoader`, `OrbitControls` (rotate, zoom, pan, damping), ambient + directional key/fill lights,
  procedural HDRI environment (`RoomEnvironment` + `PMREMGenerator`), ACES tone mapping.
- **Model upload** — drag and drop a `.glb` / `.gltf` (max 25 MB). The API validates the bytes, stores the file in MongoDB
  GridFS and returns a URL that Three.js loads directly.
- **Appearance controls** — background colour picker with presets, wireframe toggle, HDRI toggle, auto-rotate, reset camera,
  PNG export.
- **Material overrides** — original materials, studio PBR, clay, polished metal and glass presets with tint, metalness and
  roughness controls.
- **Hotspots** — HTML anchors projected from 3D bounding-box points each frame; click one for an info card.
- **Persistence** — background, wireframe, environment, material and hotspot settings are saved as snapshots in MongoDB and
  restored on load.

## Stack

| Layer | Tech |
| --- | --- |
| Client | React 18, Vite 5, TypeScript, Three.js r169 |
| API | Node 20, Express 4, TypeScript, Multer |
| Data | MongoDB (Atlas M0) via Mongoose 8, GridFS for model binaries |
| Hosting | Vercel (client), Render (API), MongoDB Atlas |

## Run locally

```bash
# 1. API
cd server
cp .env.example .env          # set MONGODB_URI (local mongod or Atlas)
npm install
npm run dev                   # http://localhost:4000

# 2. Client (second terminal)
cd client
npm install
npm run dev                   # http://localhost:5173, proxies /api to :4000
```

Environment variables:

| Where | Name | Purpose |
| --- | --- | --- |
| server | `MONGODB_URI` | Mongo connection string (required) |
| server | `PORT` | API port, default `4000` |
| server | `CLIENT_ORIGIN` | Allowed origin(s), comma separated, `*` in dev |
| server | `MAX_UPLOAD_BYTES` | Upload cap, default 25 MB |
| server | `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` | API requests per IP per window, default 300 / 15 min |
| server | `UPLOAD_RATE_LIMIT_MAX` | Uploads per IP per hour, default 30 |
| client | `VITE_API_BASE_URL` | API origin in production (empty in dev, where Vite proxies `/api`) |

## Smoke test

```bash
cd server && npm start          # in one terminal
cd server && npm run smoke      # in another: 11 checks over the real HTTP surface
```

`npm run smoke` hits `/api/health`, saves and re-reads settings, checks the 422 on a bad payload, uploads a real GLB,
streams it back, and confirms a non-glTF file is rejected with 400. Point it elsewhere with `BASE_URL=https://...`.

## API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service + database status |
| `POST` | `/api/models` | Upload `.glb`/`.gltf` (multipart field `file`) → model record with absolute `url` |
| `GET` | `/api/models` | Recent uploads, newest first |
| `GET` | `/api/models/:id/file` | Stream the stored binary |
| `DELETE` | `/api/models/:id` | Delete metadata and GridFS chunks |
| `POST` | `/api/settings` | Save a viewer snapshot |
| `GET` | `/api/settings/latest` | Newest snapshot (404 when none) |
| `GET` | `/api/settings` | Last 20 snapshots |

## Documentation

`docs/tech-doc.pdf` (also `docs/tech-doc.html`) covers the architecture diagram, stack, key decisions, folder structure and
deployment steps.

## Deploy

- **Atlas**: free M0 cluster, database user, `0.0.0.0/0` network access.
- **Render**: Web Service from `server/`, build `npm install && npm run build`, start `npm start`, health check
  `/api/health`, env `MONGODB_URI` + `CLIENT_ORIGIN`.
- **Vercel**: project from `client/`, framework Vite, env `VITE_API_BASE_URL=https://<render-service>.onrender.com`.
