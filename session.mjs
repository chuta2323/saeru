/** @file @brief Single local resume slot shared by all games. */
const STORAGE_KEY='saeru.session.v1';
const GAME_PAGES={chain:'index.html',route:'route.html',mine:'mine.html',lines:'lines.html',merge:'merge.html'};
const LEGACY_KEYS=['saeru.chain.v1','saeru.route.v1','saeru.mine.v1','saeru.block.v1','saeru.merge.v1'];

/**
 * @brief Choose an unsigned 32-bit seed for a fresh game.
 * @return Random seed
 */
export function randomSeed() {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

/**
 * @brief Resolve a validated seed input, choosing randomly when empty.
 * @param [in,out] input Seed input, updated with the chosen value
 * @return Seed
 */
export function startSeed(input) {
  const seed=input.value===''?randomSeed():Number(input.value);
  input.value=String(seed);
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
 * @return Validated session or null if this game has no save
 */
export function restoreSession(game,valid,limit) {
  const saved=loadSession(game);
  if (!saved) return null;
  if (!valid(saved.state)) throw new Error('Invalid saved position');
  const history=entries=>{
    const retained=Array.isArray(entries)?entries.slice(-limit):[];
    return retained.every(valid)?retained:[];
  };
  return {state:saved.state,past:history(saved.past),future:history(saved.future)};
}

/**
 * @brief Replace the single resume slot and remove obsolete per-game saves.
 * @param [in] game Game identifier
 * @param [in] session Current state and reversible history
 */
export function saveSession(game,session) {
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
