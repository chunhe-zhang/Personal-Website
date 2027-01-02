// One explicit release per delivered AI change, shared by all portfolio projects.
// This tool only edits the public release ledger. It never reads visitor data.
import {readFileSync, writeFileSync, renameSync, unlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const ledger = fileURLToPath(new URL('../releases.json', import.meta.url));
const levels = ['major','minor','patch'];

export function nextVersion(version, level) {
  const index = levels.indexOf(level);
  if(index < 0 || !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version))
    throw Error('Expected a vMAJOR.MINOR.PATCH version and a major, minor or patch change');
  const numbers = version.slice(1).split('.').map(Number);
  numbers[index]++;
  numbers.fill(0, index + 1);
  return 'v' + numbers.join('.');
}

export function check(history) {
  if(!Array.isArray(history) || !history.length) throw Error('Missing release history');
  const ids = new Set();
  let previous = 'v0.0.0', lastDate = '';
  for(const {id,version,date,areas,title,note} of history) {
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id || '') || ids.has(id)) throw Error('Invalid or repeated release ID ' + id);
    ids.add(id);
    if(!levels.some(level => nextVersion(previous,level) === version)) throw Error('Invalid version after ' + previous);
    if(!/^\d{4}-\d\d-\d\d$/.test(date) || date < lastDate ||
       new Date(date).toISOString().slice(0,10) !== date) throw Error('Invalid date for ' + id);
    if(!Array.isArray(areas) || !areas.length || new Set(areas).size !== areas.length ||
       ![...areas,title,note].every(s => typeof s === 'string' && s.trim() && s === s.trim()))
      throw Error('Invalid release text for ' + id);
    previous = version;
    lastDate = date;
  }
  return previous;
}

export function append(history, {id,level,areas,title,note,date}) {
  const current = check(history);
  const existing = history.find(entry => entry.id === id);
  if(existing) {
    if(existing.title === title && existing.note === note && JSON.stringify(existing.areas) === JSON.stringify(areas))
      return history;
    throw Error('The release ID already exists. Reconcile the existing record first.');
  }
  const result = [...history, {version:nextVersion(current,level),id,date,areas,title,note}];
  check(result);
  return result;
}

function run(args) {
  const raw = readFileSync(ledger,'utf8');
  const history = JSON.parse(raw);
  const [action,level,id,areas,title,note] = args;
  if(action === '--check' && args.length === 1) {
    console.log(check(history), history.length, 'releases');
    return;
  }
  if(action !== '--ai' || args.length !== 6)
    throw Error('Usage: node tools/release.mjs --check | --ai <major|minor|patch> <id> "Area,Area" "Title" "Note"');
  const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Toronto'}).format(new Date());
  const updated = append(history,{id,level,areas:areas.split(',').map(s=>s.trim()),title,note,date});
  if(updated === history) {
    console.log('Already recorded', id);
    return;
  }
  const temp = ledger + '.tmp';
  writeFileSync(temp, JSON.stringify(updated, null, 2) + '\n', {flag:'wx'});
  try {
    if(readFileSync(ledger,'utf8') !== raw) throw Error('The release log changed, retry against the latest version.');
    renameSync(temp, ledger);
  } catch(error) {
    unlinkSync(temp);
    throw error;
  }
  console.log(updated.at(-1).version, id);
}
if(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(process.argv.slice(2));
