import mongoose from 'mongoose';
import { env } from './env';

type GlobalWithMongo = typeof globalThis & {
  __ambaMongoCache?: {
    uri: string;
    promise: Promise<typeof mongoose> | null;
  };
};

const globalWithMongo = globalThis as GlobalWithMongo;

export async function connectDB(uri?: string): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  if (!uri && mongoose.connection.readyState === 1) {
    return mongoose;
  }

  const targetUri = uri || env.MONGODB_URI;

  if (mongoose.connection.readyState === 1 && globalWithMongo.__ambaMongoCache?.uri === targetUri) {
    return mongoose;
  }

  if (!globalWithMongo.__ambaMongoCache || globalWithMongo.__ambaMongoCache.uri !== targetUri) {
    globalWithMongo.__ambaMongoCache = { uri: targetUri, promise: null };
  }

  if (!globalWithMongo.__ambaMongoCache.promise) {
    globalWithMongo.__ambaMongoCache.promise = mongoose
      .connect(targetUri, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 10000,
      })
      .catch((err) => {
        if (globalWithMongo.__ambaMongoCache) {
          globalWithMongo.__ambaMongoCache.promise = null;
        }
        throw err;
      });
  }

  return globalWithMongo.__ambaMongoCache.promise;
}

export async function disconnectDB(): Promise<void> {
  if (globalWithMongo.__ambaMongoCache) {
    globalWithMongo.__ambaMongoCache.promise = null;
  }
  await mongoose.disconnect();
}
