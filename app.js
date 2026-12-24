import mGBA from './mgba/mgba.wrapper.js';
import { attachPad } from './input.js';

const $ = s => document.querySelector(s);
const status = t => { $('#status').textContent = t; };
let toastTimer;
const toast = t => { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600); };

// The threaded core needs SharedArrayBuffer, which needs cross-origin isolation.
// Static hosts can't send those headers, so sw.js adds them; the first visit reloads once.
const swOk = await navigator.serviceWorker?.register('sw.js').then(() => true, e => { console.warn(e); return false; });
if (swOk) {
  if (!crossOriginIsolated && !sessionStorage.coiReload) {
    await navigator.serviceWorker.ready;
    sessionStorage.coiReload = '1';
    location.reload();
    await new Promise(() => {});
  }
}
if (!crossOriginIsolated) {
  status('This browser blocked what the emulator needs to run. Open this link in Safari on iPhone, or in Chrome or Edge.');
  throw new Error('not cross-origin isolated');
}
navigator.storage?.persist?.(); // ask iOS not to evict saves

const emu = await mGBA({ canvas: $('#canvas') });
await emu.FSInit();

// Persist the in-memory file system to IndexedDB shortly after the game writes its save.
let syncTimer;
const sync = () => emu.FSSync().catch(e => toast('Could not store save: ' + e.message));
const syncSoon = () => { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 500); };
emu.addCoreCallbacks({ saveDataUpdatedCallback: syncSoon });

const GAMES = '/data/games/';
const kind = n => ({ gba: 'GBA', gbc: 'GBC', gb: 'GB' })[n.split('.').pop().toLowerCase()] ?? 'ZIP';
const baseName = p => p.split('/').pop().replace(/\.[^.]+$/, '');

function renderLibrary() {
  const roms = emu.listRoms().filter(n => n !== '.' && n !== '..').sort();
  status(roms.length ? '' : 'No games yet. Tap “+ Add game” and pick a .gba, .gbc or .gb file.');
  $('#games').replaceChildren(...roms.map(name => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    const tag = document.createElement('span');
    tag.className = 'tag'; tag.textContent = kind(name);
    b.append(tag, baseName(name));
    b.onclick = () => play(name);
    li.append(b);
    return li;
  }));
}

function unlockAudio() { emu.SDL2?.audioContext?.resume?.(); }

function play(name) {
  unlockAudio();
  if (!emu.loadGame(GAMES + name)) return toast('That file could not be started.');
  $('#menu-title').textContent = baseName(name);
  $('#library').hidden = true;
  $('#player').hidden = false;
}

async function quit() {
  emu.quitGame();
  await sync();
  $('#player').hidden = true;
  $('#library').hidden = false;
  renderLibrary();
}

// Add a game
$('#add-game').onclick = () => $('#rom-input').click();
$('#rom-input').onchange = e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!/\.(gba|gbc|gb|zip|7z)$/i.test(file.name)) return toast('Pick a .gba, .gbc, .gb or .zip file.');
  emu.uploadRom(file, async () => { await sync(); renderLibrary(); toast('Added ' + baseName(file.name)); });
};

// Controls
const releaseAll = attachPad($('#pad'), b => { unlockAudio(); emu.buttonPress(b); }, b => emu.buttonUnpress(b));
document.addEventListener('dblclick', e => e.preventDefault()); // no double-tap zoom mid-game
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { releaseAll(); sync(); }
});

// Menu
const menu = $('#menu');
let fast = false;
$('#menu-btn').onclick = () => { emu.pauseGame(); menu.showModal(); };
menu.addEventListener('close', () => { if (!$('#player').hidden) emu.resumeGame(); });
menu.onclick = async e => {
  const act = e.target.dataset?.act;
  if (!act) return;
  if (act === 'resume') menu.close();
  if (act === 'save-state') { emu.saveState(1) ? toast('State saved') : toast('Save state failed'); await sync(); menu.close(); }
  if (act === 'load-state') { emu.loadState(1) ? toast('State loaded') : toast('No saved state yet'); menu.close(); }
  if (act === 'export-save') exportSave();
  if (act === 'import-save') $('#save-input').click();
  if (act === 'fast') {
    fast = !fast;
    emu.setFastForwardMultiplier(fast ? 3 : 1);
    e.target.textContent = 'Fast forward: ' + (fast ? '3×' : 'off');
  }
  if (act === 'quit') { menu.close(); quit(); }
};

// Export: the in-game save (battery save, the same .sav a real cart holds), via the iOS share sheet.
function exportSave() {
  const bytes = emu.getSave();
  if (!bytes) return toast('No save yet. Save inside the game first.');
  const file = new File([bytes], baseName(emu.gameName) + '.sav', { type: 'application/octet-stream' });
  if (navigator.canShare?.({ files: [file] })) {
    navigator.share({ files: [file] }).catch(() => {});
  } else {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
}

// Import: a friend's .sav replaces this game's save. The old one is kept as <game>.backup.sav.
const MAX_SAVE = 1 << 20; // real GB/GBA saves are at most 128 KB (+ RTC footer)
$('#save-input').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!file.size || file.size > MAX_SAVE) return toast('That does not look like a save file.');
  if (!confirm(`Replace your save for ${baseName(emu.gameName)} with "${file.name}"?\nYour current save is kept as a backup.`)) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const game = emu.gameName, save = emu.saveName;
  emu.quitGame();
  if (emu.FS.analyzePath(save).exists) emu.FS.writeFile(save.replace(/\.sav$/, '.backup.sav'), emu.FS.readFile(save));
  emu.FS.writeFile(save, bytes);
  await sync();
  emu.loadGame(game); // restart so the core reads the new save, like swapping carts
  menu.close();
  toast('Save imported. The game restarted with it.');
};

renderLibrary();
