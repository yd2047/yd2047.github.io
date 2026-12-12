const names = ['交织的命运：建筑工地作为社会织理的隐喻', '以动植物作为第一视角', '植感视叙', 'Dancewest品牌与用户体验优化'];
const $ = selector => document.querySelector(selector);
const reel = $('.reel');
const index = $('.index');
const pause = $('.pause');
const dialog = $('dialog');
const expand = $('.expand');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches;
const returnWork = Number(new URLSearchParams(location.search).get('work'));
let position = returnWork >= 1 && returnWork <= names.length && Number.isInteger(returnWork) ? returnWork - 1 : 0;
let target = null;
let holdUntil = 0;
let drag = null;
let slideSize = 1;
let rowSize = 54;
let reelHeight = 1;
let focusedClock = false;
const labels = [];
const slides = [];
const wrap = (value, total) => ((value % total) + total) % total;
const nearest = (value, total) => wrap(value + total / 2, total) - total / 2;
function workNumber(index) {
  return String(index + 1).padStart(2, '0');
}
function select(i) {
  target = position + nearest(i - position, names.length);
  if (reduced.matches) position = target;
  holdUntil = performance.now() + 4200;
}
for (const [i, name] of names.entries()) {
  const label = document.createElement('button');
  label.className = 'index-item';
  label.textContent = workNumber(i) + '｜' + name;
  label.onclick = () => select(i);
  index.append(label);
  labels.push(label);
}
// Repeated colour fields keep the vertical strip filled across the loop boundary.
for (let n = 0; n < 16; n++) {
  const i = n % names.length;
  const panel = document.createElement('a');
  const number = workNumber(i);
  panel.href = 'works/' + number + '/index.html';
  panel.draggable = false;
  panel.setAttribute('aria-label', '打开作品：' + names[i]);
  panel.className = 'slide color' + i;
  panel.innerHTML = '<span class="number mono">' + number + '</span>';
  reel.insertBefore(panel, pause);
  slides.push(panel);
}
function measure() {
  slideSize = slides[0].getBoundingClientRect().height || 1;
  reelHeight = reel.clientHeight;
  rowSize = Math.max(40, ...labels.map(button => button.offsetHeight + 6));
}
function render() {
  const current = wrap(Math.round(position), names.length);
  for (const [i, label] of labels.entries()) {
    const offset = nearest(i - position, names.length);
    label.style.transform = 'translateY(calc(-50% + ' + offset * rowSize + 'px))';
    label.style.opacity = String(Math.max(.12, 1 - Math.abs(offset) * .73));
    label.setAttribute('aria-current', String(i === current));
  }
  for (const [i, slide] of slides.entries()) {
    const offset = nearest(i - position, slides.length);
    const visible = Math.abs(offset) * slideSize < (reelHeight + slideSize) / 2 - 1;
    if (slide.inert === visible) slide.inert = !visible;
    slide.style.transform = 'translateY(' + ((offset - .5) * slideSize) + 'px)';
  }
}
function refreshPause() {
  pause.setAttribute('aria-pressed', String(paused));
  pause.title = paused ? '继续自动滚动' : '暂停自动滚动';
  pause.setAttribute('aria-label', pause.title);
}
pause.onclick = () => { paused = !paused; refreshPause(); };
reduced.addEventListener('change', () => { paused = reduced.matches; refreshPause(); });
new ResizeObserver(() => { measure(); render(); }).observe(document.querySelector('main'));
measure();
refreshPause();
let previous = 0;
function frame(now) {
  const dt = Math.min(60, now - previous);
  previous = now;
  if (target !== null) {
    position += (target - position) * (1 - Math.exp(-dt / 90));
    if (Math.abs(target - position) < .002) { position = target; target = null; }
  } else if (!paused && !drag && now > holdUntil && !focusedClock && !dialog.open && !document.hidden && !reel.querySelector('.slide:focus-visible') && !index.matches(':focus-within') && !index.matches(':hover')) {
    position += dt / 13000;
  }
  render();
  updateClock(now, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
function move(delta) {
  target = null;
  position += delta;
  holdUntil = performance.now() + 2800;
}
document.querySelector('main').addEventListener('wheel', event => {
  if (focusedClock || dialog.open || event.ctrlKey || !event.deltaY) return;
  event.preventDefault();
  const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? reel.clientHeight : 1;
  move(event.deltaY * scale / slideSize);
}, { passive: false });
for (const area of [reel, index]) {
  let suppressClick = false;
  area.addEventListener('click', event => {
    if (suppressClick && event.detail !== 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    suppressClick = false;
  }, true);
  area.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('.pause')) return;
    suppressClick = false;
    drag = { id:event.pointerId, start:event.clientY, y:event.clientY, moved:false };
  });
  area.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(event.clientY - drag.start) < 4) return;
    drag.moved = true;
    suppressClick = true;
    area.setPointerCapture(event.pointerId);
    move((drag.y - event.clientY) / (area === reel ? slideSize : rowSize));
    drag.y = event.clientY;
  });
  area.addEventListener('pointerup', event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.moved) select(Math.round(position));
    drag = null;
  });
}
window.addEventListener('pointerup', () => { drag = null; });
window.addEventListener('pointercancel', () => { drag = null; });
document.addEventListener('keydown', event => {
  if (dialog.open || focusedClock || !['ArrowUp','ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  select(Math.round(target ?? position) + (event.key === 'ArrowDown' ? 1 : -1));
});
const homeButton = $('#home');
const aboutButton = $('#about');
aboutButton.onclick = () => {
  dialog.showModal();
  homeButton.removeAttribute('aria-current');
  aboutButton.setAttribute('aria-current', 'true');
};
dialog.addEventListener('close', () => {
  aboutButton.removeAttribute('aria-current');
  homeButton.setAttribute('aria-current', 'page');
});
$('.close').onclick = () => dialog.close();
dialog.addEventListener('click', e => {
  const r = dialog.getBoundingClientRect();
  if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
});
homeButton.onclick = () => select(0);
function focusClock(active) {
  focusedClock = active;
  document.body.classList.toggle('focus-view', active);
  expand.setAttribute('aria-pressed', String(active));
  expand.title = active ? '返回作品集' : '专注看钟';
  expand.setAttribute('aria-label', expand.title);
  reel.inert = active;
}
expand.onclick = () => focusClock(!focusedClock);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && focusedClock) focusClock(false); });
const hands = [...document.querySelectorAll('.hand')];
const digital = $('.stamp');
const formatter = new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Shanghai',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit' });
let timer;
function liveAngles(timestamp = Date.now()) {
  const seconds = timestamp / 1000 + 8 * 3600;
  return [(seconds % 43200) / 120, (seconds % 3600) / 10, (seconds % 60) * 6];
}

