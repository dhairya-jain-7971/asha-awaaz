// Puts sample village data (patients, children, visits, medicine stock) on the server for one ASHA,
// so a phone that signs in as that ASHA pulls it. Safe to run again: it refreshes the dates.
// Run: npm run server:seed-data   (uses MONGODB_URI / MONGODB_DB; ASHA_ID defaults to the demo ASHA)
import { connect, nextSeq } from './db.js';
import { DEMO, seedUsers } from './seedUsers.js';
import { buildSeed } from '../src/data/seed.js';

export async function seedData(db, ashaId = DEMO.asha._id, today = new Date()) {
  const seed = buildSeed(today);
  const rows = [
    ...seed.patients.map((r) => ['patients', r]),
    ...seed.children.map((r) => ['children', r]),
    ...seed.visits.map((r) => ['visits', r]),
    ['meta', { id: 'stock', items: seed.stock }],
  ];
  const first = await nextSeq(db, rows.length);
  const at = Date.now();
  let i = 0;
  for (const [store, rec] of rows) {
    const { synced, ...data } = rec;
    await db.collection('records').updateOne(
      { ashaId, store, id: rec.id },
      { $set: { data, updatedAt: at, deleted: false, seq: first + i++ } },
      { upsert: true },
    );
  }
  return rows.length;
}

if (process.argv[1]?.endsWith('seedData.js')) {
  const { MONGODB_URI = 'mongodb://127.0.0.1:27017', MONGODB_DB = 'asha_awaaz', ASHA_ID } = process.env;
  const { client, db } = await connect(MONGODB_URI, MONGODB_DB);
  await seedUsers(db); // the demo ASHA + ANM (A1 and ANM1), created if missing
  const ashaId = ASHA_ID || DEMO.asha._id;
  const n = await seedData(db, ashaId);
  console.log(`Seeded ${n} records for ${ashaId}.\n  ASHA  ${DEMO.asha.phone}  PIN ${DEMO.asha.pin}\n  ANM   ${DEMO.anm.phone}  PIN ${DEMO.anm.pin}`);
  await client.close();
}
