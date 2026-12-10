// Atelier d'invitations — serveur Express
// Chaque numéro de téléphone = un espace de travail séparé.
//
// Stockage :
//   - En ligne (Vercel)  : base Turso (libSQL) + photos sur Vercel Blob
//   - En local           : fichier SQLite data/invitations.db + photos dans data/uploads
//
// Variables d'environnement (en ligne) :
//   TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, BLOB_READ_WRITE_TOKEN
//
// Lancement local : npm start → http://localhost:3000
'use strict';

const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const os = require('os');
const { createClient } = require('@libsql/client');

const PORT = Number(process.env.PORT) || 3000;
const ON_VERCEL = !!process.env.VERCEL;
const SESSION_DAYS = 365;
const MAX_PHOTOS = 6;

const DB_URL = process.env.TURSO_DATABASE_URL || process.env.LIBSQL_URL || '';
const DB_TOKEN = process.env.TURSO_AUTH_TOKEN || process.env.LIBSQL_AUTH_TOKEN || undefined;
const USE_BLOB = !!process.env.BLOB_READ_WRITE_TOKEN;

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

// ---------------------------------------------------------------------------
// Base de données (libSQL : Turso en ligne, fichier SQLite en local)
// ---------------------------------------------------------------------------
let db = null;
let configError = null;
if (DB_URL) {
  db = createClient({ url: DB_URL, authToken: DB_TOKEN });
} else if (ON_VERCEL) {
  configError = 'Base de données non configurée : ajoutez TURSO_DATABASE_URL et TURSO_AUTH_TOKEN dans Vercel.';
} else {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  db = createClient({ url: `file:${path.join(DATA_DIR, 'invitations.db').replace(/\\/g, '/')}` });
}

// Résultat libSQL → objets simples
const rowsOf = rs => rs.rows.map(r => Object.fromEntries(rs.columns.map((c, i) => [c, r[i]])));
const all = async (sql, ...args) => rowsOf(await db.execute({ sql, args }));
const one = async (sql, ...args) => (await all(sql, ...args))[0];
const run = (sql, ...args) => db.execute({ sql, args });

