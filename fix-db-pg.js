const { Client } = require('pg');

async function main() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL
  });

  try {
    await client.connect();
    console.log('Connected to DB');
    await client.query(`ALTER TABLE function_pipelines ADD COLUMN IF NOT EXISTS edges JSONB;`);
    console.log('Added edges column successfully');
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

main();
