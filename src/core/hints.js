// What to call a button: it depends on the computer and on what the player touched last.

/** Tests change this to check the other system. */
export const system = { mac: globalThis.ftr?.platform === 'darwin' || /mac/i.test(globalThis.navigator?.platform ?? '') };

/** Names of the bottom, right, left and top button, then pause. The order is the same on every pad, the names are not. */
export const PADS = {
  xbox: ['A', 'B', 'X', 'Y', 'MENU'],
  playstation: ['CROSS', 'CIRCLE', 'SQUARE', 'TRIANGLE', 'OPTIONS'],
  nintendo: ['B', 'A', 'Y', 'X', '+'],
};
export function padKind(id = '') {
  if (/057e|nintendo|joy-?con|pro controller/i.test(id)) return 'nintendo';
  if (/054c|sony|playstation|dualshock|dualsense/i.test(id)) return 'playstation';
  return 'xbox';
}
/** Which face button says yes in a menu, and which goes back. On a Nintendo pad A is on the right. */
export const menuButtons = (kind) => (kind === 'nintendo' ? { ok: 1, back: 0 } : { ok: 0, back: 1 });

/** The words that {TOKENS} in a sign or a menu stand for. device is 'keys', 'touch' or a kind of pad. */
export function words(device) {
  if (device === 'touch') return { MOVE: 'STICK', JUMP: 'A', ATTACK: 'B', OK: 'TAP', BACK: 'BACK', PAUSE: 'PAUSE' };
  const p = PADS[device];
  if (!p) return { MOVE: 'ARROWS', JUMP: 'SPACE', ATTACK: 'X', OK: 'ENTER', BACK: 'ESC', PAUSE: 'ESC' };
  const { ok, back } = menuButtons(device);
  return { MOVE: 'STICK', JUMP: p[ok], ATTACK: p[2], OK: p[ok], BACK: p[back], PAUSE: p[4] };
}
export const TOKENS = Object.keys(words('keys'));
/** The bottom line of a menu for fingers: a tap does it, and BACK is a row like any other. */
export const tapped = (s) => s.split('   ').filter((t) => !/^\{(BACK|PAUSE)\}/.test(t)).join('   ').replace('LEFT AND RIGHT', '{OK}');
export const fill = (s, device) => { const w = words(device); return String(s).replace(/\{(\w+)\}/g, (all, k) => w[k.toUpperCase()] ?? all); };

/** The key that goes with letters for shortcuts: Command on a Mac, Ctrl everywhere else. */
export const isMod = (e) => (system.mac ? e.metaKey : e.ctrlKey);
/** Tool shortcuts. Mac keyboards use the F row for brightness and volume, so there Command and the number do the same. */
export const toolKey = (n) => (system.mac ? 'CMD+' : 'F') + n;
/** Which tool key was pressed: 1 to 9, or 0. */
export function toolNumber(e) {
  if (e.altKey) return 0;
  if (system.mac && e.metaKey && !e.ctrlKey) return /^Digit[1-9]$/.test(e.code) ? +e.code[5] : 0;
  return /^F[1-9]$/.test(e.key) ? +e.key[1] : 0;
}
export const fullscreenKey = () => (system.mac ? 'CTRL+CMD+F' : 'F11');
/** 'Ctrl+S' as this computer writes it. */
export const combo = (s) => (system.mac ? s.replace(/Ctrl\+?/g, '⌘').replace(/Alt\+?/g, '⌥').replace(/Shift\+(?=\w\b)/g, '⇧').replace(/\bF([1-9])\b/g, '⌘$1') : s);
