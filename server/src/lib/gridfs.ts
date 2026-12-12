import mongoose from 'mongoose';

export const MODEL_BUCKET = 'models';

/** GridFS bucket used for model binaries. Kept in MongoDB so uploaded GLBs
 *  survive free-tier redeploys that wipe the container filesystem. */
export function modelBucket(): mongoose.mongo.GridFSBucket {
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB connection is not ready');
  return new mongoose.mongo.GridFSBucket(db, { bucketName: MODEL_BUCKET });
}

export function uploadModelBuffer(
  buffer: Buffer,
  filename: string,
  metadata: Record<string, unknown>,
): Promise<mongoose.mongo.BSON.ObjectId> {
  return new Promise((resolve, reject) => {
    const bucket = modelBucket();
    const upload = bucket.openUploadStream(filename, {
      contentType: String(metadata.mimeType ?? 'application/octet-stream'),
      metadata,
    });
    upload.on('error', reject);
    upload.on('finish', () => resolve(upload.id as mongoose.mongo.BSON.ObjectId));
    upload.end(buffer);
  });
}

export function deleteModelFile(id: mongoose.mongo.BSON.ObjectId): Promise<void> {
  return modelBucket().delete(id);
}
