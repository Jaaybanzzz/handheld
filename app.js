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

// Each game is shown as a catalogue entry: a drawn cartridge plus its details. The cartridge is
// CSS, not artwork, so any ROM added gets one without a lookup or a download.
const PLAYED = 'lp:';
const fileSize = path => { try { return emu.FS.stat(path).size; } catch { return 0; } };
const humanSize = b => b >= 1048576 ? Math.round(b / 1048576) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';

function playedAgo(base) {
  const t = Number(localStorage.getItem(PLAYED + base));
  if (!t) return 'UNPLAYED';
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days <= 0) return 'PLAYED TODAY';
  if (days === 1) return 'YESTERDAY';
  if (days < 30) return days + ' DAYS AGO';
  const months = Math.floor(days / 30);
  return months + (months > 1 ? ' MONTHS AGO' : ' MONTH AGO');
}

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

function renderLibrary() {
  const roms = emu.listRoms().filter(n => n !== '.' && n !== '..').sort();
  status(roms.length ? '' : 'No games yet. Tap \u201c+ Add game\u201d and pick a .gba, .gbc or .gb file.');
  $('#games').replaceChildren(...roms.map(name => {
    const base = baseName(name), sys = kind(name);
    const li = document.createElement('li');

    const b = el('button', 'game');
    const cart = el('span', 'cart');
    cart.dataset.sys = sys;
    cart.setAttribute('aria-hidden', 'true');
    const info = el('span', 'game-info');
    info.append(el('span', 'game-name', base));
    const saved = gameFiles(name).save.length > 0;
    const meta = el('span', 'game-meta');
    const row = parts => { const r = el('span', 'meta-row'); for (const p of parts) r.append(el('span', 'm', p)); return r; };
    meta.append(row([sys, humanSize(fileSize(GAMES + name))]),
                row([saved ? 'SAVED' : 'NO SAVE', playedAgo(base)]));
    if (saved) meta.classList.add('has-save');
    info.append(meta);
    b.append(cart, info);
    b.onclick = () => play(name);

    const del = el('button', 'del-btn', '\u00d7');
    del.setAttribute('aria-label', 'Delete ' + base);
    del.onclick = () => askDelete(name);
    li.append(b, del);
    return li;
  }));
}

function unlockAudio() { emu.SDL2?.audioContext?.resume?.(); }

function play(name) {
  unlockAudio();
  if (!emu.loadGame(GAMES + name)) return toast('That file could not be started.');
  localStorage.setItem(PLAYED + baseName(name), Date.now());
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
  try { return new Date(emu.FS.stat(statePath(slot)).mtime); } catch { return null; }
};
// The slot list is a catalogue line, so it gets a compact stamp; the overwrite warning keeps the full one.
const stamp = d => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }).toUpperCase() +
  ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).toUpperCase();

