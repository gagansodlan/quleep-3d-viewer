import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import type { Request } from 'express';
import { config } from '../config';
import { deleteModelFile, modelBucket, uploadModelBuffer } from '../lib/gridfs';
import { ModelFile } from '../models/ModelFile';
import { HttpError } from '../middleware/errorHandler';
import { asyncHandler } from '../utils/asyncHandler';
import { uploadLimiter } from '../middleware/rateLimit';

const ALLOWED_EXTENSIONS = new Set(['.glb', '.gltf']);
const GLB_MAGIC = 'glTF';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1, fields: 2, parts: 3, fieldSize: 1024 },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      callback(new HttpError(400, 'Only .glb and .gltf files are accepted'));
      return;
    }
    callback(null, true);
  },
});

interface ModelJson {
  id: string;
  name: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  createdAt: string;
}

function baseUrl(req: Request): string {
  return `${req.protocol}://${req.get('host')}`;
}

function toJson(req: Request, doc: {
  _id: unknown;
  name: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}): ModelJson {
  const id = String(doc._id);
  return {
    id,
    name: doc.name,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    url: `${baseUrl(req)}/api/models/${id}/file`,
    createdAt: doc.createdAt.toISOString(),
  };
}

/**
 * Rejects files whose bytes do not match their extension. A .glb must start
 * with the glTF magic header; a .gltf must be JSON with a 2.x asset version and
 * self-contained buffers (external .bin files would 404 once stored alone).
 */
function assertValidModel(buffer: Buffer, extension: string): void {
  if (extension === '.glb') {
    if (buffer.length < 12 || buffer.subarray(0, 4).toString('ascii') !== GLB_MAGIC) {
      throw new HttpError(400, 'That file is not a valid binary glTF (.glb) file');
    }
    return;
  }

  let json: Record<string, unknown>;
  try {
    json = JSON.parse(buffer.toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'That .gltf file is not valid JSON');
  }

  const asset = json.asset as { version?: string } | undefined;
  if (!asset?.version?.startsWith('2')) {
    throw new HttpError(400, 'Only glTF 2.0 files are supported');
  }

  const buffers = Array.isArray(json.buffers) ? (json.buffers as { uri?: string }[]) : [];
  const externalBuffer = buffers.find((entry) => entry.uri && !entry.uri.startsWith('data:'));
  if (externalBuffer) {
    throw new HttpError(400, 'Upload a self-contained .gltf (embedded buffers) or convert it to .glb');
  }

  const images = Array.isArray(json.images) ? (json.images as { uri?: string }[]) : [];
  const externalImage = images.find((entry) => entry.uri && !entry.uri.startsWith('data:'));
  if (externalImage) {
    throw new HttpError(400, 'Upload a self-contained .gltf (embedded textures) or convert it to .glb');
  }
}

const router = Router();

/** POST /api/models - store an uploaded .glb/.gltf and return its URL. */
router.post(
  '/',
  uploadLimiter,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Attach a file in the "file" field');

    const extension = path.extname(req.file.originalname).toLowerCase();
    assertValidModel(req.file.buffer, extension);

    const mimeType = extension === '.glb' ? 'model/gltf-binary' : 'model/gltf+json';
    const gridFsId = await uploadModelBuffer(req.file.buffer, req.file.originalname, {
      mimeType,
      originalName: req.file.originalname,
    });

    const doc = await ModelFile.create({
      name: path.parse(req.file.originalname).name,
      originalName: req.file.originalname,
      mimeType,
      sizeBytes: req.file.size,
      gridFsId,
    });

    res.status(201).json(toJson(req, doc));
  }),
);

/** GET /api/models - newest uploads first. */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit ?? 20) || 20, 50);
    const docs = await ModelFile.find().sort({ createdAt: -1 }).limit(limit);
    res.json({ count: docs.length, models: docs.map((doc) => toJson(req, doc)) });
  }),
);

/** GET /api/models/:id/file - stream the stored binary back to Three.js. */
router.get(
  '/:id/file',
  asyncHandler(async (req, res, next) => {
    const doc = await ModelFile.findById(req.params.id);
    if (!doc) throw new HttpError(404, 'Model not found');

    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.originalName)}"`);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    const stream = modelBucket().openDownloadStream(doc.gridFsId);
    stream.on('error', next);
    stream.pipe(res);
  }),
);

/** DELETE /api/models/:id - remove both the metadata and the GridFS binary. */
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const doc = await ModelFile.findById(req.params.id);
    if (!doc) throw new HttpError(404, 'Model not found');

    await deleteModelFile(doc.gridFsId).catch(() => undefined);
    await doc.deleteOne();
    res.status(204).send();
  }),
);

export default router;
