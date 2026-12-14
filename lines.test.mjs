/** @file @brief Falling-block regression tests. */
import assert from 'node:assert/strict';
import {WIDTH,HIDDEN,create,shape,cells,spin,fits,move,extendPreview,rotate,landing,hold,place,valid,legacy} from './lines.mjs';
import {placementHistory} from './session.mjs';
const initial=create(42);
assert.deepEqual(initial,create(42));
assert.ok(valid(initial));
assert.equal(initial.queue.length,5);
for (let k=0;k<7;k++) {
  for (let r=0;r<4;r++) {
    assert.equal(new Set(shape(k,r).map(p=>p.join(','))).size,4);
  }
}
// All seven kinds retain their identity when locked; old occupied cells stay valid.
for (let kind=0;kind<7;kind++) {
  const colored=create(42);
  colored.active={kind,r:0,x:3,y:HIDDEN};
  colored.board.at(-1)[0]=1;
  assert.equal(place(colored),true);
  assert.equal(colored.board.flat().filter(v=>v===kind+2).length,4);
  assert.equal(colored.board.at(-1)[0],1);
  assert.ok(valid(colored));
}
const invalidBoard=create(42);
invalidBoard.board.at(-1)[0]=9;
assert.equal(valid(invalidBoard),false);
const bag=create(72),drawn=[];
for (let i=0;i<14;i++) {
  drawn.push(bag.active.kind);
  bag.board.forEach(row=>row.fill(0));
  assert.equal(place(bag),true);
  assert.ok(valid(bag));
}
assert.equal(new Set(drawn.slice(0,7)).size,7);
assert.equal(new Set(drawn.slice(7)).size,7);
const s=create(1),first=s.active.kind,second=s.queue[0];
assert.equal(hold(s),true);
assert.equal(s.held,first);
assert.equal(s.active.kind,second);
assert.equal(hold(s),false);
assert.equal(place(s),true);
const queue=[...s.queue];
assert.equal(hold(s),true);
assert.equal(s.active.kind,first);
assert.deepEqual(s.queue,queue);
// Free rotations preserve the actual pivot, and inverse turns restore exact cells.
for (let kind=0;kind<7;kind++) {
  const rotation=create(5);
  rotation.active={kind,r:0,x:3,y:HIDDEN+4};
  const initialCells=cells(rotation.active).map(p=>p.join(',')).sort();
  for (let i=0;i<4;i++) {
    assert.equal(rotate(rotation,1),true);
    assert.ok(fits(rotation,rotation.active));
  }
  assert.deepEqual(cells(rotation.active).map(p=>p.join(',')).sort(),initialCells);
  assert.equal(rotate(rotation,-1),true);
  assert.equal(rotate(rotation,1),true);
  assert.deepEqual(cells(rotation.active).map(p=>p.join(',')).sort(),initialCells);
}
const directions=create(5);
directions.active={kind:2,r:0,x:3,y:6};
assert.equal(rotate(directions,1),true);
assert.deepEqual(cells(directions.active).map(p=>p.join(',')).sort(),['4,6','4,7','4,8','5,7']);
assert.equal(rotate(directions,-1),true);
assert.equal(rotate(directions,-1),true);
assert.deepEqual(cells(directions.active).map(p=>p.join(',')).sort(),['3,7','4,6','4,7','4,8']);
const wall=create(5);
wall.active={kind:0,r:1,x:WIDTH-1,y:HIDDEN};
assert.equal(move(wall,1,0),false);
assert.equal(rotate(wall,1),true);
assert.ok(fits(wall,wall.active));
// All pieces are recognized in immobile pockets, not merely after any rotation.
for (let kind=0;kind<7;kind++) {
  const pocket=create(7);
  pocket.active={kind,r:0,x:3,y:8};
  pocket.board.forEach(row=>row.fill(1));
  for (const [x,y] of cells(pocket.active)) {
    pocket.board[y][x]=0;
  }
  assert.equal(spin(pocket,pocket.active),null);
  pocket.rotated=true;
  assert.equal(spin(pocket,pocket.active),kind);
}
const tSpin=create(7);
tSpin.active={kind:2,r:0,x:3,y:tSpin.board.length-3};
const bottom=tSpin.board.length-1;
for (const [x,y] of [[3,bottom-2],[5,bottom-2],[3,bottom]]) {
  tSpin.board[y][x]=1;
}
assert.equal(rotate(tSpin,1),true);
assert.equal(spin(tSpin,landing(tSpin)),2);
assert.equal(place(tSpin),true);
assert.equal(tSpin.lastClear.spin,2);
assert.equal(tSpin.rotated,false);
const moving=create(7);
moving.active={kind:2,r:0,x:3,y:6};
assert.equal(rotate(moving,1),true);
assert.equal(spin(moving,landing(moving)),null);
assert.equal(move(moving,1,0),true);
assert.equal(moving.rotated,false);
const clear=create(7);
clear.active={kind:0,r:1,x:0,y:HIDDEN};
for (let y=clear.board.length-4;y<clear.board.length;y++) {
  clear.board[y].fill(1,1);
}
clear.board[clear.board.length-5][5]=8;
assert.equal(landing(clear).y,clear.board.length-4);
assert.equal(place(clear),true);
assert.equal(clear.cleared,4);
assert.equal(clear.score,1600);
assert.equal(clear.board.at(-1)[5],8);
assert.equal(clear.board.flat().filter(Boolean).length,1);
assert.ok(valid(clear));
const blocked=create(9);
blocked.active={kind:1,r:0,x:0,y:HIDDEN};
blocked.board[HIDDEN+2][0]=1;
blocked.board[HIDDEN].fill(1,3,7);
assert.equal(place(blocked),true);
assert.equal(blocked.over,true);
assert.ok(valid(blocked));
assert.equal(place(blocked),false);
assert.equal(valid({...initial,queue:[99]}),false);
assert.equal(legacy({seed:1,piece:0,board:Array(49).fill(0)}),true);
assert.equal(legacy(initial),false);

