/** @file @brief Single local resume slot shared by all games. */
const STORAGE_KEY='saeru.session.v1';
const GAME_PAGES={chain:'index.html',route:'route.html',mine:'mine.html',lines:'lines.html',number:'number.html',pixel:'pixel.html'};
const LEGACY_KEYS=['saeru.chain.v1','saeru.route.v1','saeru.mine.v1','saeru.block.v1'];

/**
 * @brief Choose an unsigned 32-bit seed for a fresh game.
 * @return Random seed
 */
export function randomSeed() {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

/**
 * @brief Format an unsigned 32-bit seed for the shared input.
 * @param [in] seed Numeric seed
 * @return Eight uppercase hexadecimal digits
 */
export function formatSeed(seed) {
  return seed.toString(16).toUpperCase().padStart(8,'0');
}

/**
 * @brief Resolve a validated hexadecimal seed input, choosing randomly when empty.
 * @param [in,out] input Seed input, updated with the chosen value
 * @return Seed
 */
export function startSeed(input) {
  const seed=input.value===''?randomSeed():Number.parseInt(input.value,16);
  input.value=formatSeed(seed);
  return seed;
}

/**
 * @brief Restore a session only if it belongs to the requested game.
 * @param [in] game Game identifier
 * @return Saved session or null
 */
export function loadSession(game) {
  const raw=localStorage.getItem(STORAGE_KEY);
  if (raw!==null) {
    const saved=JSON.parse(raw);
    return saved?.game===game?saved:null;
  }
  // Older versions did not record the last active game. Migrate only the opened game.
  return JSON.parse(localStorage.getItem('saeru.'+game+'.v1'));
}

/**
 * @brief Recover a playable position even when one direction of its history is corrupt.
 * @param [in] game Game identifier
 * @param [in] valid Game-specific snapshot validator
 * @param [in] limit Maximum retained entries in either direction
 * @param [in] turnBased Whether to consolidate falling-piece checkpoints
 * @return Validated session or null if this game has no save
 */
export function restoreSession(game,valid,limit,turnBased=false) {
  const saved=loadSession(game);
  if (!saved) return null;
  if (!valid(saved.state)) throw new Error('Invalid saved position');
  const history=entries=>{
    const retained=Array.isArray(entries)?entries.slice(-limit):[];
    return retained.every(valid)?retained:[];
  };
  const session={state:saved.state,past:history(saved.past),future:history(saved.future)};
  return turnBased?{state:session.state,...placementHistory(session,valid,saved.turnStart)}:session;
}

/**
 * @brief Replace the single resume slot and remove obsolete per-game saves.
 * @param [in] game Game identifier
 * @param [in] session Current state and reversible history
 */
export function saveSession(game,session) {
  const raw=localStorage.getItem(STORAGE_KEY);
  let retired=false;
  try {
    retired=JSON.parse(raw)?.game==='merge';
  } catch {
    // Explicit reset of an unreadable session follows existing behavior.
  }
  if (retired) {
    let key='saeru.merge.retired.v1',suffix=1;
    while (localStorage.getItem(key)!==null&&localStorage.getItem(key)!==raw) {
      key='saeru.merge.retired.v1.'+suffix++;
    }
    localStorage.setItem(key,raw);
  }
  localStorage.setItem(STORAGE_KEY,JSON.stringify({...session,game}));
  for (const key of LEGACY_KEYS) {
    if (localStorage.getItem(key)!==null) {
      localStorage.removeItem(key);
    }
  }
}

/**
 * @brief Select the most recently saved game for an application-root launch.
 * @return Relative game page or null for CHAIN or unavailable storage
 */
export function resumePage() {
  try {
    const game=JSON.parse(localStorage.getItem(STORAGE_KEY))?.game;
    return game!=='chain'&&Object.hasOwn(GAME_PAGES,game)?GAME_PAGES[game]:null;
  } catch {
    return null;
  }
}

/**
 * @brief Convert action history into placement checkpoints, keeping the live piece unchanged.
 * @param [in] session Validated state and action/placement history
 * @param [in] valid Game-specific snapshot validator
 * @param [in] checkpoint Previously saved start of the current turn
 * @return Start of current turn and one snapshot per completed turn in each direction
 */
export function placementHistory(session,valid,checkpoint) {
  const {state,past,future}=session;
  const starts=new Map();
  // The old future stack is in reverse chronological order.
  for (const snapshot of [...past,state,...future.slice().reverse()]) {
    if (snapshot.seed===state.seed&&!starts.has(snapshot.turns)) {
      starts.set(snapshot.turns,snapshot);
    }
  }
  const turnStart=valid(checkpoint)&&checkpoint.seed===state.seed&&checkpoint.turns===state.turns
    ? checkpoint : starts.get(state.turns);
  const ordered=[...starts.values()].sort((a,b)=>a.turns-b.turns);
  return {
    turnStart:structuredClone(turnStart),
    past:ordered.filter(s=>s.turns<state.turns),
    future:ordered.filter(s=>s.turns>state.turns).reverse()
  };
}
