import 'dotenv/config';
import { Pool } from 'pg';

async function resetWorkspaces() {
  if (!process.argv.includes('--confirm')) {
    console.error('This clears every workspace and workspace membership in the configured database.');
    console.error('Run again with --confirm to proceed.');
    process.exitCode = 1;
    return;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required');
  }

  const pool = new Pool({ connectionString });
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const members = await client.query('DELETE FROM workspace_members');
      const workspaces = await client.query('DELETE FROM workspaces');
      await client.query('COMMIT');

      console.log(`Cleared ${members.rowCount ?? 0} workspace memberships and ${workspaces.rowCount ?? 0} workspaces.`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

resetWorkspaces().catch((error: unknown) => {
  console.error('Workspace reset failed:', error);
  process.exitCode = 1;
});