function openSlots(mode) {
  $('#slots-title').textContent = mode === 'save' ? 'Save to which slot?' : 'Load from which slot?';
  $('#slot-list').replaceChildren(...Array.from({ length: 8 }, (_, i) => {
    const slot = i + 1, when = slotWhen(slot);
    const b = document.createElement('button');
    b.append(el('span', 'slot-n', 'Slot ' + slot), el('span', 'slot-when', when ? stamp(when) : 'EMPTY'));
    b.disabled = mode === 'load' && !when;
    b.onclick = async () => {
      if (mode === 'save') {
        if (when && !confirm(`Slot ${slot} already holds a state from ${when.toLocaleString()}. Overwrite it?`)) return;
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

// Themes: two axes, so bodies and button colours can be mixed. Both are plain
// attributes on <html>; every colour in style.css reads the variables they set.
const SHELLS = [
  { id: 'noir',    name: 'Noir',    dot: '#0b0b0e' },
  { id: 'slate',   name: 'Slate',   dot: '#262935' },
  { id: 'dmg',     name: 'DMG',     dot: '#c9c5b4' },
  { id: 'midnight',name: 'Midnight',dot: '#101a3a' },
  { id: 'plum',    name: 'Plum',    dot: '#2a1038' },
  { id: 'forest',  name: 'Forest',  dot: '#0d2420' },
  { id: 'clay',    name: 'Clay',    dot: '#3a2118' },
  { id: 'cloud',   name: 'Cloud',   dot: '#e8e6e1' },
];
const BUTTONS = [
  { id: 'red',    name: 'Red',    dot: '#ff2d4a' },
  { id: 'cyan',   name: 'Cyan',   dot: '#00e5ff' },
  { id: 'lime',   name: 'Lime',   dot: '#8bff3c' },
  { id: 'violet', name: 'Violet', dot: '#a855ff' },
  { id: 'amber',  name: 'Amber',  dot: '#ffb020' },
  { id: 'pink',   name: 'Pink',   dot: '#ff47b0' },
  { id: 'teal',   name: 'Teal',   dot: '#00e0a4' },
  { id: 'indigo', name: 'Indigo', dot: '#6b5cff' },
];
const PRESETS = [
  { name: 'Noir',      shell: 'noir',     buttons: 'red' },
  { name: 'Ice',       shell: 'noir',     buttons: 'cyan' },
  { name: 'Classic',   shell: 'slate',    buttons: 'indigo' },
  { name: 'DMG',       shell: 'dmg',      buttons: 'violet' },
  { name: 'Vapor',     shell: 'plum',     buttons: 'pink' },
  { name: 'Toxic',     shell: 'forest',   buttons: 'lime' },
  { name: 'Sunset',    shell: 'clay',     buttons: 'amber' },
  { name: 'Deep Sea',  shell: 'midnight', buttons: 'teal' },
  { name: 'Hazard',    shell: 'noir',     buttons: 'amber' },
  { name: 'Orchid',    shell: 'plum',     buttons: 'violet' },
  { name: 'Paper',     shell: 'cloud',    buttons: 'red' },
  { name: 'Mint',      shell: 'cloud',    buttons: 'teal' },
];

const theme = { shell: 'noir', buttons: 'red' };

function applyTheme() {
  const root = document.documentElement;
  root.dataset.shell = theme.shell;
  root.dataset.buttons = theme.buttons;
  try { localStorage.theme = JSON.stringify(theme); } catch {}   // private mode can refuse
  // Read --bg, not the computed background: the body paints a gradient, whose
  // backgroundColor is transparent, and theme-color must be a real colour.
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  if (bg) document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
}

const swatch = (item, selected, onPick) => {
  const b = document.createElement('button');
  b.className = 'tp-opt';
  const dot = document.createElement('span');
  dot.className = 'tp-dot'; dot.style.background = item.dot;
  b.append(dot, item.name);
  if (selected) b.setAttribute('aria-current', 'true');
  b.onclick = () => { onPick(); applyTheme(); renderThemes(); navigator.vibrate?.(8); };
  return b;
};

function renderThemes() {
  $('#preset-list').replaceChildren(...PRESETS.map(p => {
    const on = p.shell === theme.shell && p.buttons === theme.buttons;
    const item = { name: p.name, dot: BUTTONS.find(b => b.id === p.buttons).dot };
    const b = swatch(item, on, () => { theme.shell = p.shell; theme.buttons = p.buttons; });
    b.firstChild.style.boxShadow = `inset 0 0 0 7px ${SHELLS.find(s => s.id === p.shell).dot}`;
    return b;
  }));
  $('#shell-list').replaceChildren(...SHELLS.map(sh =>
    swatch(sh, sh.id === theme.shell, () => { theme.shell = sh.id; })));
  $('#button-list').replaceChildren(...BUTTONS.map(bt =>
    swatch(bt, bt.id === theme.buttons, () => { theme.buttons = bt.id; })));
}

const themesScreen = $('#themes');
$('#lib-theme').onclick = () => { renderThemes(); $('#library').hidden = true; themesScreen.hidden = false; };
$('#themes-back').onclick = () => { themesScreen.hidden = true; $('#library').hidden = false; };

try { Object.assign(theme, JSON.parse(localStorage.theme || '{}')); } catch {}
if (!SHELLS.some(s => s.id === theme.shell)) theme.shell = 'noir';
if (!BUTTONS.some(b => b.id === theme.buttons)) theme.buttons = 'red';
applyTheme();

// iOS can leave the page offset after a rotation, which shunts the screen up.
const repin = () => window.scrollTo(0, 0);
addEventListener('orientationchange', () => setTimeout(repin, 150));
visualViewport?.addEventListener('resize', repin);

renderLibrary();
