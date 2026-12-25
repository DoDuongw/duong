/**
 * Tạo lại index sau khi migration đổi tên field/collection.
 * Chạy: npm run build && node dist/scripts/dong_bo_index.js
 */
import 'dotenv/config';
import { connectDb, disconnectDb } from '../config/ket_noi_db';
import { NguoiDung } from '../models/NguoiDung';
import { Thuoc } from '../models/Thuoc';
import { LichUongThuoc } from '../models/LichUongThuoc';
import { LanUongThuoc } from '../models/LanUongThuoc';
import { NhatKySucKhoe } from '../models/NhatKySucKhoe';
import { KetNoiNguoiThan } from '../models/KetNoiNguoiThan';
import { LoiMoiNguoiThan } from '../models/LoiMoiNguoiThan';
import { ThietBi } from '../models/ThietBi';
import { NhatKyThongBao } from '../models/NhatKyThongBao';
import { LichSuThongBao } from '../models/LichSuThongBao';
import { NhatKyHeThong } from '../models/NhatKyHeThong';
import { PhienBanLich } from '../models/PhienBanLich';

const models = [
  NguoiDung,
  Thuoc,
  LichUongThuoc,
  LanUongThuoc,
  NhatKySucKhoe,
  KetNoiNguoiThan,
  LoiMoiNguoiThan,
  ThietBi,
  NhatKyThongBao,
  LichSuThongBao,
  NhatKyHeThong,
  PhienBanLich,
];

// H?m main: th?c hi?n nghi?p v? "main" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function main(): Promise<void> {
  await connectDb();
  for (const model of models) {
    await model.syncIndexes();
    console.log(`✅ Index đã đồng bộ: ${model.modelName} → ${model.collection.name}`);
  }
}

main()
  .catch((error) => {
    console.error('syncIndexes thất bại:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDb().catch(() => undefined);
  });
