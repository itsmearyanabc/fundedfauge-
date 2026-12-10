// Minimal Cloudflare D1 + R2 stand-ins backed by Node's built-in SQLite, so tests run real SQL.
import {DatabaseSync} from 'node:sqlite';

const params = values => values.map(value => value === undefined ? null : typeof value === 'boolean' ? Number(value) : value);
const plain = row => row ? {...row} : null;

export function createD1() {
 const db = new DatabaseSync(':memory:');
 db.exec('CREATE TABLE catalog (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL)');
 const statement = (sql, values = []) => ({
  sql, values,
  bind: (...next) => statement(sql, next),
  first: async column => { const row = plain(db.prepare(sql).get(...params(values))); return column ? row?.[column] ?? null : row; },
  all: async () => ({results: db.prepare(sql).all(...params(values)).map(plain), success: true}),
  run: async () => { const result = db.prepare(sql).run(...params(values)); return {success: true, meta: {changes: Number(result.changes)}}; }
 });
 return {
  raw: db,
  prepare: sql => statement(sql),
  async batch(statements) {
   db.exec('BEGIN');
   try {
    const results = [];
    for (const s of statements) results.push(/^\s*(SELECT|.*RETURNING)/is.test(s.sql) ? await s.all() : await s.run());
    db.exec('COMMIT');
    return results;
   } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
 };
}

export function createR2() {
 const objects = new Map();
 return {
  objects,
  async put(key, bytes, options) { objects.set(key, {bytes: new Uint8Array(bytes), httpMetadata: options?.httpMetadata}); },
  async get(key) { const o = objects.get(key); return o ? {body: new Blob([o.bytes]).stream(), httpMetadata: o.httpMetadata, size: o.bytes.length} : null; },
  async delete(key) { objects.delete(key); }
 };
}
