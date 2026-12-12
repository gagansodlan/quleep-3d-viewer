import { Schema, model, type InferSchemaType } from 'mongoose';

export const MATERIAL_PRESETS = ['original', 'studio', 'clay', 'chrome', 'glass'] as const;

const viewerSettingsSchema = new Schema(
  {
    backgroundColor: { type: String, required: true, match: /^#[0-9a-fA-F]{6}$/ },
    wireframe: { type: Boolean, required: true, default: false },
    autoRotate: { type: Boolean, required: true, default: false },
    environment: { type: Boolean, required: true, default: true },
    materialPreset: { type: String, required: true, enum: MATERIAL_PRESETS, default: 'original' },
    materialColor: { type: String, required: true, match: /^#[0-9a-fA-F]{6}$/ },
    metalness: { type: Number, required: true, min: 0, max: 1 },
    roughness: { type: Number, required: true, min: 0, max: 1 },
    hotspots: { type: Boolean, required: true, default: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

viewerSettingsSchema.index({ createdAt: -1 });

export type ViewerSettingsDocument = InferSchemaType<typeof viewerSettingsSchema>;

export const ViewerSettings = model('ViewerSettings', viewerSettingsSchema);
