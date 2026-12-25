/*
 * Don dep ban ghi mo coi (orphan) sau khi xoa tai khoan/lich/thuoc.
 *
 * Mac dinh chi thong ke (dry-run). Them --apply de xoa that.
 * Nen chay backup truoc:
 *   npm run db:backup -- C:\duong-temp-backup
 *   npm run db:clean-orphans
 *   npm run db:clean-orphans:apply
 */
const mongoose = require('mongoose');

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medreminder';
const dbName = process.env.MONGODB_DB || 'medreminder';
const apply = process.argv.includes('--apply');

// H?m main: th?c hi?n nghi?p v? "main" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function main() {
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;

  const ids = async (name) =>
    (await db.collection(name).find({}, { projection: { _id: 1 } }).toArray()).map((d) => d._id);

  const users = await ids('nguoi_dung');
  if (users.length === 0) {
    throw new Error('Khong tim thay nguoi dung nao; dung lai de tranh xoa nham.');
  }

  const [medications, schedules, doses, devices, invites] = await Promise.all([
    ids('thuoc'),
    ids('lich_uong_thuoc'),
    ids('lan_uong_thuoc'),
    ids('thiet_bi'),
    ids('loi_moi_nguoi_than'),
  ]);

  const filters = {
    nhat_ky_thong_bao: {
      $or: [
        { lan_uong_thuoc_id: { $nin: doses } },
        { thiet_bi_id: { $ne: null, $nin: devices } },
      ],
    },
    lich_su_thong_bao: {
      $or: [
        { nguoi_dung_id: { $nin: users } },
        { lan_uong_thuoc_id: { $ne: null, $nin: doses } },
      ],
    },
    nhat_ky_suc_khoe: {
      $or: [
        { nguoi_dung_id: { $nin: users } },
        { lan_uong_thuoc_id: { $ne: null, $nin: doses } },
        { thuoc_id: { $ne: null, $nin: medications } },
      ],
    },
    phien_ban_lich: {
      $or: [
        { lich_uong_thuoc_id: { $nin: schedules } },
        { nguoi_thay_doi_id: { $nin: users } },
      ],
    },
    nhat_ky_he_thong: {
      nguoi_dung_id: { $nin: users },
    },
    loi_moi_nguoi_than: {
      chu_so_huu_id: { $nin: users },
    },
    ket_noi_nguoi_than: {
      $or: [
        { chu_so_huu_id: { $nin: users } },
        { nguoi_than_id: { $nin: users } },
        { loi_moi_id: { $nin: invites } },
      ],
    },
    thiet_bi: {
      nguoi_dung_id: { $nin: users },
    },
    thuoc: {
      nguoi_dung_id: { $nin: users },
    },
    lich_uong_thuoc: {
      $or: [
        { nguoi_dung_id: { $nin: users } },
        { thuoc_id: { $nin: medications } },
      ],
    },
    lan_uong_thuoc: {
      $or: [
        { nguoi_dung_id: { $nin: users } },
        { thuoc_id: { $nin: medications } },
        { lich_uong_thuoc_id: { $nin: schedules } },
      ],
    },
  };

  console.log(`Che do: ${apply ? 'XOA THAT' : 'chi thong ke (dry-run)'}`);
  let total = 0;
  for (const [collection, filter] of Object.entries(filters)) {
    const count = await db.collection(collection).countDocuments(filter);
    total += count;
    console.log(`  ${collection}: ${count}`);
    if (apply && count > 0) {
      await db.collection(collection).deleteMany(filter);
    }
  }

  console.log(`Tong ban ghi mo coi: ${total}`);
  if (!apply) {
    console.log('Chua xoa. Chay lai voi --apply de xoa that.');
  }

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Don dep that bai:', err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
