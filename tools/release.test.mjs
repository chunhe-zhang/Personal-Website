import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {append,check,nextVersion} from './release.mjs';

const published = JSON.parse(readFileSync(new URL('../releases.json', import.meta.url),'utf8'));
const base = [published[0]];
const update = {
  level:'minor', id:'test-feature', date:base[0].date,
  areas:['SQL Live Coding','Python Live Coding'], title:'Test title', note:'Test release.'
};

test('the public history is consistent', () => {
  assert.equal(check(published),published.at(-1).version);
});
test('levels reset the lower components', () => {
  assert.equal(nextVersion('v2.9.9','patch'),'v2.9.10');
  assert.equal(nextVersion('v2.9.9','minor'),'v2.10.0');
  assert.equal(nextVersion('v2.9.9','major'),'v3.0.0');
  assert.throws(() => nextVersion('v1.1.1','calendar-entry'));
});
test('one request across sites increments once, including retries', () => {
  const history = append(base,update);
  assert.equal(history.length,2);
  assert.equal(history[1].version,'v1.1.0');
  assert.equal(history[1].areas.length,2);
  assert.equal(append(history,update),history);
  assert.equal(base.length,1);
  assert.throws(() => append(history,{...update,title:'Conflicting entry'}));
});
test('reject malformed entries, gaps and out-of-order dates', () => {
  assert.throws(() => append(base,{...update,date:'2000-01-01'}));
  assert.throws(() => append(base,{...update,areas:[]}));
  assert.throws(() => append(base,{...update,date:'2030-02-31'}));
  assert.throws(() => check([...base,{...update,version:'v1.3.0'}]));
});
