// Removes every "TEST-" sow (added to check screens) and everything linked to
// it. Run from backend/:  node scripts/cleanup-test-sows.js
process.loadEnvFile(".env");
const { Pool } = require("pg");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

(async () => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(`SELECT id FROM sows WHERE tag_id LIKE 'TEST-%'`);
    const ids = rows.map((r) => r.id);
    if (ids.length > 0) {
      await client.query(`DELETE FROM notifications WHERE sow_id = ANY($1::text[])`, [ids]);
      await client.query(`DELETE FROM tasks WHERE sow_id = ANY($1::text[])`, [ids]);
      await client.query(`DELETE FROM vaccination_records WHERE sow_id = ANY($1::text[])`, [ids]);
      await client.query(`DELETE FROM pregnancy_checks WHERE sow_id = ANY($1::text[])`, [ids]);
      await client.query(
        `DELETE FROM health_assessment_activities WHERE health_assessment_id IN
           (SELECT id FROM health_assessments WHERE sow_id = ANY($1::text[]))`,
        [ids]
      );
      await client.query(`DELETE FROM health_assessments WHERE sow_id = ANY($1::text[])`, [ids]);
      await client.query(`DELETE FROM breedings WHERE sow_id = ANY($1::text[])`, [ids]);
      await client.query(`DELETE FROM sows WHERE id = ANY($1::text[])`, [ids]);
    }
    await client.query("COMMIT");
    console.log(`Removed ${ids.length} TEST- sow(s).`);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Nothing removed:", error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
})();
