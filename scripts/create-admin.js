require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcryptjs');
const { Client } = require('pg');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const ask = q => new Promise(resolve => rl.question(q, resolve));

function askHiddenTTY(question) {
  return new Promise(resolve => {
    const stdin = process.stdin;
    let value = '';
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();

    const onData = key => {
      const s = key.toString();

      if (s === '\u0003') {
        process.stdout.write('\n');
        stdin.setRawMode(false);
        stdin.pause();
        stdin.off('data', onData);
        process.exit(130);
      }

      if (s === '\r' || s === '\n') {
        process.stdout.write('\n');
        stdin.setRawMode(false);
        stdin.pause();
        stdin.off('data', onData);
        resolve(value);
        return;
      }

      if (s === '\u007f' || s === '\b') {
        value = value.slice(0, -1);
        process.stdout.write('\b \b');
        return;
      }

      if (s >= ' ' && s <= '~') {
        value += s;
        process.stdout.write('*');
      }
    };

    stdin.on('data', onData);
  });
}

(async () => {
  let db;

  try {
    const email = (await ask('Administrator email: ')).trim().toLowerCase();
    const name = (await ask('Administrator display name: ')).trim() || 'GLOFORD Administrator';

    let password;
    if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
      rl.close();
      password = await askHiddenTTY('Administrator password (minimum 12 characters): ');
    } else {
      password = await ask('Administrator password (minimum 12 characters): ');
    }

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      throw new Error('Enter a valid email address.');
    }

    if (password.length < 12) {
      throw new Error('Password must be at least 12 characters.');
    }

    db = new Client({
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      connectionTimeoutMillis: 5000
    });

    await db.connect();
    const hash = await bcrypt.hash(password, 12);

    await db.query(
      `INSERT INTO admins (email,password_hash,display_name)
       VALUES ($1,$2,$3)
       ON CONFLICT (email)
       DO UPDATE SET
         password_hash=EXCLUDED.password_hash,
         display_name=EXCLUDED.display_name,
         is_active=TRUE,
         updated_at=CURRENT_TIMESTAMP`,
      [email, hash, name]
    );

    console.log(`Administrator account created/updated: ${email}`);
  } catch (error) {
    console.error(`Could not create administrator: ${error.message}`);
    process.exitCode = 1;
  } finally {
    if (db) await db.end().catch(() => {});
    rl.close();
  }
})();
