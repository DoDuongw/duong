/* Sửa lại 4 field kỹ thuật bị đổi nhầm trong lần migration đầu. */
const mongoose = require('mongoose');

const FIXES = {
  loi_moi_nguoi_than: { ma_hash: 'code_hash' },
  thiet_bi: { ma_fcm: 'fcm_token' },
  lich_su_thong_bao: { khoa_su_kien: 'event_key' },
  lan_uong_thuoc: { ma_yeu_cau_client: 'client_request_id' },
};

// H?m main: th?c hi?n nghi?p v? "main" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function main() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medreminder');
  const db = mongoose.connection.db;
  for (const [collection, renames] of Object.entries(FIXES)) {
    const result = await db.collection(collection).updateMany({}, { $rename: renames });
    console.log(`${collection}: ${result.modifiedCount}/${result.matchedCount}`);
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
