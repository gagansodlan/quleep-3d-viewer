import 'dotenv/config';

/**
 * MongoDB connection string. Accepts either a full MONGODB_URI or the parts
 * (MONGODB_USER + MONGODB_PASSWORD + MONGODB_HOST + optional MONGODB_DB), so a
 * host that stores secrets field-by-field can keep the password in its own
 * variable instead of pasting it inside a URL.
 */
function resolveMongoUri(): string {
  const direct = process.env.MONGODB_URI?.trim();
  if (direct) return direct;

  const user = process.env.MONGODB_USER?.trim();
  const password = process.env.MONGODB_PASSWORD;
  const host = process.env.MONGODB_HOST?.trim();
  if (user && password && host) {
    const database = process.env.MONGODB_DB?.trim() || 'quleep_viewer';
    const credentials = `${encodeURIComponent(user)}:${encodeURIComponent(password)}`;
    return `mongodb+srv://${credentials}@${host}/${database}?retryWrites=true&w=majority`;
  }

  return '';
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  mongoUri: resolveMongoUri(),
  clientOrigins: (process.env.CLIENT_ORIGIN ?? '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES ?? 25 * 1024 * 1024),
};
