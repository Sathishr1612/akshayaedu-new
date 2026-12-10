// Extracts tables, columns, primary keys, foreign keys, RLS policies and functions from supabase/migrations/*.sql
// (single source of truth for docs/TECHNICAL_DOCUMENTATION.md and the ERD). Usage: node scripts/docs/schema-facts.mjs > facts.json
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase', 'migrations');
const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
const tables = {};
const re = /create table public\.(\w+) \(([\s\S]*?)\n\);/g; let m;
while ((m = re.exec(sql))) {
  const [, name, body] = m; const cols = [], fks = [], pk = [];
  for (const raw of body.split('\n')) {
    const l = raw.trim().replace(/,$/, ''); if (!l || l.startsWith('--')) continue;
    const pkm = l.match(/^primary key \(([^)]+)\)/); if (pkm) { pk.push(...pkm[1].split(',').map((s) => s.trim())); continue; }
    if (/^(unique|check|constraint|exclude)\b/.test(l)) continue;
    const cm = l.match(/^(\w+)\s+([\w.()]+)/); if (!cm) continue;
    cols.push(cm[1]); if (/primary key/.test(l)) pk.push(cm[1]);
    const rm = l.match(/references (?:public\.)?(\w+)\((\w+)\)/); if (rm) fks.push({ col: cm[1], table: rm[1], ref: rm[2] });
  }
  tables[name] = { columns: cols.length, pk, fks };
}
const policies = {}; for (const p of sql.matchAll(/create policy (\w+) on (?:public\.)?(\w+) for (\w+)/g)) (policies[p[2]] ??= []).push(`${p[1]}:${p[3]}`);
const rls = [...sql.matchAll(/alter table public\.(\w+)\s+enable row level security/g)].map((x) => x[1]);
const funcs = [...sql.matchAll(/create function public\.(\w+)\(/g)].map((x) => x[1]);
const definer = [...sql.matchAll(/create function public\.(\w+)\([\s\S]*?\bsecurity definer\b/g)].length;
const triggers = [...sql.matchAll(/create trigger (\w+)/g)].map((x) => x[1]);
const enums = [...sql.matchAll(/create type public\.(\w+) as enum \(([^)]*)\)/g)].map((x) => ({ name: x[1], values: x[2].replace(/'/g, '').split(',').map((s) => s.trim()) }));
console.log(JSON.stringify({ tableCount: Object.keys(tables).length, tables, rlsEnabled: rls, rlsCount: rls.length, policyCount: Object.values(policies).flat().length, policies, functions: funcs, functionCount: funcs.length, triggerCount: triggers.length, enums, sqlLines: sql.split('\n').length }, null, 1));
