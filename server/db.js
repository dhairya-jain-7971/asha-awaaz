import { MongoClient } from 'mongodb';

export async function connect(uri, dbName = 'asha_awaaz') {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db(dbName);
  await db.collection('users').createIndex({ phone: 1 }, { unique: true });
  await db.collection('records').createIndex({ ashaId: 1, store: 1, id: 1 }, { unique: true });
  await db.collection('records').createIndex({ ashaId: 1, seq: 1 });
  await db.collection('notes').createIndex({ ashaId: 1, createdAt: -1 });
  return { client, db };
}

/** Monotonic counter, so a sync cursor never skips two writes made in the same millisecond. */
export async function nextSeq(db, n = 1) {
  const r = await db.collection('counters').findOneAndUpdate(
    { _id: 'records' }, { $inc: { value: n } }, { upsert: true, returnDocument: 'after' },
  );
  const doc = r && typeof r.value === 'object' && r.value ? r.value : r; // driver v5 wraps the doc, v6+ returns it
  return doc.value - n + 1; // first seq of the reserved block
}
