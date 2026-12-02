import { connectDb } from '../config/ket_noi_db';

export async function initDb(): Promise<void> {
  await connectDb();
}
