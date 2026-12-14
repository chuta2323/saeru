/** @file @brief Verify deterministic placement and simultaneous clearing. */
import assert from 'node:assert/strict';
import {SIZE,create,commit,cells,select,ended,valid} from './lines.mjs';
const initial=create(42);
assert.deepEqual(initial,create(42));
assert.ok(valid(initial));
const state=create(1);
state.piece=0;
assert.deepEqual(cells(state,0),[0]);
assert.deepEqual(select(state,[],0),[0]);
assert.deepEqual(select(state,[0],0),[]);
assert.equal(commit(state,[]),null);
assert.equal(commit(state,[-1]),null);
state.piece=1;
assert.equal(commit(state,[SIZE-1]),null);
state.piece=0;
for (let i=1;i<SIZE;i++) {
  state.board[i]=1;state.board[i*SIZE]=1;
}
state.board[SIZE+1]=1;
const before=structuredClone(state),next=commit(state,[0]);
assert.deepEqual(state,before);
assert.equal(next.cleared,13);
assert.equal(next.score,131);
assert.equal(next.turns,1);
assert.deepEqual(next.board,Array.from({length:SIZE**2},(_,i)=>Number(i===SIZE+1)));
assert.deepEqual(next,commit(state,[0]));
assert.equal(commit(state,[1]),null);
state.board.fill(1);
assert.equal(ended(state),true);
assert.equal(commit(state,[0]),null);
assert.equal(ended(initial),false);
assert.equal(valid({...initial,piece:99}),false);
