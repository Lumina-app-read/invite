// Atelier d'invitations — serveur Express + SQLite intégré à Node (node:sqlite)
// Chaque numéro de téléphone = un espace de travail séparé.
// Lancement : npm start  →  http://localhost:3000
'use strict';

const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const os = require('os');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT) || 3000;
// Dossier des données : volume persistant en production (Railway le fournit via
// RAILWAY_VOLUME_MOUNT_PATH ; DATA_DIR permet de le forcer, ex. sur Render), ./data en local.
const DATA_DIR = path.resolve(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const SESSION_DAYS = 365;
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Base de données (fichier SQLite léger : data/invitations.db)
// ---------------------------------------------------------------------------
const db = new DatabaseSync(path.join(DATA_DIR, 'invitations.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

// Migration depuis la première version (un seul espace partagé, sans comptes) :
// les anciennes tables n'avaient pas de compte associé, on repart de zéro.
const hasColumn = (table, col) => db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col);
const tableExists = t => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t);
if (tableExists('photos') && !hasColumn('photos', 'account_id')) {
  db.exec('DROP TABLE IF EXISTS photos; DROP TABLE IF EXISTS guests; DROP TABLE IF EXISTS settings;');
  for (const f of fs.readdirSync(UPLOAD_DIR)) fs.rmSync(path.join(UPLOAD_DIR, f), { force: true, recursive: true });
}

db.exec(`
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
  CREATE INDEX IF NOT EXISTS idx_guests_account ON guests(account_id);
`);
db.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();

// --- Accès aux données, toujours limité au compte connecté -------------------
const getSetting = (acc, key, fallback = null) => {
  const row = db.prepare('SELECT value FROM account_settings WHERE account_id = ? AND key = ?').get(acc, key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return fallback; }
};
const setSetting = (acc, key, value) => {
  db.prepare(`INSERT INTO account_settings (account_id, key, value) VALUES (?, ?, ?)
              ON CONFLICT(account_id, key) DO UPDATE SET value = excluded.value`)
    .run(acc, key, JSON.stringify(value));
};
const listPhotos = acc => db.prepare('SELECT * FROM photos WHERE account_id = ? ORDER BY position, id').all(acc)
  .map(p => ({ ...p, url: `/uploads/${p.file}` }));
const listGuests = acc => db.prepare('SELECT * FROM guests WHERE account_id = ? ORDER BY id DESC').all(acc);
const getGuest = (acc, id) => db.prepare('SELECT * FROM guests WHERE account_id = ? AND id = ?').get(acc, id);
const getPhoto = (acc, id) => db.prepare('SELECT * FROM photos WHERE account_id = ? AND id = ?').get(acc, id);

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
  const secure = req.secure ? '; Secure' : ''; // HTTPS en production (derrière le proxy de l'hébergeur)
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`);
}
function currentAccount(req) {
  const token = readCookie(req, COOKIE);
  if (!token) return null;
  return db.prepare(`SELECT a.* FROM sessions s JOIN accounts a ON a.id = s.account_id
                     WHERE s.token = ? AND s.expires_at > datetime('now')`).get(token) || null;
}
function requireAccount(req, res, next) {
  const acc = currentAccount(req);
  if (!acc) return res.status(401).json({ error: 'Connexion requise' });
  req.acc = acc.id;
  req.account = acc;
  next();
}

// ---------------------------------------------------------------------------
// Application
// ---------------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Railway / Render terminent le HTTPS devant l'application

// Vérification de santé pour l'hébergeur
app.get('/healthz', (_req, res) => {
  db.prepare('SELECT 1').get();
  res.json({ ok: true });
});
app.use(express.json({ limit: '1mb' }));

// Fichiers statiques : page, uploads (noms aléatoires), polices et librairies d'export
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '1d' }));
app.use('/fonts', express.static(path.join(__dirname, 'node_modules', '@fontsource'), { maxAge: '7d' }));
app.get('/vendor/modern-screenshot.js', (_req, res) =>
  res.sendFile(path.join(__dirname, 'node_modules', 'modern-screenshot', 'dist', 'index.js')));
app.get('/vendor/jspdf.js', (_req, res) =>
  res.sendFile(path.join(__dirname, 'node_modules', 'jspdf', 'dist', 'jspdf.umd.min.js')));

// --- Connexion par numéro ------------------------------------------------------
app.post('/api/login', (req, res) => {
  const phone = normalizePhone(req.body && req.body.phone);
  if (!phone) return res.status(400).json({ error: 'Numéro de téléphone invalide' });
  let acc = db.prepare('SELECT * FROM accounts WHERE phone = ?').get(phone);
  const isNew = !acc;
  if (isNew) {
    const info = db.prepare('INSERT INTO accounts (phone) VALUES (?)').run(phone);
    acc = { id: Number(info.lastInsertRowid), phone };
  }
  db.prepare("UPDATE accounts SET last_login = datetime('now') WHERE id = ?").run(acc.id);
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare(`INSERT INTO sessions (token, account_id, expires_at) VALUES (?, ?, datetime('now', '+${SESSION_DAYS} days'))`)
    .run(token, acc.id);
  setSessionCookie(req, res, token, SESSION_DAYS * 86400);
  res.json({ phone, isNew });
});

app.post('/api/logout', (req, res) => {
  const token = readCookie(req, COOKIE);
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  setSessionCookie(req, res, '', 0);
  res.json({ ok: true });
});

// Tout le reste de l'API exige un compte connecté
app.use('/api', requireAccount);

// --- État complet du compte ----------------------------------------------------
app.get('/api/state', (req, res) => {
  res.json({
    account: { phone: req.account.phone },
    event: getSetting(req.acc, 'event', null),
    template: getSetting(req.acc, 'template', 'chocolat'),
    photos: listPhotos(req.acc),
    guests: listGuests(req.acc),
  });
});

// --- Informations de l'événement -------------------------------------------
app.put('/api/event', (req, res) => {
  const event = req.body && req.body.event;
  if (!event || typeof event !== 'object') return res.status(400).json({ error: 'Données invalides' });
  setSetting(req.acc, 'event', event);
  res.json({ ok: true, savedAt: new Date().toISOString() });
});

app.put('/api/template', (req, res) => {
  const template = clean(req.body && req.body.template, 40);
  if (!template) return res.status(400).json({ error: 'Modèle invalide' });
  setSetting(req.acc, 'template', template);
  res.json({ ok: true });
});

// --- Photos (envoyées déjà redimensionnées en JPEG par le navigateur) ----------
app.post('/api/photos', express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '15mb' }), (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: 'Image manquante' });
  const count = db.prepare('SELECT COUNT(*) AS n FROM photos WHERE account_id = ?').get(req.acc).n;
  if (count >= 6) return res.status(400).json({ error: '6 photos maximum' });
  const ext = { 'image/png': 'png', 'image/webp': 'webp' }[req.headers['content-type']] || 'jpg';
  const file = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), req.body);
  const width = Number.parseInt(req.query.w, 10) || null;
  const height = Number.parseInt(req.query.h, 10) || null;
  const max = db.prepare('SELECT COALESCE(MAX(position), -1) AS m FROM photos WHERE account_id = ?').get(req.acc).m;
  const info = db.prepare('INSERT INTO photos (account_id, file, width, height, position) VALUES (?, ?, ?, ?, ?)')
    .run(req.acc, file, width, height, max + 1);
  res.json(listPhotos(req.acc).find(p => p.id === Number(info.lastInsertRowid)));
});

app.patch('/api/photos/:id', (req, res) => {
  const fx = Math.max(0, Math.min(100, Number(req.body.focus_x)));
  const fy = Math.max(0, Math.min(100, Number(req.body.focus_y)));
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return res.status(400).json({ error: 'Point invalide' });
  db.prepare('UPDATE photos SET focus_x = ?, focus_y = ? WHERE id = ? AND account_id = ?').run(fx, fy, req.params.id, req.acc);
  res.json({ ok: true });
});

app.put('/api/photos/order', (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
  const stmt = db.prepare('UPDATE photos SET position = ? WHERE id = ? AND account_id = ?');
  ids.forEach((id, i) => stmt.run(i, Number(id), req.acc));
  res.json(listPhotos(req.acc));
});

app.delete('/api/photos/:id', (req, res) => {
  const photo = getPhoto(req.acc, req.params.id);
  if (photo) {
    db.prepare('DELETE FROM photos WHERE id = ?').run(photo.id);
    fs.rm(path.join(UPLOAD_DIR, path.basename(photo.file)), { force: true }, () => {});
  }
  res.json({ ok: true });
});

// --- Invités -----------------------------------------------------------------
const insertGuest = (acc, g) => db.prepare(
  'INSERT INTO guests (account_id, civility, name, table_name, seats, phone) VALUES (?, ?, ?, ?, ?, ?)')
  .run(acc, g.civility, g.name, g.table_name, g.seats, g.phone);

app.post('/api/guests', (req, res) => {
  const g = normalizeGuest(req.body || {});
  if (!g.name) return res.status(400).json({ error: "Le nom de l'invité est obligatoire" });
  const info = insertGuest(req.acc, g);
  res.json(getGuest(req.acc, info.lastInsertRowid));
});

app.post('/api/guests/bulk', (req, res) => {
  const list = Array.isArray(req.body.guests) ? req.body.guests.slice(0, 1000) : [];
  let count = 0;
  for (const raw of list) {
    const g = normalizeGuest(raw);
    if (!g.name) continue;
    insertGuest(req.acc, g);
    count++;
  }
  res.json({ count, guests: listGuests(req.acc) });
});

app.put('/api/guests/:id', (req, res) => {
  const current = getGuest(req.acc, req.params.id);
  if (!current) return res.status(404).json({ error: 'Invité introuvable' });
  const g = normalizeGuest({ ...current, ...req.body });
  if (!g.name) return res.status(400).json({ error: "Le nom de l'invité est obligatoire" });
  const status = ['créée', 'partagée'].includes(req.body.status) ? req.body.status : current.status;
  db.prepare(`UPDATE guests SET civility = ?, name = ?, table_name = ?, seats = ?, phone = ?, status = ?,
              updated_at = datetime('now') WHERE id = ? AND account_id = ?`)
    .run(g.civility, g.name, g.table_name, g.seats, g.phone, status, current.id, req.acc);
  res.json(getGuest(req.acc, current.id));
});

app.delete('/api/guests/:id', (req, res) => {
  db.prepare('DELETE FROM guests WHERE id = ? AND account_id = ?').run(req.params.id, req.acc);
  res.json({ ok: true });
});

// --- Remise à zéro de l'espace du compte connecté -------------------------------
app.post('/api/reset', (req, res) => {
  for (const p of listPhotos(req.acc)) fs.rmSync(path.join(UPLOAD_DIR, path.basename(p.file)), { force: true });
  db.prepare('DELETE FROM photos WHERE account_id = ?').run(req.acc);
  db.prepare('DELETE FROM guests WHERE account_id = ?').run(req.acc);
  db.prepare('DELETE FROM account_settings WHERE account_id = ?').run(req.acc);
  res.json({ ok: true });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.type === 'entity.too.large' ? 'Fichier trop volumineux' : 'Erreur serveur' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  const lan = Object.values(os.networkInterfaces()).flat()
    .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:${PORT}`);
  console.log(`\n  Atelier d'invitations prêt :  http://localhost:${PORT}`);
  if (lan.length) console.log(`  Sur le réseau local :          ${lan.join('  ')}`);
  console.log(`  Données :                      ${DATA_DIR}`);
  console.log('');
});

// Arrêt propre lors d'un redéploiement : on ferme la base avant de quitter
function shutdown() {
  server.close(() => {
    try { db.close(); } catch { /* déjà fermée */ }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
