// Connects the screens to the library and the scroller.
(function () {
  const $ = id => document.getElementById(id);
  const DRAFT = 'song-player-draft', SIZE = 'song-player-text-size';

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }
  const go = path => { location.hash = path; };

  // ---- Which screen to show, based on the end of the address (#/song/...) ----
  function route() {
    const [, page, id] = location.hash.split('/');
    const song = id && Library.get(id);
    closePlayer();
    if (page === 'new') openEditor(null);
    else if (page === 'edit' && song) openEditor(song);
    else if (page === 'song' && song) openPlayer(song);
    else openLibrary();
  }
  function show(id) {
    for (const screen of document.querySelectorAll('.screen')) screen.hidden = screen.id !== id;
    window.scrollTo(0, 0);
  }

  // ---- Song list ----
  function openLibrary() {
    document.title = 'Song Player';
    drawList();
    show('library');
  }

  function drawList() {
    const songs = Library.all().sort((a, b) => a.title.localeCompare(b.title));
    const wanted = $('search').value.trim().toLowerCase();
    const found = songs.filter(s => `${s.title} ${s.artist}`.toLowerCase().includes(wanted));
    $('songs').replaceChildren(...found.map(song => el('li', {},
      el('a', { href: `#/song/${song.id}` }, el('strong', { textContent: song.title }), el('span', { textContent: song.artist })))));
    $('search').hidden = !songs.length;
    $('empty').hidden = songs.length > 0;
    $('no-match').hidden = !songs.length || found.length > 0;
  }
  $('search').addEventListener('input', drawList);

  $('example').addEventListener('click', () => {
    const song = Library.save({
      title: 'Slow Scroll (example)', artist: 'Song Player',
      text: `[Verse 1]
G              D
Tune up the strings and find a chair
Em              C
Leave all the pop-ups way back there

[Chorus]
C          G
Slow, slow, roll down the line
D               G
Every chord comes right on time

[Verse 2]
G                D
Tap on the words to stop the page
Em             C
Tap them again to leave the stage

[Outro]
| G  D | Em  C | G |`,
    });
    go(`/song/${song.id}`);
  });

  // ---- Saving problems ----
  const problem = error => error.name === 'QuotaExceededError'
    ? 'This browser is out of storage space, so nothing was saved.' : error.message;

  // ---- Add or edit ----
  const form = $('form');
  const fields = ['title', 'artist', 'writers', 'text'];
  let editing = null;

  function openEditor(song) {
    editing = song;
    document.title = song ? `Edit ${song.title}` : 'Add song';
    $('editor-title').textContent = song ? 'Edit song' : 'Add song';
    $('delete').hidden = !song;
    $('form-error').textContent = '';
    const draft = readDraft();
    for (const name of fields) form.elements[name].value = (draft || song || {})[name] || '';
    show('editor');
  }

  // Unsaved typing is kept, in case the phone closes the app while you switch away to copy.
  function readDraft() {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT));
      return draft && draft.id === (editing ? editing.id : 'new') ? draft : null;
    } catch { return null; }
  }
  form.addEventListener('input', () => {
    const draft = { id: editing ? editing.id : 'new' };
    for (const name of fields) draft[name] = form.elements[name].value;
    try { localStorage.setItem(DRAFT, JSON.stringify(draft)); } catch { /* saving will report it */ }
  });
  const clearDraft = () => localStorage.removeItem(DRAFT);

  form.addEventListener('submit', event => {
    event.preventDefault();
    const values = {};
    for (const name of fields) values[name] = form.elements[name].value;
    if (!values.text.trim()) {
      $('form-error').textContent = 'Paste in the lyrics and chords first.';
      form.elements.text.focus();
      return;
    }
    const found = Music.details(values.text);
    for (const name of ['title', 'artist', 'writers']) values[name] = values[name].trim() || found[name];
    if (editing) values.id = editing.id;
    try {
      const song = Library.save(values);
      clearDraft();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      location.replace(`#/song/${song.id}`);
    } catch (error) { $('form-error').textContent = problem(error); }
  });
  $('cancel').addEventListener('click', () => {
    clearDraft();
    location.replace(editing ? `#/song/${editing.id}` : '#/');
  });
  $('delete').addEventListener('click', () => {
    if (!confirm(`Delete "${editing.title}" from this device? This cannot be undone.`)) return;
    Library.remove(editing.id);
    clearDraft();
    location.replace('#/');
  });

  // ---- Play along ----
  let playing = null, clock = 0, wakeLock = null;
  let size = Number(localStorage.getItem(SIZE)) || 18;

  const scroller = createScroller($('scroller'), $('sheet'), isMoving => {
    $('play').textContent = isMoving ? 'Pause' : 'Scroll';
    showTime();
  });

  function openPlayer(song) {
    playing = song;
    document.title = song.title;
    $('song-title').textContent = song.title;
    $('edit').href = `#/edit/${song.id}`;
    $('speed').value = song.speed;
    scroller.setSpeed(song.speed);
    $('shapes').open = false;
    show('player');
    drawSong();
    setSize(0);
    $('scroller').scrollTop = 0;
    showTime();
    clock = setInterval(showTime, 1000);
    keepAwake();
  }

  function closePlayer() {
    scroller.stop();
    clearInterval(clock);
    playing = null;
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
  }

  function drawSong() {
    const lines = Music.transpose(Music.parse(playing.text), playing.transpose);
    $('lines').replaceChildren(...lines.map(line => {
      if (line.kind === 'section') return el('h2', { textContent: line.text });
      if (line.kind !== 'lyric') return el('div', { className: line.kind, textContent: line.text || '' });
      const hasChords = line.words.some(w => w.some(p => p.chord));
      return el('div', { className: hasChords ? 'lyric with-chords' : 'lyric' }, ...line.words.map(word =>
        el('span', { className: 'word' }, ...word.map(({ chord, text }) =>
          el('span', { className: 'piece' }, ...(hasChords ? [el('b', { textContent: chord })] : []), el('span', { textContent: text }))))));
    }));
    drawShapes();
    drawCapo();
  }

  // ---- Capo ----
  // The chords on screen are the shapes you hold. The capo raises how they sound.
  const capoNow = () => playing.capo ?? Music.capo(playing.text);
  const signed = steps => steps > 0 ? `+${steps}` : `${steps}`;

  function drawCapo() {
    const capo = capoNow(), written = Music.capo(playing.text);
    const credit = [playing.artist, playing.writers && `Written by ${playing.writers}`, capo && `Capo ${capo}`].filter(Boolean);
    $('song-credit').textContent = credit.join('. ');
    $('song-credit').hidden = !credit.length;

    // Transpose shows how far the sound has moved, whatever the capo is doing.
    let moved = (playing.transpose + capo - written) % 12;
    if (capo !== written && Math.abs(moved) > 6) moved -= 12 * Math.sign(moved);
    $('transpose-value').textContent = signed(moved);
    $('capo-value').textContent = capo;
    const [down, up] = $('more').querySelectorAll('[data-capo]');
    down.disabled = capo <= 0;
    up.disabled = capo >= Capo.MAX;

    const sound = playing.transpose + capo;
    const help = [suggestion('Easiest in this key', sound, capo)];
    // Offer the key you chose in Sing along, if it is different.
    if ((playing.singTranspose || !written) && (playing.singTranspose - sound) % 12 !== 0) {
      help.push(suggestion(`Easiest in your Sing along key (${signed(playing.singTranspose)})`, playing.singTranspose, null));
    }
    $('capo-help').replaceChildren(...help.filter(Boolean));
  }

  // A button that moves the capo to the easiest place for this sound.
  function suggestion(title, sound, current) {
    const found = Capo.best(playing.text, sound);
    if (!found) return null;
    // Don't suggest a move unless the chords really get easier.
    if (current !== null && (found.capo === current || Capo.ease(playing.text, playing.transpose) <= found.ease)) return el('p', { textContent: 'This is already the easiest capo for this key.' });
    const list = chords => chords.slice(0, 6).join(' ') + (chords.length > 6 ? ' …' : '');
    const where = found.capo ? `capo ${found.capo}` : 'no capo';
    const hard = found.hard.length ? `. Still tricky: ${list(found.hard)}` : '';
    const button = el('button', { type: 'button' },
      el('strong', { textContent: `${title}: ${where}` }), el('span', { textContent: `Play ${list(found.chords)}${hard}` }));
    button.addEventListener('click', event => {
      event.stopPropagation();
      remember({ capo: found.capo, transpose: found.transpose });
      drawSong();
    });
    return button;
  }

  // One diagram for each different chord, in the order the song uses them.
  function drawShapes() {
    const chords = new Set(Music.sections(playing.text, playing.transpose).flatMap(part => part.chords));
    $('shapes').hidden = !chords.size;
    $('shape-list').replaceChildren(...[...chords].map(label => {
      const shape = Shapes.find(label);
      return el('figure', {}, el('figcaption', { textContent: label }),
        shape ? Shapes.draw(label, shape) : el('small', { textContent: 'No diagram yet' }),
        ...(shape && shape.note ? [el('small', { textContent: shape.note })] : []));
    }));
  }

  function setSize(change) {
    size = Math.min(34, Math.max(12, size + change));
    $('sheet').style.fontSize = `${size}px`;
    $('size-value').textContent = size;
    if (change) try { localStorage.setItem(SIZE, size); } catch { /* not important */ }
    showTime();
  }

  function showTime() {
    const seconds = Math.round(scroller.secondsLeft());
    $('time-left').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} left`;
  }

  function remember(changes) {
    Object.assign(playing, changes);
    try { Library.save({ id: playing.id, ...changes }); } catch { /* still works until you leave the song */ }
  }
  function setSpeed(value) {
    const speed = Math.min(40, Math.max(1, value));
    $('speed').value = speed;
    scroller.setSpeed(speed);
    showTime();
    return speed;
  }

  // Diagrams fold away when scrolling starts, so the song moves straight to the lyrics.
  function toggleScroll() {
    if ($('shapes').open && $('play').textContent === 'Scroll') {
      const box = $('scroller'), before = box.scrollTop, height = $('shapes').offsetHeight;
      $('shapes').open = false;
      box.scrollTop = Math.max(0, before - (height - $('shapes').offsetHeight)); // keep your place in the lyrics
    }
    scroller.toggle();
  }
  $('play').addEventListener('click', toggleScroll);
  $('sheet').addEventListener('click', event => {
    if (!event.target.closest('#shapes') && !String(getSelection())) toggleScroll();
  });
  $('shapes').addEventListener('toggle', () => { if (playing) showTime(); });
  $('speed').addEventListener('input', event => setSpeed(Number(event.target.value)));
  $('speed').addEventListener('change', event => remember({ speed: Number(event.target.value) }));
  $('more-toggle').addEventListener('click', () => {
    const open = $('more').hidden;
    $('more').hidden = !open;
    $('more-toggle').setAttribute('aria-expanded', open);
    showTime();
  });
  $('more').addEventListener('click', event => {
    const { transpose, capo, size: change } = event.target.dataset;
    if (capo) {
      // Moving the capo keeps the sound the same and changes the shapes.
      const from = capoNow(), to = Math.min(Capo.MAX, Math.max(0, from + Number(capo)));
      remember({ capo: to, transpose: (playing.transpose + from - to) % 12 });
      drawSong();
    }
    if (change) setSize(Number(change));
    if (transpose) {
      remember({ transpose: (playing.transpose + Number(transpose)) % 12 });
      drawSong();
    }
  });

  document.addEventListener('keydown', event => {
    if (!playing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === ' ' && !event.target.closest('button, a, summary')) { event.preventDefault(); if (!event.repeat) toggleScroll(); }
    if (event.key === '+' || event.key === '=') remember({ speed: setSpeed(playing.speed + 1) });
    if (event.key === '-') remember({ speed: setSpeed(playing.speed - 1) });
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
    if (document.hidden) scroller.stop(); else keepAwake();
  });

  addEventListener('hashchange', route);
  route();

  // Keep a copy of the app for offline use. Needs a web address, not a double-clicked file.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('../sw.js').catch(() => { /* still works online */ });
  }
})();
