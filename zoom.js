/* The flight: name -> Polyphera -> Jungle Juice -> Reflection -> video -> about. */
const add = (id, html) => { const s = document.createElement('section'); s.className = 'scene'; s.id = id; s.innerHTML = html; stage.append(s); };
MM.ALBUMS.forEach((a, i) => add('s' + (i + 1), `<div class="art"><img src="${a.cover}" alt="${a.title} cover art"></div>
  <div class="copy ${a.id === 'jungle' ? 'right' : ''}"><div class="panel"><h2>${a.title}</h2><div data-player="${a.id}"></div></div></div>`));
add('s4', `<div class="copy"><div class="film"><h2>This Is How I Make My Music</h2>
  <div class="frame"><div data-video-slot></div><button class="shield" id="shield" aria-label="Play the video"></button></div></div></div>`);

add('s5', `<div class="copy"><div class="about">
  <div><h2>About</h2>
    <p>I'm Martin Magnified, a musician from Hamburg.<br>
      I play melodic, danceable music across electronic genres.<br>
      My music takes shape live on synthesizers, built around loops and improvisation.<br>
      It never sounds the same twice,<br class="roomy">
      and it's best when shared.</p></div>
  <div><h2>Love to Hear From You</h2>
    <p>Write me at<br><a class="mail" href="mailto:martin.magnified@gmail.com">martin.magnified@gmail.com</a></p></div></div></div>`);

const labels = ['Start', ...MM.ALBUMS.map(a => a.title), 'Video', 'About'];
const VIDEO_STOP = 4;
const N = labels.length - 1;
const range = () => track.offsetHeight - innerHeight;
const go = i => scrollTo({ top: range() * Math.min(N, Math.max(0, i)) / N, behavior: MM.reduced ? 'auto' : 'smooth' });
stops.innerHTML = labels.map(l => `<button aria-label="${l}"><span>${l}</span></button>`).join('');
[...stops.children].forEach((b, i) => b.onclick = () => go(i));

const scenes = [...document.querySelectorAll('.scene')];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
// Each stop holds still for a while, then the camera dives to the next one.
const hold = p => { const i = Math.floor(p); return i + smooth((p - i - .315) / .37); };
const target = () => hold(clamp(scrollY / range()) * N);

let pos = 0, speed = 0, shown = -1, arrival;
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
  if (near !== shown) {
    shown = near;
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
if (matchMedia('(hover: hover) and (pointer: fine)').matches) document.documentElement.classList.add('fly');
const ready = () => document.body.classList.contains('entered');
let still;
addEventListener('wheel', e => {
  if (e.ctrlKey) return;                     // leave browser zoom alone
  e.preventDefault();
  if (!ready()) return;
  const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1;
  scrollBy({ top: -e.deltaY * unit * 1.5, behavior: 'instant' });
  // Players ignore the pointer during the flight, so they cannot swallow the wheel as they pass.
  document.body.classList.add('flying');
  clearTimeout(still); still = setTimeout(() => document.body.classList.remove('flying'), 400);
}, { passive: false });
addEventListener('keydown', e => {
  if (!ready() || e.target.closest?.('input') || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = { ArrowUp: 1, PageUp: 1, ArrowRight: 1, ArrowDown: -1, PageDown: -1, ArrowLeft: -1 }[e.key];
  if (n) { e.preventDefault(); go(Math.round(clamp(scrollY / range()) * N) + n); }
});
// Touchscreen laptops: the page is not natively scrollable there, so follow the finger.
let finger = null;
addEventListener('touchstart', e => { finger = e.touches[0].clientY; }, { passive: true });
addEventListener('touchmove', e => {
  if (!document.documentElement.classList.contains('fly') || !ready()) return;
  const y = e.touches[0].clientY; scrollBy({ top: (finger - y) * 2, behavior: 'instant' }); finger = y;
}, { passive: true });

// The cover over the video lets the wheel work there too; one click plays the video.
shield.onclick = () => { shield.hidden = true; MM.playVideo(); };

if (MM.reduced) { addEventListener('scroll', () => render(target())); addEventListener('resize', () => render(target())); }
render(0);

// Stars stream past, faster while the camera is moving.
const pts = Array.from({ length: 380 }, () => ({ a: Math.random() * 6.283, r: .05 + Math.random(), z: Math.random() }));
MM.canvas(warp, (c, w, h) => {
  if (!MM.reduced) { const to = target(), next = Math.abs(to - pos) < .0004 ? to : pos + (to - pos) * .12; speed = next - pos; if (speed) { pos = next; render(pos); } }
  c.clearRect(0, 0, w, h); c.lineCap = 'round'; c.strokeStyle = '#dcd4ff';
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
