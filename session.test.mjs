/** @file @brief Verify single-slot persistence and legacy migration. */
import assert from 'node:assert/strict';
import {loadSession,saveSession,resumePage,restoreSession,randomSeed,startSeed,formatSeed,placementHistory} from './session.mjs';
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
for (const [game,page] of [['lines','lines.html'],['number','number.html'],['pixel','pixel.html']]) {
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

const originalCrypto=Object.getOwnPropertyDescriptor(globalThis,'crypto');
let nextSeed=4000000000;
try {
  Object.defineProperty(globalThis,'crypto',{configurable:true,value:{getRandomValues:array=>{
    array[0]=nextSeed++;
    return array;
  }}});
  assert.equal(randomSeed(),4000000000);
  const input={value:''};
  assert.equal(startSeed(input),4000000001);
  assert.equal(input.value,'EE6B2801');
  assert.equal(startSeed(input),4000000001);
  input.value='0';
  assert.equal(startSeed(input),0);
  assert.equal(input.value,'00000000');
  input.value='ffffffff';
  assert.equal(startSeed(input),4294967295);
  assert.equal(input.value,'FFFFFFFF');
  input.value='aBc';
  assert.equal(startSeed(input),2748);
  assert.equal(input.value,'00000ABC');
  assert.equal(formatSeed(12345),'00003039');
  input.value='';
  assert.equal(startSeed(input),4000000002);
} finally {
  if (originalCrypto) {
    Object.defineProperty(globalThis,'crypto',originalCrypto);
  } else {
    delete globalThis.crypto;
  }
}

// Falling games share migration and preserve the current draft across reload.
const first={seed:12,turns:0,x:3},moved={...first,x:4},second={seed:12,turns:1,x:3},draft={...second,x:2},third={seed:12,turns:2,x:3};
const checkpoint=placementHistory({state:draft,past:[first,moved,second],future:[third]},valid);
assert.deepEqual(checkpoint,{turnStart:second,past:[first],future:[third]});
for (const game of ['chain','lines']) {
  saveSession(game,{state:draft,past:[first,moved,second],future:[third]});
  assert.deepEqual(restoreSession(game,valid,100,true),{state:draft,...checkpoint});
  saveSession(game,{state:draft,past:[first],future:[third],turnStart:second});
  assert.deepEqual(restoreSession(game,valid,100,true),{state:draft,...checkpoint});
}

const retired=JSON.stringify({...old,game:'merge'});
store.set('saeru.session.v1',retired);
store.set('saeru.merge.v1','legacy');
assert.equal(resumePage(),null);
saveSession('number',old);
assert.equal(store.get('saeru.merge.retired.v1'),retired);
assert.equal(store.get('saeru.merge.v1'),'legacy');
store.set('saeru.session.v1',JSON.stringify({...old,game:'merge',extra:1}));
saveSession('pixel',old);
assert.equal(store.get('saeru.merge.retired.v1'),retired);
assert.ok(store.get('saeru.merge.retired.v1.1').includes('"extra":1'));
