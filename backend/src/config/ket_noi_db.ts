import mongoose from 'mongoose';
import { env } from './moi_truong';

export async function connectDb(uri?: string): Promise<void> {
  const target = uri ?? env.MONGODB_URI;
  // Cho phép query/projection/update dùng alias tiếng Việt, tự dịch sang tên field thật trong MongoDB.
  mongoose.set('translateAliases', true);
  await mongoose.connect(target);
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}
