/**
 * Migration một lần: đổi tên collection và field trong MongoDB sang tiếng Việt.
 * CHẠY SAU KHI ĐÃ BACKUP (xem backend/scripts/sao_luu_mongo.js).
 *
 * Không xoá bản ghi nào, chỉ $rename field và rename collection.
 * Có thể chạy lại: nếu collection tiếng Việt đã tồn tại thì bỏ qua rename collection
 * nhưng vẫn thử rename các field còn sót.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../config/ket_noi_db';
import { FIELD_MAP, OLD_TO_NEW_COLLECTION } from '../models/ban_do_truong';

type RenameStage = {
  name: string;
  renames: Record<string, string>;
  filter?: Record<string, unknown>;
};

type NestedOwner = {
  owner: string;
  oldParent: string;
  newParent: string;
  childMapKey: string;
};

const NESTED_OWNERS: NestedOwner[] = [
  { owner: 'users', oldParent: 'health_info', newParent: 'thong_tin_suc_khoe', childMapKey: 'user_health_info' },
  {
    owner: 'familyconnections',
    oldParent: 'permissions',
    newParent: 'quyen',
    childMapKey: 'familyconnection_permissions',
  },
];

// H?m stagesFor: th?c hi?n nghi?p v? "stagesFor" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
function stagesFor(collectionKey: string): RenameStage[] {
  const stages: RenameStage[] = [];

  for (const nested of NESTED_OWNERS.filter((item) => item.owner === collectionKey)) {
    const childMap = FIELD_MAP[nested.childMapKey] ?? {};

    // Chỉ rename field con khi field cha là object. Nếu cha là null thì $rename
    // sẽ báo lỗi "cannot use the part ... to traverse".
    const oldParentRenames: Record<string, string> = {};
    const newParentRenames: Record<string, string> = {};
    for (const [oldChild, newChild] of Object.entries(childMap)) {
      oldParentRenames[`${nested.oldParent}.${oldChild}`] = `${nested.oldParent}.${newChild}`;
      newParentRenames[`${nested.newParent}.${oldChild}`] = `${nested.newParent}.${newChild}`;
    }

    stages.push({
      name: `nested:${nested.oldParent}`,
      renames: oldParentRenames,
      filter: { [nested.oldParent]: { $type: 'object' } },
    });
    stages.push({
      name: `nested:${nested.newParent}`,
      renames: newParentRenames,
      filter: { [nested.newParent]: { $type: 'object' } },
    });
  }

  // Field cấp cao (cả field cha của nested) đổi sau cùng.
  stages.push({ name: 'top', renames: { ...(FIELD_MAP[collectionKey] ?? {}) } });
  return stages.filter((stage) => Object.keys(stage.renames).length > 0);
}

// H?m main: th?c hi?n nghi?p v? "main" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function main(): Promise<void> {
  await connectDb();
  const db = mongoose.connection.db;
  if (!db) throw new Error('Không lấy được kết nối MongoDB');

  const existing = new Set((await db.listCollections().toArray()).map((item) => item.name));

  for (const [oldCollection, newCollection] of Object.entries(OLD_TO_NEW_COLLECTION)) {
    const oldExists = existing.has(oldCollection);
    const newExists = existing.has(newCollection);

    if (!oldExists && !newExists) {
      console.log(`⏭️  Bỏ qua ${oldCollection}: không tồn tại`);
      continue;
    }
    if (oldExists && newExists) {
      throw new Error(`Cả ${oldCollection} và ${newCollection} đều tồn tại. Dừng để tránh ghi nhầm dữ liệu.`);
    }

    const source = oldExists ? oldCollection : newCollection;

    // $rename có thể làm index unique cũ thấy nhiều bản ghi null tạm thời → E11000.
    // Bỏ index không phải _id trước, sau migration sẽ tạo lại bằng syncIndexes.
    const collection = db.collection(source);
    for (const index of await collection.indexes()) {
      if (!index.name || index.name === '_id_') continue;
      await collection.dropIndex(index.name);
      console.log(`🗑️  Bỏ index ${source}.${index.name}`);
    }

    for (const stage of stagesFor(oldCollection)) {
      const result = await db.collection(source).updateMany(stage.filter ?? {}, { $rename: stage.renames });
      console.log(`✅ ${source} (${stage.name}): rename field trên ${result.modifiedCount}/${result.matchedCount} bản ghi`);
    }

    if (oldExists) {
      await db.collection(oldCollection).rename(newCollection);
      console.log(`✅ Collection ${oldCollection} → ${newCollection}`);
    } else {
      console.log(`⏭️  Collection ${newCollection} đã tồn tại, giữ nguyên`);
    }
  }

  console.log('Hoàn tất migration đổi tên sang tiếng Việt.');
}

main()
  .catch((error) => {
    console.error('Migration thất bại:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDb().catch(() => undefined);
  });
