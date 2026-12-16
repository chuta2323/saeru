/** @file @brief Deterministic, turn-based circular body simulation for MERGE. */
export const WIDTH=360;
export const HEIGHT=440;
export const LIMIT_Y=62;
export const RADII=Object.freeze([0,14,19,25,32,40,49,59,70,82,95,109,124]);
const MAX_LEVEL=RADII.length-1;
const STEP_LIMIT=1200;
const SOLVER_PASSES=12;
const GRAVITY=0.16;
const QUIET_STEPS=30;

/** @brief Draw a low-level token using the existing seeded generator. @param [in,out] state Committed state */
function draw(state) {
  let n=state.rng>>>0;
  n^=n<<13;n^=n>>>17;n^=n<<5;
  state.rng=n>>>0;
  state.piece=1+Math.floor(state.rng/4294967296*2);
}

/** @brief Create an empty physical field. @param [in] seed Seed @return Initial snapshot */
export function create(seed=1) {
  const state={seed:seed>>>0,rng:(seed>>>0)||1,bodies:[],piece:1,score:0,turns:0,merges:0,over:false};
  draw(state);
  return state;
}

/** @brief Quantize the requested drop position to a valid logical coordinate. @param [in] state Snapshot @param [in] x Requested position @return Horizontal coordinate */
export function aim(state,x) {
  const r=RADII[state.piece];
  return Math.max(r,Math.min(WIDTH-r,Math.round(x)));
}

/** @brief Constrain a body to the solid walls and floor. @param [in,out] body Moving body */
function constrain(body) {
  const r=RADII[body.level];
  body.x=Math.max(r,Math.min(WIDTH-r,body.x));
  body.y=Math.min(HEIGHT-r,body.y);
}

/** @brief Resolve overlaps and fuse matching levels in stable array order.
 * @param [in,out] bodies All moving circles
 * @param [in,out] state Score and merge count
 * @return Whether a merge occurred
 */
function contacts(bodies,state) {
  let merged=false;
  for (let i=0;i<bodies.length;i++) {
    const a=bodies[i];
    for (let j=i+1;j<bodies.length;j++) {
      const b=bodies[j],ra=RADII[a.level],rb=RADII[b.level],distance=ra+rb;
      const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;
      if (d2>distance*distance) continue;
      if (a.level===b.level&&a.level<MAX_LEVEL) {
        a.x=(a.x+b.x)/2;a.y=(a.y+b.y)/2;
        a.oldX=(a.oldX+b.oldX)/2;a.oldY=(a.oldY+b.oldY)/2;
        a.level++;state.score+=a.level*10;state.merges++;
        bodies.splice(j,1);j--;merged=true;
        constrain(a);
        continue;
      }
      const length=Math.sqrt(d2),nx=length?dx/length:1,ny=length?dy/length:0;
      const overlap=distance-length;
      const share=rb*rb/(ra*ra+rb*rb);
      a.x-=nx*overlap*share;a.y-=ny*overlap*share;
      b.x+=nx*overlap*(1-share);b.y+=ny*overlap*(1-share);
      constrain(a);constrain(b);
    }
  }
  return merged;
}

/** @brief Copy circles without transient velocity. @param [in] bodies Simulation bodies @return Restorable positions */
function positions(bodies) {
  return bodies.map(({level,x,y})=>({level,x:Math.round(x*10000)/10000,y:Math.round(y*10000)/10000}));
}

/** @brief Compute one entire drop independently of rendering cadence.
 * @param [in] state Committed snapshot
 * @param [in] x Drop coordinate
 * @param [in] animate Whether to retain sampled animation frames
 * @return New snapshot and frames, or null if unavailable
 * @note Each fixed step integrates damped velocity and corrects circular contacts.
 */
export function drop(state,x,animate=false) {
  if (state.over||!Number.isFinite(x)) return null;
  const next=structuredClone(state),bodies=next.bodies.map(b=>({...b,oldX:b.x,oldY:b.y}));
  const r=RADII[state.piece],startX=aim(state,x);
  bodies.push({level:state.piece,x:startX,y:r+2,oldX:startX,oldY:r+2});
  const frames=[];
  let quiet=0;
  for (let step=0;step<STEP_LIMIT;step++) {
    for (const b of bodies) {
      const vx=Math.max(-6,Math.min(6,(b.x-b.oldX)*.96));
      const vy=Math.max(-6,Math.min(6,(b.y-b.oldY)*.96+GRAVITY));
      b.oldX=b.x;b.oldY=b.y;b.x+=vx;b.y+=vy;
      constrain(b);
    }
    let merged=false;
    for (let pass=0;pass<SOLVER_PASSES;pass++) {
      merged=contacts(bodies,next)||merged;
    }
    const rest=!merged&&bodies.every(b=>Math.abs(b.x-b.oldX)<.045&&Math.abs(b.y-b.oldY)<.045);
    quiet=rest?quiet+1:0;
    if (animate&&step%4===0) {
      frames.push(positions(bodies));
    }
    if (quiet>=QUIET_STEPS) break;
    if (step===STEP_LIMIT-1) return null;
  }
  next.bodies=positions(bodies);
  next.turns++;
  next.over=next.bodies.some(b=>b.y-RADII[b.level]<LIMIT_Y);
  draw(next);
  return {state:next,frames};
}

/** @brief Validate common snapshot fields. @param [in] s Snapshot @retval true Valid @retval false Invalid */
function common(s) {
  return !!s&&['seed','rng','piece','score','turns','merges'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0)&&s.seed<=4294967295&&s.rng>0&&s.rng<=4294967295&&[1,2].includes(s.piece);
}

/** @brief Recognize the old grid format for archival. @param [in] s Snapshot @retval true Legacy @retval false Not legacy */
export function legacy(s) {
  return common(s)&&Array.isArray(s.board)&&s.board.length===25&&s.board.every(v=>Number.isInteger(v)&&v>=0&&v<=MAX_LEVEL);
}

/** @brief Validate a physical snapshot. @param [in] s Snapshot @retval true Valid @retval false Invalid */
export function valid(s) {
  return common(s)&&typeof s.over==='boolean'&&Array.isArray(s.bodies)&&s.bodies.length<=300&&s.bodies.every(b=>{
    if (!b||!Number.isInteger(b.level)||b.level<1||b.level>MAX_LEVEL) return false;
    const r=RADII[b.level];
    return Number.isFinite(b.x)&&Number.isFinite(b.y)&&b.x>=r&&b.x<=WIDTH-r&&b.y>=-HEIGHT&&b.y<=HEIGHT-r;
  })&&s.over===s.bodies.some(b=>b.y-RADII[b.level]<LIMIT_Y);
}