async function migrate() {
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS accounts (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      phone      TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token      TEXT PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS account_settings (
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      key        TEXT NOT NULL,
      value      TEXT NOT NULL,
      PRIMARY KEY (account_id, key)
    );
    CREATE TABLE IF NOT EXISTS photos (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      file       TEXT NOT NULL,
      width      INTEGER,
      height     INTEGER,
      focus_x    REAL NOT NULL DEFAULT 50,
      focus_y    REAL NOT NULL DEFAULT 30,
      position   INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS guests (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      civility   TEXT NOT NULL DEFAULT 'Couple',
      name       TEXT NOT NULL,
      table_name TEXT,
      seats      INTEGER,
      phone      TEXT,
      status     TEXT NOT NULL DEFAULT 'créée',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_photos_account ON photos(account_id);
    CREATE INDEX IF NOT EXISTS idx_photos_file ON photos(file);
    CREATE INDEX IF NOT EXISTS idx_guests_account ON guests(account_id);
  `);
  // Adresse de la photo sur Vercel Blob (colonne ajoutée après la première version)
  const cols = await all('PRAGMA table_info(photos)');
  if (!cols.some(c => c.name === 'blob_url')) await run('ALTER TABLE photos ADD COLUMN blob_url TEXT');
  await run("DELETE FROM sessions WHERE expires_at < datetime('now')");
}
// Une seule migration par démarrage (ou démarrage à froid sur Vercel)
const ready = db ? migrate().catch(err => { configError = `Base de données injoignable : ${err.message}`; console.error(err); }) : Promise.resolve();

// --- Accès aux données, toujours limité au compte connecté -------------------
async function getSetting(acc, key, fallback = null) {
  const row = await one('SELECT value FROM account_settings WHERE account_id = ? AND key = ?', acc, key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return fallback; }
}
const setSetting = (acc, key, value) => run(
  `INSERT INTO account_settings (account_id, key, value) VALUES (?, ?, ?)
   ON CONFLICT(account_id, key) DO UPDATE SET value = excluded.value`, acc, key, JSON.stringify(value));

const publicPhoto = p => {
  const { blob_url, account_id, ...rest } = p; // l'adresse de stockage reste côté serveur
  return { ...rest, url: `/uploads/${p.file}` };
};
const listPhotos = async acc => (await all('SELECT * FROM photos WHERE account_id = ? ORDER BY position, id', acc)).map(publicPhoto);
const listGuests = acc => all('SELECT * FROM guests WHERE account_id = ? ORDER BY id DESC', acc);
const getGuest = (acc, id) => one('SELECT * FROM guests WHERE account_id = ? AND id = ?', acc, id);
const getPhoto = (acc, id) => one('SELECT * FROM photos WHERE account_id = ? AND id = ?', acc, id);

// --- Stockage des photos (Vercel Blob en ligne, disque en local) ----------------
let blobModule = null;
const blob = async () => (blobModule ||= await import('@vercel/blob'));

async function storePhoto(file, buffer, contentType) {
  if (USE_BLOB) {
    const { put } = await blob();
    const res = await put(`photos/${file}`, buffer, { access: 'public', contentType, addRandomSuffix: false });
    return res.url;
  }
  if (ON_VERCEL) throw Object.assign(new Error('Stockage des photos non configuré : activez Vercel Blob sur le projet.'), { status: 503 });
  fs.writeFileSync(path.join(UPLOAD_DIR, file), buffer);
  return null;
}
async function removePhotos(photos) {
  if (!photos.length) return;
  const urls = photos.map(p => p.blob_url).filter(Boolean);
  if (urls.length && USE_BLOB) {
    const { del } = await blob();
    await del(urls).catch(err => console.error('Suppression Blob :', err.message));
  }
  for (const p of photos) if (!p.blob_url) fs.rm(path.join(UPLOAD_DIR, path.basename(p.file)), { force: true }, () => {});
}

const CIVILITIES = ['Mr', 'Mme', 'Mlle', 'Couple', 'Famille', 'Dr', 'Pasteur', 'Autre'];
const clean = (v, max = 200) => (v == null ? null : String(v).trim().slice(0, max) || null);
function normalizeGuest(b) {
  const civility = CIVILITIES.includes(b.civility) ? b.civility : 'Couple';
  const seats = Number.parseInt(b.seats, 10);
  return {
    civility,
    name: clean(b.name, 120),
    table_name: clean(b.table_name, 60),
    seats: Number.isFinite(seats) && seats > 0 ? Math.min(seats, 50) : null,
    phone: clean(b.phone, 30),
  };
}

// Numéro → forme internationale en chiffres (0… local = RDC, +243)
function normalizePhone(raw) {
  const s = String(raw || '').trim();
  let d = s.replace(/\D/g, '');
  if (!s.startsWith('+')) {
    if (d.startsWith('00')) d = d.slice(2);
    else if (d.startsWith('0')) d = `243${d.slice(1)}`;
  }
  return d.length >= 8 && d.length <= 15 ? d : null;
}

// --- Sessions (cookie httpOnly) ------------------------------------------------
const COOKIE = 'atelier_sid';
function readCookie(req, name) {
  const m = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(`${name}=`));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}
function setSessionCookie(req, res, token, maxAgeSec) {
  const secure = req.secure ? '; Secure' : ''; // HTTPS en production
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`);
}
async function currentAccount(req) {
  const token = readCookie(req, COOKIE);
  if (!token) return null;
  return (await one(`SELECT a.* FROM sessions s JOIN accounts a ON a.id = s.account_id
                     WHERE s.token = ? AND s.expires_at > datetime('now')`, token)) || null;
}

// Les erreurs des routes async remontent au gestionnaire d'erreurs
const h = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---------------------------------------------------------------------------
// Application
// ---------------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // l'hébergeur termine le HTTPS devant l'application

// Fichiers statiques (en ligne, Vercel les sert directement depuis public/)
app.use(express.static(path.join(__dirname, 'public')));

// Base prête (et configurée) avant toute requête dynamique
app.use(h(async (req, res, next) => {
  await ready;
  if (configError) return res.status(503).json({ error: configError });
  next();
}));

app.get('/healthz', h(async (_req, res) => {
  await run('SELECT 1');
  res.json({ ok: true, storage: USE_BLOB ? 'blob' : 'disk', database: DB_URL ? 'turso' : 'file' });
}));

// Photos : servies depuis notre propre domaine (nécessaire pour l'export image/PDF)
app.get('/uploads/:file', h(async (req, res) => {
  const file = path.basename(req.params.file);
  const photo = await one('SELECT blob_url FROM photos WHERE file = ?', file);
  if (photo && photo.blob_url) {
    const r = await fetch(photo.blob_url);
    if (!r.ok) return res.sendStatus(404);
    res.set('Content-Type', r.headers.get('content-type') || 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    return res.send(Buffer.from(await r.arrayBuffer()));
  }
  if (!ON_VERCEL) {
    const p = path.join(UPLOAD_DIR, file);
    if (fs.existsSync(p)) return res.sendFile(p, { maxAge: '365d', immutable: true });
  }
  res.sendStatus(404);
}));

app.use('/api', express.json({ limit: '1mb' }));

// --- Connexion par numéro ------------------------------------------------------
app.post('/api/login', h(async (req, res) => {
  const phone = normalizePhone(req.body && req.body.phone);
  if (!phone) return res.status(400).json({ error: 'Numéro de téléphone invalide' });
  await run('INSERT INTO accounts (phone) VALUES (?) ON CONFLICT(phone) DO NOTHING', phone);
  const acc = await one('SELECT * FROM accounts WHERE phone = ?', phone);
  await run("UPDATE accounts SET last_login = datetime('now') WHERE id = ?", acc.id);
  const token = crypto.randomBytes(24).toString('hex');
  await run(`INSERT INTO sessions (token, account_id, expires_at) VALUES (?, ?, datetime('now', '+${SESSION_DAYS} days'))`, token, acc.id);
  setSessionCookie(req, res, token, SESSION_DAYS * 86400);
  res.json({ phone });
}));

app.post('/api/logout', h(async (req, res) => {
  const token = readCookie(req, COOKIE);
  if (token) await run('DELETE FROM sessions WHERE token = ?', token);
  setSessionCookie(req, res, '', 0);
  res.json({ ok: true });
}));

// Tout le reste de l'API exige un compte connecté
app.use('/api', h(async (req, res, next) => {
  const acc = await currentAccount(req);
  if (!acc) return res.status(401).json({ error: 'Connexion requise' });
  req.acc = acc.id;
  req.account = acc;
  next();
}));

// --- État complet du compte ----------------------------------------------------
app.get('/api/state', h(async (req, res) => {
  const [event, template, photos, guests] = await Promise.all([
    getSetting(req.acc, 'event', null),
    getSetting(req.acc, 'template', 'chocolat'),
    listPhotos(req.acc),
    listGuests(req.acc),
  ]);
  res.json({ account: { phone: req.account.phone }, event, template, photos, guests });
}));

// --- Informations de l'événement -------------------------------------------
app.put('/api/event', h(async (req, res) => {
  const event = req.body && req.body.event;
  if (!event || typeof event !== 'object') return res.status(400).json({ error: 'Données invalides' });
  await setSetting(req.acc, 'event', event);
  res.json({ ok: true, savedAt: new Date().toISOString() });
}));

app.put('/api/template', h(async (req, res) => {
  const template = clean(req.body && req.body.template, 40);
  if (!template) return res.status(400).json({ error: 'Modèle invalide' });
  await setSetting(req.acc, 'template', template);
  res.json({ ok: true });
}));

// --- Photos (envoyées déjà redimensionnées en JPEG par le navigateur) ----------
app.post('/api/photos', express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '4mb' }), h(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: 'Image manquante' });
  const { n } = await one('SELECT COUNT(*) AS n FROM photos WHERE account_id = ?', req.acc);
  if (n >= MAX_PHOTOS) return res.status(400).json({ error: `${MAX_PHOTOS} photos maximum` });
  const type = req.headers['content-type'];
  const ext = { 'image/png': 'png', 'image/webp': 'webp' }[type] || 'jpg';
  const file = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  const blobUrl = await storePhoto(file, req.body, type);
  const width = Number.parseInt(req.query.w, 10) || null;
  const height = Number.parseInt(req.query.h, 10) || null;
  const { m } = await one('SELECT COALESCE(MAX(position), -1) AS m FROM photos WHERE account_id = ?', req.acc);
  const info = await run('INSERT INTO photos (account_id, file, blob_url, width, height, position) VALUES (?, ?, ?, ?, ?, ?)',
    req.acc, file, blobUrl, width, height, m + 1);
  res.json(publicPhoto(await getPhoto(req.acc, Number(info.lastInsertRowid))));
}));

