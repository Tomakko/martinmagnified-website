/* The flight: name -> Polyphera -> Jungle Juice -> Reflection -> video -> about. */
const add = (id, html) => { const s = document.createElement('section'); s.className = 'scene'; s.id = id; s.innerHTML = html; stage.append(s); };
MM.ALBUMS.forEach((a, i) => add('s' + (i + 1), `<div class="art"><img src="${a.cover}" alt="${a.title} cover art"></div>
  <div class="copy ${a.id === 'jungle' ? 'right' : ''}"><div class="panel"><h2>${a.title}</h2><div data-player="${a.id}"></div></div></div>`));
add('s4', `<div class="copy"><div class="film"><h2>This Is How I Make My Music</h2>
  <div class="frame"><div data-video-slot></div><button class="shield" id="shield" aria-label="Play the video"></button></div></div></div>`);

add('s5', `<div class="copy"><div class="about">
  <div><h2>About Me</h2>
    <p>I'm Martin Magnified, a musician from Hamburg.<br>
      I play melodic, danceable music across electronic genres.<br>
      My music takes shape live on synthesizers, built around loops and improvisation.<br>
      It never sounds the same twice.<br>
      And it's best when shared.</p></div>
  <div><h2>Love to Hear From You</h2>
    <p>Write me at<br><a class="mail" href="mailto:martin.magnified@gmail.com">martin.magnified@gmail.com</a></p></div></div></div>`);

const labels = ['Start', ...MM.ALBUMS.map(a => a.title), 'Video', 'About Me'];
const VIDEO_STOP = 4;
const N = labels.length - 1;
const range = () => track.offsetHeight - innerHeight;
const go = i => flat ? flyTo(i) : scrollTo({ top: range() * Math.min(N, Math.max(0, i)) / N, behavior: MM.reduced ? 'auto' : 'smooth' });
stops.innerHTML = labels.map(l => `<button aria-label="${l}"><span>${l}</span></button>`).join('');
[...stops.children].forEach((b, i) => b.onclick = () => go(i));

const scenes = [...document.querySelectorAll('.scene')];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
// Each stop holds still for a while, then the camera dives to the next one.
const hold = p => { const i = Math.floor(p); return i + smooth((p - i - .315) / .37); };
const target = () => flat ? goal : hold(clamp(scrollY / range()) * N);

