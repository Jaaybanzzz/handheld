// Touch → button set. Every frame of touch input recomputes the whole pressed set from all
// fingers, so sliding a thumb from B to A, or around the d-pad, works like a real pad.

const SECTORS = [['right'], ['right', 'down'], ['down'], ['down', 'left'],
  ['left'], ['left', 'up'], ['up'], ['up', 'right']];

// dx/dy from the d-pad centre (screen coords, +y is down). 8-way, with a dead zone in the middle.
export function dirsFor(dx, dy, dead) {
  if (Math.hypot(dx, dy) < dead) return [];
  return SECTORS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
}

export function attachPad(pad, press, unpress) {
  const fingers = new Map();
  let held = new Set();
  const dpad = pad.querySelector('#dpad');

  function update() {
    const now = new Set();
    for (const { x, y } of fingers.values()) {
      const el = document.elementFromPoint(x, y)?.closest('[data-btn]');
      if (!el || !pad.contains(el)) continue;
      if (el === dpad) {
        const r = el.getBoundingClientRect();
        dirsFor(x - r.left - r.width / 2, y - r.top - r.height / 2, r.width * 0.12).forEach(d => now.add(d));
      } else now.add(el.dataset.btn);
    }
    for (const b of now) if (!held.has(b)) press(b);
    for (const b of held) if (!now.has(b)) unpress(b);
    held = now;
    pad.querySelectorAll('[data-btn]').forEach(el => el.classList.toggle('down', now.has(el.dataset.btn)));
    for (const d of ['up', 'left', 'right']) dpad.classList.toggle(d, now.has(d));
    dpad.classList.toggle('down-dir', now.has('down'));
  }

  const move = e => { if (fingers.has(e.pointerId) || e.type === 'pointerdown') { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); update(); } };
  const lift = e => { if (fingers.delete(e.pointerId)) update(); };
  pad.addEventListener('pointerdown', e => { if (e.target.closest('[data-btn]')) { e.preventDefault(); move(e); } });
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);
  // Releases everything if the app is backgrounded mid-press, so no button sticks down.
  return () => { fingers.clear(); update(); };
}