function updateClock(now, dt) {
  const angles = liveAngles();
  hands.forEach((hand,i) => hand.style.setProperty('--angle', angles[i] + 'deg'));
  if (entrancePlayed && now >= particlesStart && !document.hidden && !dialog.open) {
    fallingPieces.update(dt/1000, angles, reduced.matches);
  }
}

const fallingPieces = createFallingPieces($('.falling-pieces'), hands);
const clockField = $('.field');
function withPieceCoordinates(event, action) {
  if (event.target.closest('button, a') || reduced.matches) return false;
  const bounds = clockField.getBoundingClientRect();
  return action(event.clientX - bounds.left, event.clientY - bounds.top);
}
clockField.addEventListener('pointermove', event => {
  clockField.classList.toggle('piece-hover', Boolean(withPieceCoordinates(event, fallingPieces.hasPieceAt)));
});
clockField.addEventListener('pointerleave', () => clockField.classList.remove('piece-hover'));
clockField.addEventListener('click', event => {
  withPieceCoordinates(event, fallingPieces.breakAt);
  clockField.classList.remove('piece-hover');
});
let particlesStart = Infinity;
let entrancePlayed = false;
let entranceAnimations = [];
function playEntrance() {
  if (document.hidden || entrancePlayed) return;
  entrancePlayed = true;
  const duration = reduced.matches ? 0 : 1650;
  particlesStart = performance.now() + duration;
  if (reduced.matches) return;
  const landing = liveAngles(Date.now() + duration);
  const transform = angle => 'translate(-50%, -100%) rotate(' + angle + 'deg)';
  entranceAnimations = hands.map((hand, i) => {
    const start = [-40, 35, 130][i];
    const sweep = 360 + wrap(landing[i] - start, 360);
    return hand.animate([
      { transform: transform(start) },
      { transform: transform(start + sweep) }
    ], { duration, easing: 'cubic-bezier(.40, .02, .13, 1)' });
  });
}
reduced.addEventListener('change', () => {
  if (!reduced.matches) return;
  entranceAnimations.forEach(animation => animation.cancel());
});
function tick() {
  clearTimeout(timer);
  const now = new Date();
  const time = formatter.format(now);
  digital.textContent = '[' + time + ']';
  digital.dateTime = now.toISOString();
  if (!document.hidden) timer = setTimeout(tick, 1004 - Date.now() % 1000);
}
tick();
updateClock(performance.now(), 0);
playEntrance();
document.addEventListener('visibilitychange', tick);
document.addEventListener('visibilitychange', playEntrance);
