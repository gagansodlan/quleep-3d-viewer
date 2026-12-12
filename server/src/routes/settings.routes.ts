import { Router } from 'express';
import { ViewerSettings } from '../models/ViewerSettings';
import { HttpError } from '../middleware/errorHandler';
import { asyncHandler } from '../utils/asyncHandler';
import { validateViewerSettings } from '../utils/validation';

function toJson(doc: InstanceType<typeof ViewerSettings>) {
  return {
    id: String(doc._id),
    backgroundColor: doc.backgroundColor,
    wireframe: doc.wireframe,
    autoRotate: doc.autoRotate,
    environment: doc.environment,
    materialPreset: doc.materialPreset,
    materialColor: doc.materialColor,
    metalness: doc.metalness,
    roughness: doc.roughness,
    hotspots: doc.hotspots,
    createdAt: doc.createdAt.toISOString(),
  };
}

const router = Router();

/** POST /api/settings - persist a viewer snapshot. */
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const result = validateViewerSettings(req.body);
    if (!result.ok || !result.value) {
      throw new HttpError(422, result.errors.join('; '));
    }

    const doc = await ViewerSettings.create(result.value);
    res.status(201).json(toJson(doc));
  }),
);

/** GET /api/settings/latest - newest snapshot, or 404 when nothing is stored. */
router.get(
  '/latest',
  asyncHandler(async (_req, res) => {
    const doc = await ViewerSettings.findOne().sort({ createdAt: -1 });
    if (!doc) throw new HttpError(404, 'No saved settings yet');
    res.json(toJson(doc));
  }),
);

/** GET /api/settings - recent history, newest first. */
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const docs = await ViewerSettings.find().sort({ createdAt: -1 }).limit(20);
    res.json({ count: docs.length, settings: docs.map(toJson) });
  }),
);

export default router;
