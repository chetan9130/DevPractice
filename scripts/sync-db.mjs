import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is not set in .env');
  process.exit(1);
}

const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
const sql = fs.readFileSync(schemaPath, 'utf8');

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false },
});

try {
  await client.connect();
  await client.query(sql);

  const { rows } = await client.query(`
    select table_name
    from information_schema.tables
    where table_schema = 'public'
      and table_name in ('profiles', 'challenge_progress', 'submissions', 'ai_audit_logs')
    order by table_name;
  `);

  console.log('Synced Supabase tables:', rows.map((r) => r.table_name).join(', '));
} catch (err) {
  console.error('Database sync failed:', err.message);
  process.exit(1);
} finally {
  await client.end();
}