app.patch('/api/photos/:id', h(async (req, res) => {
  const fx = Math.max(0, Math.min(100, Number(req.body.focus_x)));
  const fy = Math.max(0, Math.min(100, Number(req.body.focus_y)));
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return res.status(400).json({ error: 'Point invalide' });
  await run('UPDATE photos SET focus_x = ?, focus_y = ? WHERE id = ? AND account_id = ?', fx, fy, Number(req.params.id), req.acc);
  res.json({ ok: true });
}));

app.put('/api/photos/order', h(async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
  await db.batch(ids.map((id, i) => ({
    sql: 'UPDATE photos SET position = ? WHERE id = ? AND account_id = ?', args: [i, Number(id), req.acc],
  })), 'write');
  res.json(await listPhotos(req.acc));
}));

app.delete('/api/photos/:id', h(async (req, res) => {
  const photo = await getPhoto(req.acc, Number(req.params.id));
  if (photo) {
    await run('DELETE FROM photos WHERE id = ?', photo.id);
    await removePhotos([photo]);
  }
  res.json({ ok: true });
}));

// --- Invités -----------------------------------------------------------------
const insertGuestStmt = (acc, g) => ({
  sql: 'INSERT INTO guests (account_id, civility, name, table_name, seats, phone) VALUES (?, ?, ?, ?, ?, ?)',
  args: [acc, g.civility, g.name, g.table_name, g.seats, g.phone],
});

