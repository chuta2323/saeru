/** @file @brief Verify deterministic physical drops, fusion and snapshot validation. */
import assert from 'node:assert/strict';
import {create,aim,drop,valid,legacy,RADII,WIDTH,HEIGHT,LIMIT_Y} from './merge.mjs';

const initial=create(42);
assert.deepEqual(initial,create(42));
assert.ok(valid(initial));
assert.equal(drop(initial,NaN),null);
assert.equal(aim(initial,-20),RADII[initial.piece]);
assert.equal(aim(initial,1000),WIDTH-RADII[initial.piece]);
const first=drop(initial,180,true);
assert.ok(first.frames.length>1);
assert.deepEqual(first.state,drop(initial,180).state);
assert.deepEqual(initial,create(42));
assert.equal(first.state.turns,1);
assert.equal(first.state.score,0);
assert.deepEqual(first.state.bodies,[{level:initial.piece,x:180,y:HEIGHT-RADII[initial.piece]}]);
const same={...first.state,piece:initial.piece};
const fused=drop(same,180).state;
assert.equal(fused.bodies.length,1);
assert.equal(fused.bodies[0].level,initial.piece+1);
assert.equal(fused.score,(initial.piece+1)*10);
assert.equal(fused.merges,1);
assert.equal(fused.turns,2);
const chain={...create(1),piece:1,bodies:[
  {level:1,x:180,y:HEIGHT-RADII[1]},
  {level:2,x:180+RADII[2]+RADII[1],y:HEIGHT-RADII[2]}
]};
const chained=drop(chain,180).state;
assert.equal(chained.merges,2);
assert.equal(chained.bodies[0].level,3);
assert.equal(chained.score,50);
const wall=drop(initial,-20).state;
assert.equal(wall.bodies[0].x,RADII[initial.piece]);
assert.ok(valid(wall));
assert.equal(valid({...initial,bodies:[{level:0,x:0,y:0}]}),false);
assert.equal(valid({...initial,bodies:[{level:1,x:-1,y:0}]}),false);
assert.equal(valid({...initial,bodies:[{level:1,x:50,y:LIMIT_Y}],over:false}),false);
assert.equal(drop({...initial,over:true},180),null);
assert.ok(legacy({...initial,board:Array(25).fill(0)}));
assert.equal(valid({...initial,bodies:null}),false);
for (let seed=0;seed<5;seed++) {
  let state=create(seed);
  for (let turn=0;turn<80&&!state.over;turn++) {
    const x=(turn*73+seed*29)%WIDTH;
    const result=drop(state,x);
    assert.ok(result,'seed '+seed+' turn '+turn+' must stabilize');
    assert.deepEqual(result.state,drop(state,x).state);
    state=result.state;
    assert.ok(valid(state));
    for (let i=0;i<state.bodies.length;i++) {
      const a=state.bodies[i];
      for (const b of state.bodies.slice(i+1)) {
        assert.ok(Math.hypot(a.x-b.x,a.y-b.y)+.5>=RADII[a.level]+RADII[b.level],'Resting bodies must not significantly overlap');
      }
    }
  }
}
// A tall, vertically aligned field must end only after the final drop settles.
let tower=create(42);
for (let i=0;i<40&&!tower.over;i++) {
  tower=drop(tower,180).state;
}
assert.equal(tower.over,true);
assert.ok(valid(tower));
assert.equal(drop(tower,180),null);