let pos = 0, speed = 0, shown = -1, arrival;
let flat, fly; // see setMode
// Phones and tablets: one swipe is one stop, flown in one go.
const FLIGHT = 1300; // ms
let goal = 0, from = 0, took = 1;
function flyTo(i) {
  i = Math.min(N, Math.max(0, i)); if (i === goal) return;
  from = pos; goal = i; took = 0;
  if (MM.reduced) { pos = goal; render(pos); repaint(); }
}
const step = n => { if (took > .6) flyTo(goal + n); }; // a swipe during the flight must not skip a stop
onward.onclick = () => step(1);             // phones and tablets: arrow to the next stop
function render(p) {
  scenes.forEach((s, i) => {
    const d = p - i;                         // <0 still ahead, >0 already flown through
    const first = i === 1;                   // Polyphera is the distant galaxy behind the name
    const on = first ? d >= -1.01 && d < .98 : Math.abs(d) < .98;
    s.style.visibility = on ? 'visible' : 'hidden';
    if (!on) return;
    s.style.zIndex = i === 0 ? 4 : d > 0 ? 3 : 2;
    const art = s.querySelector('.art'), copy = s.querySelector('.copy');
    if (art) {
      art.style.transform = `scale(${MM.reduced ? 1 : Math.exp(d * (d > 0 ? 2.2 : first ? .75 : 3.6))})`;
      art.style.opacity = d > 0 ? 1 - smooth((d - .3) / .6) : first ? 1 : smooth((d + .95) / .5);
    }
    const o = 1 - smooth(Math.abs(d) / (i ? .3 : .55));
    copy.style.opacity = o; copy.style.visibility = o > .02 ? 'inherit' : 'hidden';
    if (!MM.reduced) copy.style.transform = `scale(${i ? 1 + d * .8 : Math.exp(d * 2)})`;
  });
  const near = Math.round(p);
  // The arrow vanishes at once when a flight starts and is back at once when the player has faded in.
  onward.style.visibility = Math.abs(p - goal) < .02 ? 'visible' : 'hidden';
  if (near !== shown) {
    shown = near; document.body.dataset.stop = near;
    onward.hidden = near === N; onward.setAttribute('aria-label', 'Next: ' + labels[near + 1]);
    [...stops.children].forEach((b, i) => i === near ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
    if (near !== VIDEO_STOP) shield.hidden = false;
    // Music follows the album once the visitor settles there. The start screen has its own piece;
    // at the video and About the last album keeps playing; leaving a running video brings it back.
    clearTimeout(arrival);
    MM.atVideo(near === VIDEO_STOP);
    if (near !== VIDEO_STOP) arrival = setTimeout(() => {
      if (!ready()) return;
      MM.follow(near > VIDEO_STOP ? undefined : near === 0 ? 'start' : MM.ALBUMS[near - 1].id);
    }, 600);
  }
}

// Mouse wheel forward (away from you) flies deeper; back returns. Touch keeps the normal swipe.
history.scrollRestoration = 'manual'; scrollTo(0, 0);
// fly: with a mouse, the wheel is reversed. flat: phones and tablets get the covers drawn on the canvas.
const small = matchMedia('(max-width: 760px)'), mouse = matchMedia('(hover: hover) and (pointer: fine)');
const setMode = () => {
  fly = mouse.matches && !small.matches; flat = !fly;
  document.documentElement.classList.toggle('fly', fly); document.documentElement.classList.toggle('flat', flat);
  if (flat) { goal = from = Math.round(pos); took = 1; pos = goal; render(pos); bakeCovers(); }
  else scrollTo({ top: range() * pos / N, behavior: 'instant' });
};
small.addEventListener('change', () => setMode()); mouse.addEventListener('change', () => setMode());
const ready = () => document.body.classList.contains('entered');
let still;
addEventListener('wheel', e => {
  if (e.ctrlKey) return;                     // leave browser zoom alone
  e.preventDefault();
  if (!ready()) return;
  if (flat) { if (Math.abs(e.deltaY) > 3) step(Math.sign(e.deltaY)); return; }
  const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1;
  scrollBy({ top: -e.deltaY * unit * 1.5, behavior: 'instant' });
  // Players ignore the pointer during the flight, so they cannot swallow the wheel as they pass.
  document.body.classList.add('flying');
  clearTimeout(still); still = setTimeout(() => document.body.classList.remove('flying'), 400);
}, { passive: false });
addEventListener('keydown', e => {
  if (!ready() || e.target.closest?.('input') || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = { ArrowUp: 1, PageUp: 1, ArrowRight: 1, ArrowDown: -1, PageDown: -1, ArrowLeft: -1 }[e.key];
  if (n && flat) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : -n); }
  else if (n) { e.preventDefault(); go(Math.round(clamp(scrollY / range()) * N) + n); }
});
// Touch: on phones and tablets one swipe up is one stop forward. Touchscreen laptops follow the finger.
let finger = null;
addEventListener('pointerdown', e => { finger = e.isPrimary && !e.target.closest('input') ? { x: e.clientX, y: e.clientY } : null; });
addEventListener('pointermove', e => {
  if (!finger || !flat || !ready() || !e.isPrimary) return;
  const x = e.clientX - finger.x, y = e.clientY - finger.y;
  if (Math.abs(y) > 36 && Math.abs(y) > Math.abs(x)) { finger = null; step(y < 0 ? 1 : -1); }
});
['pointerup', 'pointercancel'].forEach(n => addEventListener(n, () => { finger = null; }));
let last = null;
addEventListener('touchstart', e => { last = e.touches[0].clientY; }, { passive: true });
addEventListener('touchmove', e => {
  if (!fly || !ready()) return;
  const y = e.touches[0].clientY; scrollBy({ top: (last - y) * 2, behavior: 'instant' }); last = y;
}, { passive: true });

// The cover over the video lets the wheel work there too; one click plays the video.
shield.onclick = () => { shield.hidden = true; MM.playVideo(); };

if (MM.reduced) { addEventListener('scroll', () => render(target())); addEventListener('resize', () => render(target())); }
render(0);

/* Covers on phones and tablets. Magnified page elements need so much graphics memory there that
   the browser leaves tiles out, so the covers are drawn on the star canvas instead. Each one is
   prepared once, with its soft edges, and then only drawn larger or smaller. */
