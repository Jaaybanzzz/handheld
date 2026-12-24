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
emu.setCoreSettings({ autoSaveStateEnable: true, autoSaveStateTimerIntervalSeconds: 30, restoreAutoSaveStateOnLoad: false });

const GAMES = '/data/games/', SAVES = '/data/saves/', STATES = '/data/states/', AUTO = '/autosave/';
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
    const del = document.createElement('button');
    del.className = 'del-btn'; del.textContent = '\u00d7';
    del.setAttribute('aria-label', 'Delete ' + baseName(name));
    del.onclick = () => askDelete(name);
    li.append(b, del);
    return li;
  }));
}

function unlockAudio() { emu.SDL2?.audioContext?.resume?.(); }

function play(name) {
  unlockAudio();
  if (!emu.loadGame(GAMES + name)) return toast('That file could not be started.');
  if (emu.getAutoSaveState() && confirm('Resume where you left off?')) emu.loadAutoSaveState();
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

// Delete. A game's save lives apart from its ROM, so removing the ROM need not touch progress.
// Nothing here is recoverable, so the dialog names the files and defaults to keeping the save.
// shortcut: two ROMs whose names differ only by extension (Zelda.gb / Zelda.gba) share one
// save in mGBA, so "delete game and save" removes both games' progress; split per-extension if that bites.
function gameFiles(name) {
  const base = baseName(name), ls = dir => { try { return emu.FS.readdir(dir); } catch { return []; } };
  return {
    rom: [GAMES + name],
    save: [...ls(SAVES).filter(f => f === base + '.sav' || f === base + '.backup.sav').map(f => SAVES + f),
           ...ls(STATES).filter(f => f.startsWith(base + '.ss')).map(f => STATES + f),
           ...ls(AUTO).filter(f => f.startsWith(base + '_auto')).map(f => AUTO + f)],
  };
}

const delDialog = $('#del');
let pendingDelete = null;

function askDelete(name) {
  const { save } = gameFiles(name);
  pendingDelete = name;
  $('#del-title').textContent = 'Delete ' + baseName(name) + '?';
  $('#del-what').textContent = save.length
    ? `This game has ${save.length} save file${save.length > 1 ? 's' : ''} on this phone. Deleting cannot be undone — export the save first if you want to keep a copy.`
    : 'This game has no save on this phone. Deleting cannot be undone.';
  $('[data-del="all"]').disabled = !save.length;
  delDialog.showModal();
}

delDialog.onclick = async e => {
  const what = e.target.dataset?.del;
  if (!what) return;
  const name = pendingDelete;
  delDialog.close();
  if (what === 'cancel' || !name) return;
  const { rom, save } = gameFiles(name);
  const targets = what === 'all' ? [...rom, ...save] : rom;
  let gone = 0;
  for (const path of targets) {
    try { emu.FS.unlink(path); gone++; } catch (err) { console.warn('could not delete', path, err); }
  }
  await sync();
  renderLibrary();
  toast(gone === targets.length
    ? (what === 'all' ? 'Deleted the game and its saves' : 'Deleted the game, save kept')
    : `Deleted ${gone} of ${targets.length} files`);
};

// Controls
let ffSpeed = 2;
const setFF = on => emu.setFastForwardMultiplier(on ? ffSpeed : 1);
const releaseAll = attachPad($('#pad'),
  b => { unlockAudio(); if (b === 'ff') return setFF(true); navigator.vibrate?.(8); emu.buttonPress(b); },
  b => { if (b === 'ff') return setFF(false); emu.buttonUnpress(b); });
document.addEventListener('dblclick', e => e.preventDefault()); // no double-tap zoom mid-game
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { releaseAll(); setFF(false); emu.forceAutoSaveState(); sync(); }
});

// Menu
const menu = $('#menu');

// Eight state slots. The file's own timestamp is the label, so nothing extra is stored.
const slots = $('#slots');
const statePath = slot => `${STATES}${baseName(emu.gameName)}.ss${slot}`;
const slotWhen = slot => {
  try { return new Date(emu.FS.stat(statePath(slot)).mtime).toLocaleString(); } catch { return null; }
};

function openSlots(mode) {
  $('#slots-title').textContent = mode === 'save' ? 'Save to which slot?' : 'Load from which slot?';
  $('#slot-list').replaceChildren(...Array.from({ length: 8 }, (_, i) => {
    const slot = i + 1, when = slotWhen(slot);
    const b = document.createElement('button');
    b.textContent = `Slot ${slot} — ${when ?? 'empty'}`;
    b.disabled = mode === 'load' && !when;
    b.onclick = async () => {
      if (mode === 'save') {
        if (when && !confirm(`Slot ${slot} already holds a state from ${when}. Overwrite it?`)) return;
        toast(emu.saveState(slot) ? `Saved to slot ${slot}` : 'Save failed');
        await sync();
      } else {
        toast(emu.loadState(slot) ? `Loaded slot ${slot}` : 'Load failed');
      }
      slots.close(); menu.close();
    };
    return b;
  }));
  slots.showModal();
}
$('#slots-cancel').onclick = () => slots.close();
$('#menu-btn').onclick = () => { emu.pauseGame(); menu.showModal(); };
menu.addEventListener('close', () => { if (!$('#player').hidden) emu.resumeGame(); });
menu.onclick = async e => {
  const act = e.target.dataset?.act;
  if (!act) return;
  if (act === 'resume') menu.close();
  if (act === 'save-state') openSlots('save');
  if (act === 'load-state') openSlots('load');
  if (act === 'export-save') exportSave();
  if (act === 'import-save') $('#save-input').click();
  if (act === 'fast') {
    ffSpeed = ffSpeed === 2 ? 3 : ffSpeed === 3 ? 4 : 2;
    e.target.textContent = `Fast-forward speed: ${ffSpeed}×`;
  }
  if (act === 'theme') openThemes();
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

// Themes. The choice is a single attribute on <html>; every colour in style.css reads from it.
const THEMES = [
  { id: 'noir',  name: 'Noir',  dot: '#ff2d4a' },
  { id: 'ice',   name: 'Ice',   dot: '#00c8f0' },
  { id: 'slate', name: 'Slate', dot: '#6b5cff' },
  { id: 'dmg',   name: 'DMG',   dot: '#8e2b5e' },
];
const themeDialog = $('#themes');

function applyTheme(id) {
  document.documentElement.dataset.theme = id;
  try { localStorage.theme = id; } catch {}                 // private mode can refuse storage
  // the body paints a gradient, so its computed backgroundColor is transparent: read the token
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (bg) document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
}

function openThemes() {
  const current = document.documentElement.dataset.theme;
  $('#theme-list').replaceChildren(...THEMES.map(t => {
    const b = document.createElement('button');
    const dot = document.createElement('span');
    dot.className = 'swatch'; dot.style.background = t.dot;
    b.append(dot, t.name);
    if (t.id === current) b.setAttribute('aria-current', 'true');
    b.onclick = () => { applyTheme(t.id); openThemes(); };   // redraw so the tick moves
    return b;
  }));
  if (!themeDialog.open) themeDialog.showModal();
}
$('#themes-close').onclick = () => themeDialog.close();
$('#lib-theme').onclick = openThemes;

applyTheme((() => { try { return localStorage.theme || 'noir'; } catch { return 'noir'; } })());

renderLibrary();