// Streaks count clears, not pieces; no-clear placements preserve only B2B.
const streak=create(42);
for (let i=0;i<2;i++) {
  streak.board.forEach(row=>row.fill(0));
  streak.active={kind:0,r:1,x:0,y:HIDDEN};
  for (let y=streak.board.length-4;y<streak.board.length;y++) {
    streak.board[y].fill(1,1);
  }
  assert.equal(place(streak),true);
  assert.equal(streak.combo,i+1);
  assert.equal(streak.backToBack,i+1);
  assert.equal(streak.lastClear.allClear,true);
}
assert.equal(place(streak),true);
assert.equal(streak.combo,0);
assert.equal(streak.backToBack,2);
streak.board.forEach(row=>row.fill(0));
streak.active={kind:0,r:0,x:0,y:HIDDEN};
streak.board.at(-1).fill(1,4);
assert.equal(place(streak),true);
assert.equal(streak.combo,1);
assert.equal(streak.backToBack,0);
const old=JSON.parse(JSON.stringify(initial));
for (const key of ['rotated','combo','backToBack','lastClear']) {
  delete old[key];
}
assert.ok(valid(old));
assert.equal(place(old),true);
assert.ok(valid(old));
assert.equal(valid({...initial,combo:-1}),false);

// A v1.2.0 queue can be extended without changing the upcoming sequence.
const oldQueue=create(42);
oldQueue.bag.unshift(...oldQueue.queue.splice(3));
assert.ok(valid(oldQueue));
const expected=create(42);
extendPreview(oldQueue);
assert.deepEqual(oldQueue,expected);
assert.ok(valid(oldQueue));

// I-spin into a one-cell well under a roof requires a two-column/downward kick.
const iSpin=create(42);
iSpin.active={kind:0,r:0,x:3,y:18};
for (let y=19;y<=21;y++) {
  iSpin.board[y].fill(1);
  iSpin.board[y][3]=0;
}
for (let x=3;x<=7;x++) {
  iSpin.board[17][x]=1;
}
assert.ok(fits(iSpin,iSpin.active));
assert.equal(rotate(iSpin,1),true);
assert.deepEqual(iSpin.active,{kind:0,r:1,x:3,y:18});
assert.equal(spin(iSpin,landing(iSpin)),0);
assert.equal(place(iSpin),true);
assert.equal(iSpin.lastClear.spin,0);
assert.equal(iSpin.lastClear.lines,3);

