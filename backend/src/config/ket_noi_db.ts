import mongoose from 'mongoose';
import { env } from './moi_truong';

// connectDb: kết nối MongoDB vào uri truyền vào hoặc env.MONGODB_URI, bật dịch alias tiếng Việt
export async function connectDb(uri?: string): Promise<void> {
  // Ưu tiên URI truyền vào, nếu không có thì lấy từ biến môi trường
  const target = uri ?? env.MONGODB_URI;
  // Cho phép query/projection/update dùng alias tiếng Việt, tự dịch sang tên field thật trong MongoDB.
  mongoose.set('translateAliases', true);
  // Mở kết nối tới MongoDB
  await mongoose.connect(target);
}

// disconnectDb: đóng kết nối MongoDB hiện tại (dùng khi tắt server hoặc dọn dẹp test)
export async function disconnectDb(): Promise<void> {
  // Ngắt kết nối mongoose
  await mongoose.disconnect();
}
