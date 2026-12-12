import { Schema, model, type InferSchemaType } from 'mongoose';

const modelFileSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    originalName: { type: String, required: true, maxlength: 255 },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 0 },
    gridFsId: { type: Schema.Types.ObjectId, required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export type ModelFileDocument = InferSchemaType<typeof modelFileSchema> & { _id: string; createdAt: Date };

export const ModelFile = model('ModelFile', modelFileSchema);
