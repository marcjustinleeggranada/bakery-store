// Where the shop's data and uploaded images live.
// - On your computer: data/store.json and the uploads/ folder.
// - Online (DATABASE_URL is set): a Postgres database, because hosting
//   services wipe local files whenever the server restarts.

const fs = require('fs');
const path = require('path');

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

function fileStorage({ dataFile, uploadDir }) {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.mkdirSync(uploadDir, { recursive: true });
  return {
    kind: 'files',
    async init() {},
    async loadDoc() {
      return fs.existsSync(dataFile) ? JSON.parse(fs.readFileSync(dataFile, 'utf8')) : null;
    },
    async saveDoc(doc) {
      const tmp = dataFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(doc, null, 2));
      fs.renameSync(tmp, dataFile);
    },
    async putImage(rel, buf) {
      const full = path.join(uploadDir, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, buf);
    },
    async getImage(rel) {
      const full = path.normalize(path.join(uploadDir, rel));
      if (!full.startsWith(uploadDir + path.sep) || !fs.existsSync(full)) return null;
      return { buf: fs.readFileSync(full), mime: MIME[path.extname(full).slice(1).toLowerCase()] || 'application/octet-stream' };
    },
  };
}

function pgStorage(url) {
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: url,
    ssl: process.env.PGSSL === 'require' ? { rejectUnauthorized: false } : false,
    max: 3,
  });
  let chain = Promise.resolve();
  return {
    kind: 'postgres',
    async init() {
      // The database can take a minute to become reachable (new database, or waking up), so keep trying.
      for (let attempt = 1; ; attempt++) {
        try { await pool.query('select 1'); break; }
        catch (e) {
          if (attempt >= 30) throw e;
          console.log(`Database not reachable yet (${e.code || e.message}), retrying in 5s…`);
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
      await pool.query('create table if not exists app_store (id int primary key, doc jsonb not null)');
      await pool.query('create table if not exists app_images (path text primary key, mime text not null, data bytea not null)');
    },
    async loadDoc() {
      const r = await pool.query('select doc from app_store where id = 1');
      return r.rows[0]?.doc || null;
    },
    // Writes are queued so they always land in order.
    saveDoc(doc) {
      const json = JSON.stringify(doc);
      chain = chain.then(() => pool.query(
        'insert into app_store (id, doc) values (1, $1) on conflict (id) do update set doc = excluded.doc', [json]));
      const p = chain;
      chain = chain.catch((e) => console.error('Saving failed:', e.message));
      return p;
    },
    async putImage(rel, buf) {
      const mime = MIME[path.extname(rel).slice(1).toLowerCase()] || 'application/octet-stream';
      await pool.query('insert into app_images (path, mime, data) values ($1, $2, $3) on conflict (path) do update set mime = excluded.mime, data = excluded.data', [rel, mime, buf]);
    },
    async getImage(rel) {
      const r = await pool.query('select mime, data from app_images where path = $1', [rel]);
      return r.rows[0] ? { buf: r.rows[0].data, mime: r.rows[0].mime } : null;
    },
  };
}

module.exports = function makeStorage(opts) {
  return process.env.DATABASE_URL ? pgStorage(process.env.DATABASE_URL) : fileStorage(opts);
};
