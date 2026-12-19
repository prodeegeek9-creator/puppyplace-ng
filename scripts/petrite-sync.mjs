#!/usr/bin/env node
// Runs the weekly Petrite shop sync by hand (worker.js runs it every Monday).
//   SUPABASE_URL=… SUPABASE_SERVICE_KEY=… node scripts/petrite-sync.mjs
//   node scripts/petrite-sync.mjs --rows out.json   only write the rows to a file
import fs from 'node:fs';
import { fetchPetrite, buildRows, syncPetrite } from '../shop-petrite.js';

const i = process.argv.indexOf('--rows');
if (i > 0) {
  const rows = buildRows(await fetchPetrite());
  fs.writeFileSync(process.argv[i + 1], JSON.stringify(rows));
  console.log(`${rows.length} rows (${rows.filter((r) => r.active).length} on sale) written to ${process.argv[i + 1]}`);
} else {
  if (!process.env.SUPABASE_SERVICE_KEY) throw new Error('Set SUPABASE_SERVICE_KEY (and SUPABASE_URL).');
  console.log(await syncPetrite({ SUPABASE_URL: process.env.SUPABASE_URL || 'https://fsrkzhknqonpjjkjwqlw.supabase.co', SUPABASE_SERVICE_KEY: process.env.SUPABASE_SERVICE_KEY }));
}
