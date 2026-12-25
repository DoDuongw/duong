import { connectDb } from '../config/ket_noi_db';

// H?m initDb: th?c hi?n nghi?p v? "initDb" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
export async function initDb(): Promise<void> {
  await connectDb();
}
