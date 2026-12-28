require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const { Client } = require('pg');

function addMissingDefaults(existing, defaults) {
  if (Array.isArray(existing) && Array.isArray(defaults)) {
    for (let i = 0; i < Math.min(existing.length, defaults.length); i++) {
      addMissingDefaults(existing[i], defaults[i]);
    }
    return existing;
  }

  if (!existing || typeof existing !== 'object' || Array.isArray(existing) ||
      !defaults || typeof defaults !== 'object' || Array.isArray(defaults)) {
    return existing;
  }

  for (const [key, value] of Object.entries(defaults)) {
    if (!Object.prototype.hasOwnProperty.call(existing, key)) {
      existing[key] = value;
    } else if (value && typeof value === 'object') {
      addMissingDefaults(existing[key], value);
    }
  }
  return existing;
}

(async () => {
  const db = new Client({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionTimeoutMillis: 5000
  });

  try {
    await db.connect();

    for (const type of ['site', 'pages', 'programmes', 'news', 'staff', 'partners', 'reports']) {
      const file = path.join(__dirname, '..', 'public', 'data', `${type}.json`);
      const raw = await fs.readFile(file, 'utf8');

      const result = await db.query(
        'SELECT content_json FROM site_content WHERE content_type=$1',
        [type]
      );

      if (result.rows.length === 0) {
        await db.query(
          'INSERT INTO site_content (content_type,content_json,published) VALUES ($1,$2::jsonb,TRUE)',
          [type, raw]
        );
        console.log(`Seeded ${type}`);
      } else if (type === 'pages') {
        const existing = result.rows[0].content_json;
        const before = JSON.stringify(existing);
        const merged = addMissingDefaults(existing, JSON.parse(raw));

        if (JSON.stringify(merged) !== before) {
          await db.query(
            'UPDATE site_content SET content_json=$1::jsonb, updated_at=CURRENT_TIMESTAMP WHERE content_type=$2',
            [JSON.stringify(merged), type]
          );
          console.log('Added missing page defaults; preserved saved page edits.');
        } else {
          console.log('Preserved existing pages content.');
        }
      } else {
        console.log(`Preserved existing ${type}`);
      }
    }

    console.log('PostgreSQL content seed complete.');
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end().catch(() => {});
  }
})();
