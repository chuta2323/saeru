/** @file @brief Verify single-slot persistence and legacy migration. */
import assert from 'node:assert/strict';
import {loadSession,saveSession,resumePage,restoreSession} from './session.mjs';
const store=new Map();
globalThis.localStorage={
  getItem:key=>store.get(key)??null,
  setItem:(key,value)=>store.set(key,value),
  removeItem:key=>store.delete(key),
};
const old={state:{turns:3},past:[],future:[]};
store.set('saeru.chain.v1',JSON.stringify(old));
store.set('saeru.route.v1',JSON.stringify(old));
assert.equal(resumePage(),null);
assert.deepEqual(loadSession('chain'),old);
saveSession('chain',old);
assert.equal(store.size,1);
assert.equal(loadSession('route'),null);
assert.deepEqual(loadSession('chain'),{...old,game:'chain'});
saveSession('route',{...old,state:{turns:0}});
assert.equal(store.size,1);
assert.equal(resumePage(),'route.html');
assert.equal(loadSession('chain'),null);
assert.equal(loadSession('route').state.turns,0);
saveSession('mine',old);
assert.equal(resumePage(),'mine.html');
assert.equal(loadSession('route'),null);
assert.equal(store.size,1);
for (const [game,page] of [['lines','lines.html'],['merge','merge.html']]) {
  saveSession(game,old);
  assert.equal(resumePage(),page);
  assert.deepEqual(loadSession(game),{...old,game});
  assert.equal(loadSession('mine'),null);
  assert.equal(store.size,1);
}
const valid=s=>Number.isSafeInteger(s?.turns);
saveSession('route',{state:{turns:3},past:[null],future:[{turns:4}]});
assert.deepEqual(restoreSession('route',valid,100),{state:{turns:3},past:[],future:[{turns:4}]});
saveSession('route',{state:{turns:3},past:[{turns:1},{turns:2}],future:null});
assert.deepEqual(restoreSession('route',valid,1),{state:{turns:3},past:[{turns:2}],future:[]});
console.log('Single session persistence tests passed.');
