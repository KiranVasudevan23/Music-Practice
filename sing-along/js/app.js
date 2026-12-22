// Sing along: your saved songs, with chords you can tap to hear.
(function () {
  const $ = id => document.getElementById(id);
  const SOUND = 'sing-along-sound', SIZE = 'sing-along-text-size';
  let playing = null, current = -1, wakeLock = null; // current: which chord was played last
  let size = Number(localStorage.getItem(SIZE)) || 18;
  let sound = localStorage.getItem(SOUND);
  if (!['strings', 'piano', 'guitar'].includes(sound)) sound = 'strings';

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }
  const store = (key, value) => { try { localStorage.setItem(key, value); } catch { /* not important */ } };

  // ---- Which screen to show, based on the end of the address (#/song-id) ----
  function route() {
    const id = location.hash.split('/')[1];
    const song = id && Library.get(id);
    closeSong();
    if (song) openSong(song); else openList();
  }
  function show(id) {
    for (const screen of document.querySelectorAll('.screen')) screen.hidden = screen.id !== id;
    window.scrollTo(0, 0);
  }

  // ---- Song list ----
  function openList() {
    document.title = 'Sing along';
    drawList();
    show('library');
  }
  function drawList() {
    const songs = Library.all().sort((a, b) => a.title.localeCompare(b.title));
    const wanted = $('search').value.trim().toLowerCase();
    const found = songs.filter(s => `${s.title} ${s.artist}`.toLowerCase().includes(wanted));
    $('songs').replaceChildren(...found.map(song => el('li', {},
      el('a', { href: `#/${song.id}` }, el('strong', { textContent: song.title }), el('span', { textContent: song.artist })))));
    $('search').hidden = !songs.length;
    $('empty').hidden = songs.length > 0;
    $('no-match').hidden = !songs.length || found.length > 0;
  }
  $('search').addEventListener('input', drawList);

  // ---- Sing ----
  function openSong(song) {
    playing = song;
    current = -1;
    document.title = song.title;
    $('song-title').textContent = song.title;
    const credit = [song.artist, song.writers && `Written by ${song.writers}`].filter(Boolean);
    $('song-credit').textContent = credit.join('. ');
    $('song-credit').hidden = !credit.length;
    $('sound').value = sound;
    show('player');
    drawSong();
    setSize(0);
    $('scroller').scrollTop = 0;
    keepAwake();
  }

  function closeSong() {
    playing = null;
    Player.stop();
    Player.prepare(sound, []); // frees memory
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
  }

  const chordList = () => [...$('lines').querySelectorAll('.chord')];

  // Turns 'G' into a button, and 'G-D' into two. Other text stays as it is.
  function chordButtons(label) {
    const chords = Music.chordsIn(label);
    if (!chords.length) return [label];
    return chords.map(chord => el('button', { type: 'button', className: 'chord', textContent: chord }));
  }

  function drawSong() {
    const lines = Music.transpose(Music.parse(playing.text), playing.singTranspose);
    $('lines').replaceChildren(...lines.map(line => {
      if (line.kind === 'section') return el('h2', { textContent: line.text });
      if (line.kind === 'chords') return el('div', { className: 'chords' }, ...line.text.split(/([^\s|]+)/).flatMap(chordButtons));
      if (line.kind !== 'lyric') return el('div', { className: line.kind, textContent: line.text || '' });
      const hasChords = line.words.some(w => w.some(p => p.chord));
      return el('div', { className: 'lyric' }, ...line.words.map(word =>
        el('span', { className: 'word' }, ...word.map(({ chord, text }) =>
          el('span', { className: 'piece' }, ...(hasChords ? [el('b', {}, ...chordButtons(chord))] : []), el('span', { textContent: text }))))));
    }));
    const steps = playing.singTranspose;
    $('transpose-value').textContent = steps > 0 ? `+${steps}` : steps;
    readySound();
  }

  // Builds the song's chords ahead of time, so the first tap is instant.
  function readySound() {
    const chords = [...new Set(chordList().map(b => b.textContent))];
    Player.prepare(sound, chords.flatMap(chord => Voicing.notes(chord, sound)));
    markChord();
  }

  function markChord() {
    const all = chordList();
    all.forEach((button, i) => {
      if (i === current) button.setAttribute('aria-current', 'true'); else button.removeAttribute('aria-current');
    });
    const following = all[current + 1];
    $('next').disabled = !all.length;
    $('next').textContent = !all.length ? 'No chords in this song'
      : !following ? 'Back to the start' : current < 0 ? `Start: ${following.textContent}` : `Next: ${following.textContent}`;
    const label = all[current] ? all[current].textContent : '';
    $('note').textContent = Voicing.simplified(label) ? `${label} is played in a simpler form.` : '';
  }

  function playCurrent() {
    const button = chordList()[current];
    if (button) Player.hold(sound, Voicing.notes(button.textContent, sound));
  }

  function nextChord() {
    const all = chordList(), box = $('scroller');
    if (!all.length) return;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (current >= all.length - 1) {
      current = -1;
      Player.stop();
      markChord();
      box.scrollTo({ top: 0, behavior });
      return;
    }
    current++;
    playCurrent();
    markChord();
    // Keep the chord in the upper half, with the coming lines in view.
    const area = box.getBoundingClientRect(), top = all[current].getBoundingClientRect().top - area.top;
    if (top < 10 || top > area.height * 0.5) box.scrollTo({ top: box.scrollTop + top - area.height * 0.25, behavior });
  }

  function setSize(change) {
    size = Math.min(34, Math.max(12, size + change));
    $('sheet').style.fontSize = `${size}px`;
    $('size-value').textContent = size;
    if (change) store(SIZE, size);
  }

  $('lines').addEventListener('click', event => {
    const button = event.target.closest('.chord');
    if (!button) return;
    current = chordList().indexOf(button);
    playCurrent();
    markChord();
  });
  $('next').addEventListener('click', nextChord);
  $('silence').addEventListener('click', Player.stop);
  $('sound').addEventListener('change', event => {
    sound = event.target.value;
    store(SOUND, sound);
    readySound();
    playCurrent(); // hear the new sound straight away
  });
  $('more-toggle').addEventListener('click', () => {
    const open = $('more').hidden;
    $('more').hidden = !open;
    $('more-toggle').setAttribute('aria-expanded', open);
  });
  $('more').addEventListener('click', event => {
    const { transpose, size: change } = event.target.dataset;
    if (change) setSize(Number(change));
    if (transpose) {
      // Your singing key is kept apart from the key you play in.
      playing.singTranspose = (playing.singTranspose + Number(transpose)) % 12;
      try { Library.save({ id: playing.id, singTranspose: playing.singTranspose }); } catch { /* still works until you leave */ }
      Player.stop();
      drawSong();
    }
  });
  document.addEventListener('keydown', event => {
    if (!playing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === ' ' && !event.target.closest('button, a, select')) { event.preventDefault(); if (!event.repeat) nextChord(); }
  });

  // Stop the screen from dimming while a song is open.
  async function keepAwake() {
    if (!navigator.wakeLock || !playing || document.hidden) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (playing) wakeLock = lock; else lock.release();
    } catch { /* not allowed, for example in low power mode */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) Player.stop(); else keepAwake();
  });

  addEventListener('hashchange', route);
  route();

  // Keep a copy of the app for offline use. Needs a web address, not a double-clicked file.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('../sw.js').catch(() => { /* still works online */ });
  }
})();
