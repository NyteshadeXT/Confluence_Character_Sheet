import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const manifest = JSON.parse(read('neon/rpc-contract.json'));
const api = read('confluence-api.js');
const baseFunctions = read('neon/03_neon_application_functions.sql') + '\n' + read('neon/02_neon_identity_and_security.sql');
const basePermissions = read('neon/05_neon_rpc_permissions.sql');
const baseCheck = read('neon/06_neon_rpc_contract_check.sql');
const equipmentMigrations = fs.readdirSync(path.join(root, 'neon'))
  .filter(name => /^\d{2}_.*\.sql$/.test(name) && Number(name.slice(0, 2)) >= 18 && Number(name.slice(0, 2)) <= 41)
  .map(name => read('neon/' + name)).join('\n');
const equipmentCheck = read('neon/42_equipment_rpc_contract_check.sql');

function sortedUnique(values) { return [...new Set(values)].sort(); }
function diff(a, b) { const bs = new Set(b); return a.filter(x => !bs.has(x)); }
function fail(message, details = []) {
  console.error(`FAIL: ${message}`);
  for (const detail of details) console.error(`  - ${detail}`);
  process.exitCode = 1;
}

const names = [...manifest.browserRpcNames, ...manifest.equipmentRpcNames];
const expected = sortedUnique(names);
if (expected.length !== names.length) fail('rpc-contract.json contains duplicate browser RPC names.');

const allowlistMatch = api.match(/const rpcNames\s*=\s*\[([\s\S]*?)\];/);
if (!allowlistMatch) {
  fail('Could not locate confluence-api.js rpcNames allowlist.');
} else {
  const actual = sortedUnique([...allowlistMatch[1].matchAll(/['"]([a-z0-9_]+)['"]/g)].map(m => m[1]));
  const missing = diff(expected, actual);
  const extra = diff(actual, expected);
  if (missing.length || extra.length) fail('Browser RPC allowlist does not match rpc-contract.json.', [
    ...missing.map(x => `missing from facade: ${x}`),
    ...extra.map(x => `unexpected in facade: ${x}`)
  ]);
}

function validatePackage(names, definitions, permissions, contractCheck) {
  const defined = sortedUnique([...definitions.matchAll(/create\s+(?:or\s+replace\s+)?function\s+public\.([a-z0-9_]+)\s*\(/gi)].map(m => m[1]));
  const missingDefinitions = diff(names, defined);
  if (missingDefinitions.length) fail('Browser RPCs are missing canonical SQL definitions.', missingDefinitions);
  const grants = [...permissions.matchAll(/grant\s+execute\s+on\s+function\s+([^;]*?)\s+to\s+authenticated\b/gi)].map(match => match[1]).join('\n');
  for (const name of names) {
    if (!new RegExp(`public\\.${name}\\s*\\(`, 'i').test(grants)) fail(`No authenticated execute grant found for ${name}.`);
    if (!contractCheck.includes(`'${name}'`)) fail(`Contract check does not mention ${name}.`);
  }
}
validatePackage(manifest.browserRpcNames, baseFunctions, basePermissions, baseCheck);
validatePackage(manifest.equipmentRpcNames, equipmentMigrations, equipmentMigrations, equipmentCheck);

const forbidden = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(?:js|html)$/.test(entry.name)) {
      const rel = path.relative(root, full).replaceAll('\\', '/');
      const text = fs.readFileSync(full, 'utf8');
      if (rel !== 'confluence-api.js' && /confluenceApi\.(?:from|query|select)\s*\(/.test(text)) forbidden.push(rel);
    }
  }
}
walk(root);
if (forbidden.length) fail('Direct application table/query helpers were reintroduced.', forbidden);

if (!process.exitCode) {
  console.log(`PASS: ${expected.length} browser RPCs match the facade, canonical SQL, permissions, and deployment contract check.`);
  console.log('PASS: no direct confluenceApi.from/query/select application calls found.');
}