const pics = [];
const VIEW = { polyphera: [.5, .5, 1], jungle: [.42, .434, 1], reflection: [.72, .7, 1.44] }; // focus, and bitmap width, in cover widths
let baking = false;
function bakeCovers() {
  if (baking) return; baking = true;
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };
  const keep = (c, g, stops) => { stops.forEach(([o, a]) => g.addColorStop(o, `rgba(0,0,0,${a})`)); c.globalCompositeOperation = 'destination-in'; c.fillStyle = g; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.globalCompositeOperation = 'source-over'; };
  MM.ALBUMS.forEach(async (a, i) => {
    const img = document.querySelector(`#s${i + 1} .art img`); await img.decode();
    if (a.id !== 'reflection') {
      const S = 1400, c = sheet(S, S); c.drawImage(img, 0, 0, S, S);
      keep(c, c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2), [[0, 1], [.7, 1], [1, 0]]);
      pics[i] = c.canvas;
    } else {                               // its own edge colors continue outwards as a glow
      const S = 1000, W = 1.44 * S, H = 1.4 * S, x = .22 * S, y = .335 * S, out = sheet(W, H), c = sheet(S, S);
      const g = out.createLinearGradient(0, y, 0, y + S);
      '#3b4d54 #3f5658 #4c7065 #6a8f70 #8dac7f #a3b889 #93ae88 #8ba985 #639179 #426865 #355259'.split(' ').forEach((k, n) => g.addColorStop(n / 10, k));
      out.fillStyle = g; out.fillRect(0, 0, W, H);
      out.save(); out.scale(W / H, 1); keep(out, out.createRadialGradient(H / 2, H / 2, 0, H / 2, H / 2, H / 2), [[0, 1], [.3, 1], [.45, .87], [.6, .6], [.74, .33], [.87, .13], [1, 0]]); out.restore();
      c.drawImage(img, 0, 0, S, S);
      keep(c, c.createLinearGradient(0, 0, S, 0), [[0, 0], [.07, .2], [.19, .73], [.28, 1], [.72, 1], [.81, .73], [.93, .2], [1, 0]]);
      keep(c, c.createLinearGradient(0, 0, 0, S), [[0, 0], [.07, .53], [.15, 1], [.78, 1], [1, 0]]);
      out.drawImage(c.canvas, x, y); pics[i] = out.canvas;
    }
  });
}
// Where each cover's focus sits on the screen, and how wide the cover is.
const spotOn = (i, w, h) => {
  if (i === 0) return [w / 2, h / 2, 0];
  if (small.matches) return [w / 2, h * [.38, .38, .34][i - 1], w * [1.85, 1.9, 1.5][i - 1]];
  return [[w / 2, h / 2, Math.max(w, h)], [w / 2, h / 2, Math.max(w, h) * 1.06], [w / 2, h * .475, Math.min(w * 1.15, h * 1.26)]][i - 1];
};
function paintCovers(c, w, h, p) {
  const draw = i => {
    const d = p - i, pic = pics[i - 1]; if (!pic || d >= .98 || d < (i === 1 ? -1.01 : -.98)) return;
    let [x, y, size] = spotOn(i, w, h);
    // An approaching cover comes out of the point the camera is flying into (the snake's eye).
    if (d < 0) { const [a, b] = spotOn(i - 1, w, h), k = smooth(-d); x += (a - x) * k; y += (b - y) * k; }
    const [fx, fy, bw] = VIEW[MM.ALBUMS[i - 1].id], s = size * Math.exp(d * (d > 0 ? 2.2 : i === 1 ? .35 : 3.6));
    c.globalAlpha = d > 0 ? 1 - smooth((d - .3) / .6) : i === 1 ? 1 : smooth((d + .95) / .5);
    c.drawImage(pic, x - fx * s, y - fy * s, bw * s, bw * s * pic.height / pic.width);
  };
  const i = Math.floor(p); if (i + 1 <= 3) draw(i + 1); if (i >= 1 && i <= 3) draw(i);
  c.globalAlpha = 1;
}
setMode();

// Stars stream past, faster while the camera is moving.
const pts = Array.from({ length: 380 }, () => ({ a: Math.random() * 6.283, r: .05 + Math.random(), z: Math.random() }));
let before = 0;
const repaint = MM.canvas(warp, (c, w, h, t) => {
  const dt = Math.min(.05, t - before); before = t;
  if (!MM.reduced && flat) {
    if (took < 1) { took = Math.min(1, took + dt * 1000 / FLIGHT); const k = took < .5 ? 4 * took ** 3 : 1 - (2 - 2 * took) ** 3 / 2, next = from + (goal - from) * k; speed = next - pos; pos = next; render(pos); } else speed = 0;
  } else if (!MM.reduced) { const to = target(), next = Math.abs(to - pos) < .0004 ? to : pos + (to - pos) * .12; speed = next - pos; if (speed) { pos = next; render(pos); } }
  c.clearRect(0, 0, w, h); if (flat) paintCovers(c, w, h, MM.reduced ? target() : pos); c.lineCap = 'round'; c.strokeStyle = '#dcd4ff';
  const S = Math.max(w, h) * .32;
  for (const q of pts) {
    const v = .0009 + speed * .55; q.z -= v;
    if (q.z <= .03) q.z += .97; else if (q.z > 1) q.z -= .97;
    const k = S * q.r / q.z, l = S * q.r / clamp(q.z + v * 2.2 + .001, .02, 3);
    c.globalAlpha = clamp((1 - q.z) * 1.1) * .8; c.lineWidth = .5 + (1 - q.z) * 1.5;
    c.beginPath(); c.moveTo(w / 2 + Math.cos(q.a) * k, h / 2 + Math.sin(q.a) * k); c.lineTo(w / 2 + Math.cos(q.a) * l, h / 2 + Math.sin(q.a) * l); c.stroke();
  }
  c.globalAlpha = 1;
});
