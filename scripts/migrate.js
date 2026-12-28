require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const { Client } = require('pg');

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
    const sql = await fs.readFile(
      path.join(__dirname, '..', 'database', 'schema.sql'),
      'utf8'
    );
    await db.query(sql);
    console.log('PostgreSQL migrations applied successfully.');
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end().catch(() => {});
  }
})();
