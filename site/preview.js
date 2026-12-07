// The hero preview: a pretend video that takes Tempo's real shortcuts. The keys
// under it and the same keys on a keyboard change how fast the scene plays.
const demo = document.querySelector('.demo');
const controls = document.querySelector('.preview-controls');
const caption = document.querySelector('.preview figcaption');
const rate = demo.querySelector('.rate');
const time = demo.querySelector('.time');

const STEP = 0.5;
const PREFERRED = 1.8;
const SLOWEST = 0.1;
const FASTEST = 16;
const LENGTH = 240;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const motions = demo.getAnimations({ subtree: true });
const playhead = demo.querySelector('.fill').getAnimations()[0];
const format = (speed) => `${Math.round(speed * 100) / 100}×`;
const clamp = (speed) => Math.round(Math.min(FASTEST, Math.max(SLOWEST, speed)) * 100) / 100;

let speed = 1;
let earlier = 1;

function setSpeed(next) {
  speed = clamp(next);
  rate.textContent = format(speed);
  for (const motion of motions) motion.playbackRate = speed;
  if (!still) rate.animate([{ transform: 'scale(1.22)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
}

function seek(seconds) {
  if (playhead) playhead.currentTime = Math.max(0, playhead.currentTime + seconds * 1000);
  showTime();
}

function showTime() {
  const at = Math.floor(((playhead?.currentTime ?? 0) / 1000) % LENGTH);
  time.textContent = `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')} / 4:00`;
}

const shortcuts = {
  d() {
    setSpeed(speed + STEP);
    return speed === FASTEST ? `${format(speed)} is as fast as Tempo goes.` : `Faster. Playing at ${format(speed)}.`;
  },
  s() {
    setSpeed(speed - STEP);
    return speed === SLOWEST ? `${format(speed)} is as slow as Tempo goes.` : `Slower. Playing at ${format(speed)}.`;
  },
  r() {
    if (speed !== 1) {
      earlier = speed;
      setSpeed(1);
      return `Back to 1×. Press R again to return to ${format(earlier)}.`;
    }
    setSpeed(earlier);
    return `Playing at ${format(speed)} again.`;
  },
  g() {
    setSpeed(speed === PREFERRED ? 1 : PREFERRED);
    return speed === PREFERRED ? `Your preferred speed, ${format(speed)}.` : 'Back to 1×.';
  },
  x() {
    seek(10);
    return 'Forward 10 seconds.';
  },
  z() {
    seek(-10);
    return 'Back 10 seconds.';
  },
  v() {
    const hidden = demo.classList.toggle('bare');
    return hidden ? 'Speed hidden. Press V to show it again.' : 'Speed shown.';
  },
};

function press(key) {
  const run = shortcuts[key];
  if (!run) return false;
  caption.textContent = run();
  return true;
}

controls.hidden = false;
caption.textContent = matchMedia('(hover: hover) and (pointer: fine)').matches
  ? 'Press D or S on your keyboard, or click a key.'
  : 'Tap a key to change the speed.';

for (const el of document.querySelectorAll('.preview [data-key]')) {
  el.addEventListener('click', () => press(el.dataset.key));
}

document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const key = event.key.toLowerCase();
  if (!press(key)) return;
  const button = controls.querySelector(`[data-key="${key}"]`);
  if (!button) return;
  button.classList.add('down');
  setTimeout(() => button.classList.remove('down'), 140);
});

setInterval(showTime, 250);

// Safari visitors get the Safari download as the main button.
if (/^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent)) {
  for (const link of document.querySelectorAll('[data-browser]')) {
    link.classList.toggle('cta', link.dataset.browser === 'safari');
  }
}
