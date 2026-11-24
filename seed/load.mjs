/*
 * load.mjs — load the synthetic fixtures into a Supabase project (idempotent upserts).
 *
 * NOTE: as of fc25749 the app reads from data/*.json and no longer touches
 * Supabase. This script is now a rollback tool. Use it to re-provision a
 * fresh Supabase project if you ever revert to the live-DB version.
 *
 * Reads target creds from .env.local:
 *   TARGET_SUPABASE_URL + TARGET_SUPABASE_SERVICE_ROLE_KEY   (preferred)
 * Falls back to SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY only with --force,
 * so you can't clobber the live project by accident.
 *
 * Run:  node seed/load.mjs            (loads into TARGET_* )
 *       node seed/load.mjs --force    (allow loading into the source project)
 */
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';

const FORCE = process.argv.includes('--force');
const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8').split('\n').filter(Boolean).map(l => {
    const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)];
  })
);

const url = env.TARGET_SUPABASE_URL || (FORCE ? env.SUPABASE_URL : null);
const key = env.TARGET_SUPABASE_SERVICE_ROLE_KEY || (FORCE ? env.SUPABASE_SERVICE_ROLE_KEY : null);
if (!url || !key) {
  console.error('No target. Set TARGET_SUPABASE_URL + TARGET_SUPABASE_SERVICE_ROLE_KEY in .env.local, or pass --force to use the source project.');
  process.exit(1);
}
if (!env.TARGET_SUPABASE_URL && url === env.SUPABASE_URL && !FORCE) {
  console.error('Refusing to write to the live source project without --force.');
  process.exit(1);
}

const sb = createClient(url, key);
const read = (f) => JSON.parse(readFileSync(`seed/${f}`, 'utf8'));

const main = async () => {
  const jobs = [
    ['feedback_records', read('feedback_records.json'), 'notion_id'],
    ['priority_clusters', read('priority_clusters.json'), 'display_order'],
    ['moderate_cascades', read('moderate_cascades.json'), 'id'],
  ];
  for (const [table, rows, conflict] of jobs) {
    if (!rows.length) { console.log(`${table}: 0 rows, skipped`); continue; }
    const { error } = await sb.from(table).upsert(rows, { onConflict: conflict, ignoreDuplicates: false });
    if (error) { console.error(`${table}: ${error.message}`); process.exit(1); }
    console.log(`${table}: upserted ${rows.length}`);
  }
  console.log(`Loaded into ${url}`);
};

main().catch(e => { console.error(e.message); process.exit(1); });
