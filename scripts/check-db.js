require('dotenv').config();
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
    const result = await db.query(
      'SELECT version(), current_database() AS database_name, current_user AS database_user'
    );
    console.log('PostgreSQL connection successful:', result.rows[0]);
  } catch (error) {
    console.error('PostgreSQL connection failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end().catch(() => {});
  }
})();
