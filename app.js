/* Entry gate, snippet player with crossfades, YouTube video, play/pause button. */
window.MM = (() => {
  const ALBUMS = [
    { id: 'polyphera', title: 'Polyphera', spotify: '7kspfqfKD0fqqIA8sP9Mg2', cover: 'covers/web/polyphera.jpg', tracks: [
      { title: 'Ionosphere', file: 'ionosphere', length: 49, spotify: '7KTU4oiKVwF7HqAnAtq1Xg' },
      { title: 'Epicore', file: 'epicore', length: 59, spotify: '1KDLc8GNTkbYBJXYMsJKu5' },
      { title: 'Arabico', file: 'arabico', length: 33, spotify: '68xRSuMcVm7RKk2cQTkRVA' }] },
    { id: 'jungle', title: 'Jungle Juice', spotify: '4UnCRFSst2EktBlodzDlqN', cover: 'covers/web/jungle_juice.jpg', tracks: [
      { title: 'Midnight', file: 'midnight', length: 67, spotify: '2tN72DMTHu6jQKDV6N7cco' },
      { title: 'Tarantula Trail', file: 'tarantula-trail', length: 74, spotify: '0LipzgbVfLEJ0yK1Of8qyR' },
      { title: 'Spherical Stomp', file: 'spherical-stomp', length: 44, spotify: '6M5d13CrXK5PKb32eJNpy0' }] },
    { id: 'reflection', title: 'Reflection', spotify: '7eysT6dpKWUtP6N43Q1H3P', cover: 'covers/web/reflection.jpg', tracks: [
      { title: 'Flow', file: 'flow', length: 58, spotify: '3H8ODj4T8m1efozZLuuSsr' },
      { title: 'A Blissful Journey', file: 'a-blissful-journey', length: 65, spotify: '7DLai99oDCcpnReVaE30f7' },
      { title: 'The Unseen Path', file: 'the-unseen-path', length: 34, spotify: '32fMlOP0BJOdWtg4clIQz3' }] },
  ];
  // The start screen has its own music: Ionosphere from 0:00. If it runs out, Polyphera takes over.
  const START = { id: 'start', tracks: [{ title: 'Ionosphere', file: 'ionosphere-intro', length: 75 }] };
  const VIDEO = 'rPU6zKmJn6Q';
  const FADE_END = 1;      // seconds a snippet takes to fade away at its end
  const OVERLAP = .3;      // the next one starts this long before that fade is over
  const FADE_IN = 1;       // ... and rises this slowly
  const FADE_ALBUM = 2;    // ... when flying to another album
  const FADE_PAUSE = .35;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const albumOf = id => id === START.id ? START : ALBUMS.find(a => a.id === id);

  /* ---------- sound ---------- */
  let ctx = null, voice = null, request = 0, nextTimer, endTimer;
  let current = START.id;       // album whose music plays, or would play
  let soundOn = false;          // does the visitor want music?
  let loading = false, failed = false, yt = null;
  const spot = Object.fromEntries([START, ...ALBUMS].map(a => [a.id, { i: 0, at: 0 }])); // where each album was left
  const clip = id => albumOf(id).tracks[spot[id].i];
  const cache = new Map();      // file -> Promise<AudioBuffer>, most recently used last
  const listeners = [];
  const emit = () => { const s = state(); document.body.classList.toggle('is-playing', s.playing); listeners.forEach(f => f(s)); };
  const state = () => ({ playing: soundOn, loading, failed, album: current, track: spot[current].i });

  function load(file) {
    let p = cache.get(file);
    if (p) cache.delete(file);
    else {
      p = fetch(`audio/${file}.mp3?v=11`).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); })
        .then(b => new OfflineAudioContext(2, 1, 44100).decodeAudioData(b));
      p.catch(() => cache.delete(file));
    }
    cache.set(file, p);
    if (cache.size > 5) cache.delete(cache.keys().next().value); // decoded audio is large, keep only a few
    return p;
  }

  /* Every sounding snippet is a "voice". All of them are tracked, so a pause can silence each one,
     including songs that are still fading out. */
  const voices = new Set();
  const gainNow = v => {
    const k = Math.min(1, Math.max(0, (ctx.currentTime - v.f.t) / v.f.d)) * (v.f.curve.length - 1), i = Math.floor(k);
    return v.f.curve[i] + ((v.f.curve[i + 1] ?? v.f.curve[i]) - v.f.curve[i]) * (k - i);
  };
  const SHAPE = {
    in: (g, k) => g + (1 - g) * Math.sin(k * Math.PI / 2),
    out: (g, k) => g * Math.cos(k * Math.PI / 2),     // steady loudness while two albums overlap
    end: (g, k) => g * (1 - k) ** 1.6,                // clearly quieter well before the snippet is over
  };
  function fade(v, shape, d) {
    const g = v.f ? gainNow(v) : 0, t = ctx.currentTime, curve = [];
    for (let i = 0; i <= 24; i++) curve.push(SHAPE[shape](g, i / 24));
    curve[24] = shape === 'in' ? 1 : 0;
    v.gain.gain.cancelScheduledValues(0);
    // Short ramps instead of setValueCurveAtTime: Firefox throws when a running curve is replaced.
    v.gain.gain.setValueAtTime(curve[0], t);
    for (let i = 1; i <= 24; i++) v.gain.gain.linearRampToValueAtTime(curve[i], t + d * i / 24);
    v.f = { curve, t, d };
  }
  function drop(v, d) {                // fade out and stop for good
    if (v.over && v.over <= ctx.currentTime + d) return; // already ending sooner
    v.over = ctx.currentTime + d;
    v.src.stop(v.over + .02);          // first make sure it ends, then make it sound nice
    setTimeout(() => { v.gain.disconnect(); voices.delete(v); }, d * 1000 + 150);
    if (!v.ending || d < 1) fade(v, 'out', d);
  }
  const position = () => voice ? Math.min(voice.buf.duration, voice.at + ctx.currentTime - voice.t0) : spot[current].at;
  function release(d) {                // let go of the current song and remember its place
    clearTimeout(nextTimer); clearTimeout(endTimer);
    if (voice) { spot[voice.album].at = position(); voice = null; }
    // Older songs that are still fading must not pile up under the new one.
    const newest = [...voices].pop();
    voices.forEach(v => drop(v, v === newest ? d : Math.min(d, .4)));
  }

  async function start(id, i, at, d) {
    const me = ++request;
    if (id !== current || i !== spot[current].i) release(d);
    current = id; soundOn = true; failed = false; loading = true; spot[id] = { i, at };
    pauseVideo(); emit();
    let buf;
    try { buf = await load(clip(id).file); } catch (e) { if (me === request) { release(FADE_PAUSE); soundOn = loading = false; failed = true; emit(); } return; }
    if (me !== request || !soundOn) return;   // something newer happened while loading
    release(d); spot[id] = { i, at };
    if (at > buf.duration - FADE_END - 1) at = 0;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buf; gain.gain.value = 0; src.connect(gain).connect(ctx.destination); src.start(0, at);
    voice = { src, gain, buf, album: id, at, t0: ctx.currentTime };
    const v = voice; voices.add(v); src.onended = () => voices.delete(v);
    fade(v, 'in', d);
    loading = false; emit();
    const [nextId, n] = id === START.id ? [ALBUMS[0].id, 0] : [id, (i + 1) % albumOf(id).tracks.length];
    const left = buf.duration - at;
    endTimer = setTimeout(() => { fade(v, 'end', FADE_END - .05); v.ending = true; }, (left - FADE_END) * 1000);
    nextTimer = setTimeout(() => start(nextId, n, 0, FADE_IN), (left - OVERLAP) * 1000);
    load(albumOf(nextId).tracks[n].file).catch(() => {});
  }

  function unlock() {                  // must run inside a tap or key press
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      try { navigator.audioSession.type = 'playback'; } catch (e) {} // iPhone: play even with the ring switch on silent
    }
    if (ctx.state !== 'running') ctx.resume();
  }
  function play(id = current, i = spot[id].i, at = spot[id].at) {
    unlock(); if (!soundOn && tabs) tabs.postMessage('playing');
    start(id, i, at, id === current && !voice ? FADE_PAUSE : i === spot[id].i && id === current ? .15 : FADE_ALBUM);
  }
  function pause() {                   // silences everything that sounds, not only the newest song
    request++; if (ctx) { release(FADE_PAUSE); voices.forEach(v => drop(v, FADE_PAUSE)); }
    soundOn = loading = false; emit(); }
  const toggle = () => soundOn ? pause() : play();
  // Only one browser tab with this site makes music at a time.
  const tabs = window.BroadcastChannel && new BroadcastChannel('martin-magnified');
  if (tabs) tabs.onmessage = () => { if (soundOn) pause(); };
  function pick(id, i) {               // click on a track in the list
    if (id === current && i === spot[id].i) return toggle();
    play(id, i, 0);
  }
  function seek(id, fraction) {
    const at = fraction * (clip(id).length - FADE_END - 1.5);
    if (soundOn && id === current) play(id, spot[id].i, at); else { spot[id].at = at; emit(); }
  }
  /* Called on arrival at an album: switch the music to it, unless the visitor wants silence. */
  function follow(id) {
    const stay = !id;                  // About has no music of its own: carry on with the last album
    id = id || current;
    if (id === current && (voice || loading)) return;
    if (soundOn || resumeAfterVideo) { resumeAfterVideo = false; return stay ? play(id) : play(id, 0, 0); }
    if (id !== current) spot[id] = { i: 0, at: 0 }; // every visit begins with the first track
    current = id; failed = false; emit();
  }

  /* ---------- video: starting it pauses the music, leaving it brings the music back ---------- */
  let resumeAfterVideo = false;
  function pauseVideo() { try { yt && yt.pauseVideo && yt.pauseVideo(); } catch (e) {} }
  let videoHere = false;               // is the visitor at the video stop?
  function musicOffForVideo() { if (soundOn) { pause(); resumeAfterVideo = true; } }
  function playVideo() { musicOffForVideo(); if (yt && yt.playVideo) yt.playVideo(); }
  function atVideo(here) { videoHere = here; if (!here) pauseVideo(); }
  window.onYouTubeIframeAPIReady = () => {
    const f = document.querySelector('iframe[data-video]');
    if (f) yt = new YT.Player(f, { events: { onStateChange: e => {
      if (e.data !== 1 && e.data !== 3) return;
      videoHere ? musicOffForVideo() : pauseVideo(); // a video that starts late must not play unseen
    } } });
  };

  /* ---------- album players ---------- */
  const time = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function buildPlayers() {
    document.querySelectorAll('[data-player]').forEach(el => {
      const a = albumOf(el.dataset.player);
      el.className = 'player';
      el.innerHTML = `<ol>${a.tracks.map((t, i) => `<li><button class="track" data-i="${i}"><span class="icon"></span><span>${t.title}</span></button></li>`).join('')}</ol>
        <div class="bar"><input type="range" min="0" max="1000" value="0" aria-label="Position in the snippet"><output>0:00</output></div>
        <p class="error" role="status"></p>
        <a class="spotify" href="https://open.spotify.com/album/${a.spotify}" target="_blank" rel="noopener">Listen to ${a.title} on Spotify</a>`;
      // Phones show one song at a time instead of the list.
      const one = document.createElement('div'); one.className = 'one';
      one.innerHTML = `<button class="step prev" aria-label="Previous song"></button><div class="name"></div><button class="step next" aria-label="Next song"></button>
        <button class="ring"><span></span></button><p class="error" role="status"></p>
        <a href="https://open.spotify.com/album/${a.spotify}" target="_blank" rel="noopener">Full album on Spotify</a>`;
      el.after(one);
      const name = one.querySelector('.name'), ring = one.querySelector('.ring'), n = a.tracks.length;
      const other = k => play(a.id, (spot[a.id].i + k + n) % n, 0);
      one.querySelector('.prev').onclick = () => other(-1); one.querySelector('.next').onclick = () => other(1);
      ring.onclick = () => pick(a.id, spot[a.id].i);
      const tracks = [...el.querySelectorAll('.track')], range = el.querySelector('input'), out = el.querySelector('output'), err = el.querySelector('.error');
      tracks.forEach((b, i) => b.onclick = () => pick(a.id, i));
      let dragging = false;
      range.oninput = () => { dragging = true; };
      range.onchange = () => { dragging = false; seek(a.id, range.value / 1000); };
      const tick = () => {
        const at = a.id === current ? position() : spot[a.id].at, dur = clip(a.id).length;
        if (!dragging) { range.value = at / (dur - OVERLAP) * 1000; }
        range.style.setProperty('--p', range.value / 10 + '%'); ring.style.setProperty('--p', range.value / 10 + '%');
        const text = time(at); if (out.value !== text) out.value = text;
      };
      listeners.push(s => {
        const here = s.album === a.id;
        tracks.forEach((b, i) => {
          const on = i === spot[a.id].i, playing = here && on && s.playing;
          b.classList.toggle('on', on); b.classList.toggle('playing', playing); b.classList.toggle('loading', playing && s.loading);
          b.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + a.tracks[i].title);
        });
        const i = spot[a.id].i, playing = here && s.playing;
        name.innerHTML = `${a.tracks[i].title}<small>${i + 1} of ${n}</small>`;
        ring.classList.toggle('playing', playing); ring.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + a.tracks[i].title);
        err.textContent = one.querySelector('.error').textContent = here && s.failed ? 'This snippet could not be loaded. Press play to try again.' : '';
        tick();
      });
      setInterval(() => { if (voice && voice.album === a.id || dragging) tick(); }, 200);
    });
  }

  function init() {
    document.querySelectorAll('[data-video-slot]').forEach(el => {
      const origin = location.protocol.startsWith('http') ? '&origin=' + encodeURIComponent(location.origin) : '';
      el.innerHTML = `<iframe data-video id="mm-video" src="https://www.youtube-nocookie.com/embed/${VIDEO}?enablejsapi=1&rel=0&playsinline=1${origin}" title="Martin Magnified - Midnight (video)" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    });
    buildPlayers();

    const gate = document.getElementById('gate'), main = document.querySelector('main');
    const enter = sound => {
      if (document.body.classList.contains('entered')) return;
      if (sound) play();                 // must run inside the tap itself
      document.body.classList.add('entered');
      main.inert = false; gate.inert = true;
      setTimeout(() => gate.remove(), 1600);
    };
    main.inert = true;
    gate.querySelector('[data-enter]').addEventListener('click', () => enter(true));
    gate.querySelector('[data-silent]').addEventListener('click', () => enter(false));

    const t = document.getElementById('transport');
    t.addEventListener('click', toggle);
    listeners.push(s => { t.textContent = s.playing ? 'Pause Music' : 'Play Music'; });
    emit();
    load(clip(current).file).catch(() => {}); // the opening snippet is ready before the tap
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true; document.head.append(s);
  }
  document.addEventListener('DOMContentLoaded', init);

  /* Full-size, high-density canvas that calls draw(ctx, w, h, seconds) every frame. */
  function canvas(el, draw) {
    const c = el.getContext('2d'); let w, h;
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      w = el.clientWidth; h = el.clientHeight;
      el.width = w * d; el.height = h * d; c.setTransform(d, 0, 0, d, 0, 0);
      if (reduced) draw(c, w, h, 0);
    };
    new ResizeObserver(size).observe(el); size();
    if (!reduced) requestAnimationFrame(function f(t) { if (w && h) draw(c, w, h, t / 1000); requestAnimationFrame(f); });
    return size;
  }

  return { ALBUMS, playVideo, atVideo, follow, play, pause, toggle, canvas, reduced,
    debug: () => ({ ...state(), at: position(), voice: !!voice, level: voice ? gainNow(voice) : 0, voices: voices.size, file: clip(current).file, ctx: ctx && ctx.state }) };
})();