app.post('/api/guests', h(async (req, res) => {
  const g = normalizeGuest(req.body || {});
  if (!g.name) return res.status(400).json({ error: "Le nom de l'invité est obligatoire" });
  const info = await db.execute(insertGuestStmt(req.acc, g));
  res.json(await getGuest(req.acc, Number(info.lastInsertRowid)));
}));

app.post('/api/guests/bulk', h(async (req, res) => {
  const list = Array.isArray(req.body.guests) ? req.body.guests.slice(0, 1000) : [];
  const valid = list.map(normalizeGuest).filter(g => g.name);
  if (valid.length) await db.batch(valid.map(g => insertGuestStmt(req.acc, g)), 'write');
  res.json({ count: valid.length, guests: await listGuests(req.acc) });
}));

app.put('/api/guests/:id', h(async (req, res) => {
  const current = await getGuest(req.acc, Number(req.params.id));
  if (!current) return res.status(404).json({ error: 'Invité introuvable' });
  const g = normalizeGuest({ ...current, ...req.body });
  if (!g.name) return res.status(400).json({ error: "Le nom de l'invité est obligatoire" });
  const status = ['créée', 'partagée'].includes(req.body.status) ? req.body.status : current.status;
  await run(`UPDATE guests SET civility = ?, name = ?, table_name = ?, seats = ?, phone = ?, status = ?,
             updated_at = datetime('now') WHERE id = ? AND account_id = ?`,
    g.civility, g.name, g.table_name, g.seats, g.phone, status, current.id, req.acc);
  res.json(await getGuest(req.acc, current.id));
}));

app.delete('/api/guests/:id', h(async (req, res) => {
  await run('DELETE FROM guests WHERE id = ? AND account_id = ?', Number(req.params.id), req.acc);
  res.json({ ok: true });
}));

// --- Remise à zéro de l'espace du compte connecté -------------------------------
app.post('/api/reset', h(async (req, res) => {
  const photos = await all('SELECT * FROM photos WHERE account_id = ?', req.acc);
  await db.batch([
    { sql: 'DELETE FROM photos WHERE account_id = ?', args: [req.acc] },
    { sql: 'DELETE FROM guests WHERE account_id = ?', args: [req.acc] },
    { sql: 'DELETE FROM account_settings WHERE account_id = ?', args: [req.acc] },
  ], 'write');
  await removePhotos(photos);
  res.json({ ok: true });
}));

app.use((err, _req, res, _next) => {
  console.error(err);
  const msg = err.type === 'entity.too.large' ? 'Fichier trop volumineux'
    : err.status === 503 ? err.message : 'Erreur serveur';
  res.status(err.status || 500).json({ error: msg });
});

module.exports = app;

// Démarrage local (sur Vercel, la plateforme appelle directement l'application exportée)
if (require.main === module && !ON_VERCEL) {
  const server = app.listen(PORT, '0.0.0.0', () => {
    const lan = Object.values(os.networkInterfaces()).flat()
      .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:${PORT}`);
    console.log(`\n  Atelier d'invitations prêt :  http://localhost:${PORT}`);
    if (lan.length) console.log(`  Sur le réseau local :          ${lan.join('  ')}`);
    console.log(`  Base : ${DB_URL ? 'Turso' : path.join(DATA_DIR, 'invitations.db')} · Photos : ${USE_BLOB ? 'Vercel Blob' : UPLOAD_DIR}\n`);
  });
  const shutdown = () => {
    server.close(() => { try { db && db.close(); } catch { /* déjà fermée */ } process.exit(0); });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
