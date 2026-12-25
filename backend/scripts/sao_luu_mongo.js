/* Backup toàn bộ DB về JSON/EJSON trước khi đổi tên collection/field. */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { EJSON } = require('bson');

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medreminder';
const dbName = process.env.MONGODB_DB || 'medreminder';
const outDir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(__dirname, '..', 'backups', `medreminder-${new Date().toISOString().replace(/[:.]/g, '-')}`);

// H?m redact: th?c hi?n nghi?p v? "redact" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
function redact(value) {
  return value.replace(/\/\/[^@]+@/, '//***:***@');
}

// H?m main: th?c hi?n nghi?p v? "main" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  await mongoose.connect(uri, { dbName });
  const db = mongoose.connection.db;
  const infos = await db.listCollections().toArray();
  const summary = [];

  for (const info of infos) {
    const docs = await db.collection(info.name).find({}).toArray();
    const file = path.join(outDir, `${info.name}.json`);
    fs.writeFileSync(file, EJSON.stringify(docs, null, 2), 'utf8');
    summary.push({ collection: info.name, documents: docs.length, file: path.basename(file) });
  }

  fs.writeFileSync(
    path.join(outDir, 'meta.json'),
    EJSON.stringify({ createdAt: new Date(), uri: redact(uri), dbName, collections: summary }, null, 2),
    'utf8',
  );

  await mongoose.disconnect();
  console.log(`Backup xong: ${outDir}`);
  for (const item of summary) console.log(`  ${item.collection}: ${item.documents} bản ghi`);
}

main().catch(async (err) => {
  console.error('Backup thất bại:', err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