// I rotation transitions: force the final SRS candidate in both directions.
// Coordinates use the fixed 4x4 box and board-down y axis.
const iTransitions=[
  [0,1,[[0,0],[-2,0],[1,0],[-2,1],[1,-2]]],
  [1,0,[[0,0],[2,0],[-1,0],[2,-1],[-1,2]]],
  [1,2,[[0,0],[-1,0],[2,0],[-1,-2],[2,1]]],
  [2,1,[[0,0],[1,0],[-2,0],[1,2],[-2,-1]]],
  [2,3,[[0,0],[2,0],[-1,0],[2,-1],[-1,2]]],
  [3,2,[[0,0],[-2,0],[1,0],[-2,1],[1,-2]]],
  [3,0,[[0,0],[1,0],[-2,0],[1,2],[-2,-1]]],
  [0,3,[[0,0],[-1,0],[2,0],[-1,-2],[2,1]]]
];
const iOrigins=[[0,1],[2,0],[0,2],[1,0]];
for (const [from,to,kicks] of iTransitions) {
  const test=create(42),[fx,fy]=iOrigins[from],[tx,ty]=iOrigins[to];
  test.active={kind:0,r:from,x:3+fx,y:8+fy};
  const candidates=kicks.map(([dx,dy])=>({kind:0,r:to,x:3+tx+dx,y:8+ty+dy}));
  const expected=candidates.at(-1);
  const protectedCells=new Set([...cells(test.active),...cells(expected)].map(p=>p.join(',')));
  for (const candidate of candidates.slice(0,-1)) {
    const blocker=cells(candidate).find(p=>!protectedCells.has(p.join(',')));
    assert.ok(blocker);
    test.board[blocker[1]][blocker[0]]=1;
  }
  assert.ok(fits(test,test.active));
  assert.equal(rotate(test,(to-from+4)%4===1?1:-1),true);
  assert.deepEqual(test.active,expected);
  assert.ok(valid(test));
  // If all candidate positions are obstructed, leave the piece unchanged.
  const blocked=create(42);
  blocked.active={kind:0,r:from,x:3+fx,y:8+fy};
  const original=cells(blocked.active).map(p=>p.join(','));
  for (const candidate of candidates) {
    const blocker=cells(candidate).find(p=>!original.includes(p.join(',')));
    assert.ok(blocker);
    blocked.board[blocker[1]][blocker[0]]=1;
  }
  const snapshot=JSON.parse(JSON.stringify(blocked));
  assert.equal(rotate(blocked,(to-from+4)%4===1?1:-1),false);
  assert.deepEqual(blocked,snapshot);
}

// Collapse old movement history to turn starts without changing the live draft.
const copy=s=>JSON.parse(JSON.stringify(s));
const live=create(42),start0=copy(live);
assert.equal(move(live,1,0),true);
const moved0=copy(live);
assert.equal(hold(live),true);
const held0=copy(live);
assert.equal(place(live),true);
const start1=copy(live);
assert.equal(move(live,-1,0),true);
const moved1=copy(live);
assert.equal(place(live),true);
const start2=copy(live);
assert.equal(move(live,1,0),true);
const moved2=copy(live);
const oldHistory=placementHistory({state:moved1,past:[start0,moved0,held0,start1],future:[moved2,start2]},valid);
assert.deepEqual(oldHistory.turnStart,start1);
assert.deepEqual(oldHistory.past,[start0]);
assert.deepEqual(oldHistory.future,[start2]);
assert.deepEqual(moved1.active,{...start1.active,x:start1.active.x-1});
const restoredHistory=placementHistory({state:moved1,past:[start0],future:[start2]},valid,start1);
assert.deepEqual(restoredHistory,oldHistory);
assert.notEqual(restoredHistory.turnStart,start1);
