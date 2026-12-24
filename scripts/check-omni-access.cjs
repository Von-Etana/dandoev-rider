// Read-only deployment check. No secrets, rows or migration history are changed.
const fs=require('node:fs');
const path=require('node:path');
const {Client}=require('pg');
async function main(){
 const blockers=[];
 const root=path.join(__dirname,'..','prisma','migrations');
 for(const name of fs.readdirSync(root)){
  const folder=path.join(root,name);
  if(fs.statSync(folder).isDirectory()&&!fs.existsSync(path.join(folder,'migration.sql')))blockers.push(`Migration folder has no SQL file: ${name}`);
 }
 const client=new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:10000});
 try{
  await client.connect();
  const columns=await client.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('vehicle_assets','vehicle_telemetry')");
  const found=new Set(columns.rows.map(row=>`${row.table_name}.${row.column_name}`));
  for(const column of ['vehicle_assets.accessCapabilities','vehicle_assets.panelButtonState','vehicle_assets.panelButtonConfirmedAt','vehicle_telemetry.speedKmh','vehicle_telemetry.source'])if(!found.has(column))blockers.push(`Missing database column: ${column}`);
  const duplicates=await client.query(`SELECT COUNT(*)::int AS count FROM (SELECT "assetId" FROM "vehicle_commands" WHERE "status" IN ('requested','queued','dispatched','acknowledged') GROUP BY "assetId" HAVING COUNT(*)>1) duplicates`);
  if(duplicates.rows[0].count)blockers.push('Multiple pending commands exist for a bike. Resolve them before deploying the unique index.');
  const index=await client.query("SELECT indexname FROM pg_indexes WHERE schemaname='public' AND indexname='vehicle_commands_one_pending_per_asset'");
  if(!index.rowCount)blockers.push('Pending-command uniqueness index is not deployed');
  const assets=await client.query('SELECT COUNT(*)::int AS count FROM vehicle_assets');
  console.log(`Registered Ride bikes: ${assets.rows[0].count}`);
  if(!assets.rows[0].count)blockers.push('No Ride test bike registered');
 }catch(error){blockers.push(`Database check failed (${error.code||'connection error'})`)}finally{await client.end()}
 if(!process.env.OMNI_INGEST_SECRET||process.env.OMNI_INGEST_SECRET.length<32)blockers.push('OMNI ingest signing secret is not configured');
 for(const flag of ['OMNI_REMOTE_UNLOCK_ENABLED','OMNI_REMOTE_LOCK_ENABLED','OMNI_PANEL_BUTTON_ENABLED'])console.log(`${flag} ${process.env[flag]==='true'?'enabled':'disabled'}`);
 for(const blocker of blockers)console.log(`BLOCKED ${blocker}`);
 if(!blockers.length)console.log('Deployment prerequisites present. Physical OMNI validation is still required.');
 process.exitCode=blockers.length?1:0;
}
main().catch(()=>{console.error('Readiness check failed');process.exitCode=1});
