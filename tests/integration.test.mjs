/** @file @brief Verify navigation, offline assets, branding and local module links. */
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {dirname,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gameMarkup,VERSION} from '../game-ui.mjs';
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const PAGES=['index.html','route.html','mine.html','lines.html','number.html','pixel.html'];
const read=path=>readFileSync(resolve(ROOT,path),'utf8');
const worker=read('sw.js');
assert.match(VERSION,/^\d+\.\d+\.\d+$/);
assert.ok(worker.includes("CACHE_PREFIX+'"+VERSION+"'"),'Cache version must match the displayed app version');
assert.ok(read('README.md').includes('v'+VERSION+' は次の6ゲーム'),'README version must match');
const assets=worker.match(/const ASSETS=\[([^\]]+)\]/)[1].match(/'[^']+'/g).map(s=>s.slice(1,-1));
const visited=new Set();

/**
 * @brief Check all imported modules recursively.
 * @param [in] path Relative module path
 */
function modules(path) {
  if(visited.has(path)) return;
  visited.add(path);
  for(const match of read(path).matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)) {
    const absolute=resolve(ROOT,dirname(path),match[1]);
    const assetPath=relative(ROOT,absolute).split(sep).join('/');
    assert.equal(existsSync(absolute),true,assetPath);
    assert.equal(assets.includes('./'+assetPath),true,'Offline asset: '+assetPath);
    modules(assetPath);
  }
}
const themeBackground=read('style.css').match(/:root\{[^}]*background:(#[0-9a-f]{6})/i)?.[1];
assert.ok(themeBackground,'Root background color');
for(const page of PAGES) {
  const source=read(page);
  const game={'index.html':'chain','mine.html':'mine','route.html':'route','lines.html':'lines','number.html':'number','pixel.html':'pixel'}[page];
  const markup=gameMarkup(game);
  assert.ok(!markup.info.includes('id="status"'),page+' no routine status area');
  assert.equal(markup.info.includes('id="preview"'),game==='chain'||game==='route',page+' meaningful progress only');
  assert.ok(markup.notice.includes('id="game-notice"')&&markup.notice.includes('aria-labelledby="notice-title"'),page+' common result modal');
  assert.equal(typeof markup.toolbar,'string',page+' toolbar must be markup, not a browser global');
  assert.ok(markup.toolbar.includes('id="seed"')&&markup.toolbar.includes('id="reset"'),page+' toolbar controls');
  assert.ok(source.includes('<header></header>')&&source.includes('<div class="top-bar"></div>')&&source.includes('<div class="game-info"></div>')&&source.includes('<footer></footer>'),page+' shared placeholders');
  assert.ok(!source.includes('id="seed"')&&!source.includes('id="undo"')&&!source.includes('id="status"'),page+' no duplicate common markup');
  let html=source.replace('<header></header>','<header>'+markup.header+'</header>').replace('<div class="top-bar"></div>','<div class="top-bar">'+markup.toolbar+'</div>').replace('<div class="game-info"></div>','<div class="game-info">'+markup.info+'</div>').replace('<footer></footer>','<footer>'+markup.footer+'</footer>');
  for (const id of ['rules','controls']) {
    html=html.replace('<div class="help-dialog-header"></div>','<div class="help-dialog-header">'+markup.helpHeaders[id]+'</div>');
  }
  if (page==='index.html') {
    assert.ok(!html.includes('id="landing"'),'No landing row readout');
  }
  assert.ok(html.includes('<title>&gt; saeru.'));
  assert.ok(html.includes('<meta name="theme-color" content="'+themeBackground+'">'),page+' theme color');
  assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
  const gameNames={'index.html':'CHAIN','route.html':'ROUTE','mine.html':'MINES','lines.html':'LINES','number.html':'NUMBER','pixel.html':'PIXEL'};
  assert.ok(!/<h1\b/i.test(html),page+' no redundant game heading');
  assert.ok(html.includes('aria-label="'+gameNames[page]+'">'),page+' named game region');
  assert.ok(!html.includes('aria-labelledby="title"'),page+' no stale heading reference');
  const nav=html.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(html.match(/<header>[\s\S]*?<nav class="game-tabs"[\s\S]*?<\/nav><\/header>/),page+' header navigation');
  assert.equal((nav?.match(/<svg\b/g)||[]).length,6);
  assert.deepEqual([...nav.matchAll(/<a\b[^>]*aria-label="([^"]+)"/g)].map(match=>match[1]),['MINES','NUMBER','LINES','PIXEL','CHAIN','ROUTE']);
  assert.ok(!html.includes('<details class="help">'),page+' no old help panels');
  assert.deepEqual([...html.matchAll(/data-help="([^"]+)"/g)].map(match=>match[1]),['rules','controls']);
  for (const [id,label] of [['rules','遊び方'],['controls','操作方法']]) {
    assert.ok(html.includes('aria-label="'+label+'" title="'+label+'" aria-haspopup="dialog" aria-controls="help-'+id+'"'),page+' help button: '+id);
    assert.ok(html.includes('<dialog class="help-dialog" id="help-'+id+'" aria-labelledby="help-'+id+'-title">'),page+' dialog: '+id);
    const dialogLabel=id==='rules'?gameNames[page]+'の'+label:label;
    assert.ok(html.includes('<h2 id="help-'+id+'-title">'+dialogLabel+'</h2>'),page+' dialog label: '+id);
    const dialog=html.split('id="help-'+id+'"')[1].split('</dialog>')[0];
    assert.ok(/<(ul|ol|table)\b/.test(dialog),page+' structured dialog: '+id);
    if (id==='rules') {
      assert.ok(dialog.includes('class="help-goal"')&&dialog.includes('class="help-grid"')&&dialog.includes('<figcaption>'),page+' visual rule example');
    } else {
      assert.ok(dialog.includes('<h3>スマートフォン（タッチ操作）</h3>')&&dialog.includes('<h3>PC</h3>')&&dialog.includes('<kbd>'),page+' separate device controls');
      assert.ok((dialog.match(/class="help-table"/g)||[]).length>=2,page+' separate control tables');
    }
  }
  assert.ok(nav?.includes('aria-label="'+gameNames[page]+'" title="'+gameNames[page]+'" aria-current="page"'));
  for (const name of Object.values(gameNames)) {
    assert.ok(nav?.includes('aria-label="'+name+'"'),page+' menu: '+name);
  }
  for(const target of PAGES.filter(p=>p!==page)) {
    assert.ok(html.includes('href="./'+target+'"'),page+' -> '+target);
  }
  for(const match of html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) {
    assert.ok(assets.includes(match[1]),'Offline asset: '+match[1]);
    assert.ok(existsSync(resolve(ROOT,match[1])),match[1]);
    if(match[1].endsWith('.mjs')) {
      modules(match[1].slice(2));
    }
  }
  const scoreUnits={
    "number.html":{"filled":"Cells","remaining":"Blank","turns":"Turn"},
    "pixel.html":{"filled":"Cells","remaining":"Cross","turns":"Turn"},
    "lines.html":{"score":"Pt.","turns":"Turn","cleared":"Lines"},
    "index.html": {
      "score": "Pt.",
      "lines": "Pcs.",
      "turns": "Turn",
      "hold": "Chain"
    },
    "route.html": {
      "score": "Pt.",
      "turns": "Turn",
      "best": "Combo"
    },
    "mine.html": {
      "remaining": "Mines",
      "opened": "Cells",
      "turns": "Turn"
    }
  };
  for (const [id,unit] of Object.entries(scoreUnits[page])) {
    assert.ok(html.includes('<span class="metric-unit">'+unit+'</span>') && html.match(new RegExp('<strong id="'+id+'">[0-9]+</strong><span class="metric-unit">')),page+' metric: '+id);
  }
  assert.ok(html.includes('v'+VERSION+' · '),page+' version');
  assert.ok(!/data-action=|id="confirm"|id="cancel"/.test(source),page+' no dedicated game action buttons');
  assert.ok(html.indexOf('<div class="game-info">')<html.indexOf('<div class="board-panel">')&&!html.includes('class="game-controls"'),page+' readouts, board, controls order');
  if (page==='mine.html') {
    assert.ok(!html.includes('id="mode"'),'No flag mode button');
    assert.ok(html.includes('長押し'),'Touch gesture documentation');
  }
  const toolbar=html.match(/<div class="top-bar">([\s\S]*?)<section class="/)?.[1];
  assert.ok(toolbar?.includes('class="help-bar"')&&toolbar.includes('class="seed-bar"')&&toolbar.includes('id="seed"')&&toolbar.includes('id="reset"'),page+' shared start toolbar');
  assert.ok(toolbar.indexOf('class="help-bar"')<toolbar.indexOf('class="seed-bar"'),page+' help before seed');
  assert.ok(!toolbar.includes('id="level"'),page+' common toolbar excludes game-specific difficulty');
  if (game==='mine') {
    assert.match(source,/<div class="board-panel">[\s\S]*?<\/div>\s*<div class="mine-settings">[\s\S]*?id="level"/,'MINES difficulty follows the board');
  } else {
    assert.ok(!source.includes('id="level"'),page+' no MINES difficulty');
  }
  assert.ok(/<button id="reset"[^>]*><svg\b/.test(toolbar),page+' play icon');
  assert.ok(toolbar.indexOf('id="reset"')<toolbar.indexOf('id="undo"')&&toolbar.indexOf('id="undo"')<toolbar.indexOf('id="redo"'),page+' shared history order');
  assert.ok(!html.includes('id="help-score"')&&html.includes(game==='mine'?'記録・得点':['number','pixel'].includes(game)?'得点・時間制限なし':'スコア計算'),page+' merged gameplay help');
  assert.ok(assets.includes('./'+page));
}
for(const asset of assets) {
  assert.ok(existsSync(resolve(ROOT,asset)),asset);
}
const manifest=JSON.parse(read('manifest.webmanifest'));
assert.equal(manifest.theme_color,themeBackground);
assert.equal(manifest.background_color,themeBackground);
assert.equal(manifest.short_name,'> saeru.');
assert.equal(manifest.name,manifest.short_name);
assert.equal(manifest.scope,'./');
assert.equal(manifest.start_url,'./');
for(const icon of manifest.icons) {
  assert.ok(assets.includes(icon.src));
  if(icon.type==='image/webp') {
    const webp=readFileSync(resolve(ROOT,icon.src));
    assert.equal(webp.toString('ascii',0,4),'RIFF');
    assert.equal(webp.toString('ascii',8,16),'WEBPVP8 ');
    assert.equal(webp.readUInt16LE(26)&0x3fff,512);
    assert.equal(webp.readUInt16LE(28)&0x3fff,512);
  }
  if(icon.type==='image/png') {
    const png=readFileSync(resolve(ROOT,icon.src));
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    const [width,height]=icon.sizes.split('x').map(Number);
    assert.equal(png.readUInt32BE(16),width);
    assert.equal(png.readUInt32BE(20),height);
  }
}
for(const path of ['block.mjs','block.test.mjs','vendor/matter.mjs','vendor/Matter-LICENSE.txt']) {
  assert.equal(existsSync(resolve(ROOT,path)),false,'Excluded release file: '+path);
  assert.equal(assets.includes('./'+path),false,'Excluded offline asset: '+path);
}
assert.ok(read('chain.html').includes('url=./index.html'));
assert.ok(assets.includes('./game-ui.mjs'));
for (const path of ['app.mjs','mine-ui.mjs','route-ui.mjs','lines-ui.mjs','logic-ui.mjs']) {
  const source=read(path);
  assert.ok(source.includes('setupGameUI();'),path+' mounts shared UI');
  assert.match(source,/import\s*\{[^}]*\bsetupPageLifecycle\b[^}]*\}\s*from\s*['"]\.\/game-ui\.mjs['"]/,path+' imports shared lifecycle');
  assert.ok(source.includes('setupPageLifecycle();'),path+' initializes shared lifecycle');
}
assert.throws(()=>gameMarkup('unknown'),/Unknown game/);
for (const path of ['app.mjs','mine-ui.mjs','route-ui.mjs']) {
  assert.ok(!read(path).includes('端末内に保存済み'),path+' no routine save confirmation');
}
console.log('Application integration tests passed.');
