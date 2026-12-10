// Trader tables. drizzle/0001_traders.sql holds the same statements; the Worker also applies
// them itself (idempotently, once per isolate and database) so a deploy needs no manual migration.
const traderSchema = [
 "CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, google_sub TEXT NOT NULL UNIQUE, email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', avatar_url TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active', onboarded INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, last_login_at TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS user_sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL)",
 "CREATE INDEX IF NOT EXISTS user_sessions_user ON user_sessions(user_id)",
 "CREATE TABLE IF NOT EXISTS purchases (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, firm_id TEXT NOT NULL, firm_name TEXT NOT NULL, plan_name TEXT NOT NULL DEFAULT '', account_type TEXT NOT NULL DEFAULT 'instant', account_size REAL, quantity INTEGER NOT NULL DEFAULT 1, buyer_name TEXT NOT NULL, buyer_email TEXT NOT NULL, order_id TEXT NOT NULL DEFAULT '', account_login TEXT NOT NULL DEFAULT '', promo_code TEXT NOT NULL DEFAULT '', price REAL, currency TEXT NOT NULL DEFAULT 'USD', purchased_at TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', admin_note TEXT NOT NULL DEFAULT '', receipt_key TEXT NOT NULL DEFAULT '', receipt_type TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
 "CREATE INDEX IF NOT EXISTS purchases_user ON purchases(user_id, purchased_at)",
 "CREATE INDEX IF NOT EXISTS purchases_status ON purchases(status, created_at)",
 "CREATE TABLE IF NOT EXISTS tickets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, purchase_id TEXT, category TEXT NOT NULL, subject TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', priority TEXT NOT NULL DEFAULT 'normal', last_reply_by TEXT NOT NULL DEFAULT 'trader', user_unread INTEGER NOT NULL DEFAULT 0, admin_unread INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
 "CREATE INDEX IF NOT EXISTS tickets_user ON tickets(user_id, updated_at)",
 "CREATE INDEX IF NOT EXISTS tickets_status ON tickets(status, updated_at)",
 "CREATE TABLE IF NOT EXISTS ticket_messages (id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL, author_type TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL)",
 "CREATE INDEX IF NOT EXISTS ticket_messages_ticket ON ticket_messages(ticket_id, created_at)"
];
const schemaReady = new WeakMap();
function ensureSchema(env) {
 if (!schemaReady.has(env.DB)) {
  schemaReady.set(env.DB, env.DB.batch(traderSchema.map(sql => env.DB.prepare(sql))).catch(error => {
   schemaReady.delete(env.DB);
   throw error;
  }));
 }
 return schemaReady.get(env.DB);
}
