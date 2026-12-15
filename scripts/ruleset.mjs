// Does the live branch ruleset still match .github/rulesets/main.json?
//   node scripts/ruleset.mjs check      (needs the `gh` CLI; `just check-ruleset`; also run weekly by CI)
//
// Why this exists: a ruleset file in the repository is only a record. GitHub never applies it, so the live
// ruleset silently stayed on the first version for seven weeks (four job names required, where the file said
// "CI result"), and PRs that skipped those jobs sat at "Expected" forever. Applying the file is manual,
// see CONTRIBUTING.md ("Branch protection").
//
// The file is compared as a subset of the live ruleset: anything the file does not mention is a server
// default and is ignored. bypass_actors is only compared when the API returns it (it is hidden from tokens
// without admin rights, such as the one CI has).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** A comparable form: object keys sorted, lists of plain values sorted (their order never matters here). */
function canon(v) {
  if (Array.isArray(v)) {
    const items = v.map(canon);
    return items.every((i) => typeof i !== 'object' || i === null) ? items.sort() : items.map((i) => JSON.stringify(i)).sort();
  }
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]));
  return v;
}
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const show = (v) => JSON.stringify(canon(v));
const contexts = (checks) => (checks ?? []).map((c) => c.context).sort();

/** The differences (as readable lines) between the file's ruleset and the live one; empty when they agree. */
export function compareRuleset(file, live) {
  const out = [];
  for (const key of ['target', 'enforcement']) {
    if (file[key] !== live[key]) out.push(`${key}: file has ${show(file[key])}, live has ${show(live[key])}`);
  }
  const fileRef = file.conditions?.ref_name;
  const liveRef = live.conditions?.ref_name;
  if (!same(fileRef, liveRef)) out.push(`conditions.ref_name: file has ${show(fileRef)}, live has ${show(liveRef)}`);
  if (live.bypass_actors !== undefined && !same(file.bypass_actors ?? [], live.bypass_actors)) {
    out.push(`bypass_actors: file has ${show(file.bypass_actors ?? [])}, live has ${show(live.bypass_actors)}`);
  }

  const liveRules = new Map((live.rules ?? []).map((r) => [r.type, r]));
  const fileTypes = new Set((file.rules ?? []).map((r) => r.type));
  for (const rule of file.rules ?? []) {
    const other = liveRules.get(rule.type);
    if (!other) {
      out.push(`rule ${rule.type}: in the file, missing live`);
      continue;
    }
    for (const [name, want] of Object.entries(rule.parameters ?? {})) {
      const have = other.parameters?.[name];
      if (name === 'required_status_checks') {
        if (!same(contexts(want), contexts(have))) out.push(`${rule.type}.required_status_checks: file requires ${show(contexts(want))}, live requires ${show(contexts(have))}`);
      } else if (!same(want, have)) {
        out.push(`${rule.type}.${name}: file has ${show(want)}, live has ${show(have)}`);
      }
    }
  }
  for (const type of liveRules.keys()) {
    if (!fileTypes.has(type)) out.push(`rule ${type}: live only, not in the file`);
  }
  return out;
}

// ---- the command line ------------------------------------------------------------------------

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function gh(...args) {
  const r = spawnSync('gh', ['api', ...args], { encoding: 'utf8' });
  if (r.error) throw new Error(`could not run gh: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`gh api ${args.join(' ')} failed: ${(r.stderr || r.stdout).trim()}`);
  return JSON.parse(r.stdout);
}

function repoName() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  const r = spawnSync('gh', ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`cannot work out the repository: ${r.stderr.trim()}`);
  return r.stdout.trim();
}

function check() {
  const file = JSON.parse(readFileSync(join(root, '.github/rulesets/main.json'), 'utf8'));
  const repo = repoName();
  const listed = gh(`repos/${repo}/rulesets`).find((r) => r.name === file.name);
  if (!listed) throw new Error(`${repo} has no ruleset named "${file.name}": apply .github/rulesets/main.json (CONTRIBUTING.md, "Branch protection")`);
  const found = compareRuleset(file, gh(`repos/${repo}/rulesets/${listed.id}`));
  if (found.length === 0) return console.log(`The live ruleset "${file.name}" on ${repo} matches .github/rulesets/main.json.`);
  console.error(`The live ruleset "${file.name}" on ${repo} differs from .github/rulesets/main.json:\n${found.map((f) => `  - ${f}`).join('\n')}`);
  console.error('Apply the file, or update it if the live ruleset is right (CONTRIBUTING.md, "Branch protection").');
  process.exit(1);
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  try {
    if (process.argv[2] !== 'check') throw new Error('usage: node scripts/ruleset.mjs check');
    check();
  } catch (e) {
    console.error(`Error: ${e.message}`);
    process.exit(2);
  }
}
