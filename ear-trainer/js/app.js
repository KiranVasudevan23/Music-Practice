// Connects everything: reads the setup, runs the quiz, and saves progress.
(function () {
  const $ = id => document.getElementById(id);
  const { CHORDS, noteName, rootName, chordNames, chordNotes } = Theory;

  const EXERCISES = {
    chord:   { label: 'Chord type',          hint: 'Hear a chord. Is it major, minor, or something else?' },
    member:  { label: 'Note within a chord', hint: 'Hear a chord, then one of its notes. Which one was it?' },
    song:    { label: 'Song progressions',   hint: 'Tell the real chords of your songs from a version with one chord changed.' },
    highlow: { label: 'High or low',         hint: 'Hear two notes. Was the second higher or lower?' },
  };
  const PROMPTS = {
    chord: 'What type of chord is this?',
    member: 'Which note of the chord came last?',
    highlow: 'Was the second note higher or lower?',
    song: 'Which progression is correct?',
  };

  // ---- Saving (stays in this browser, on this computer) ----
  const KEY = 'ear-trainer';
  const saved = load();
  const settings = Object.assign({
    exercise: 'chord', types: ['maj', 'min'], mode: 'together',
    instrument: 'piano', gap: 'wide', count: '10',
    songMode: 'sound',
  }, saved.settings);
  if (!['sound', 'find', 'names', 'memory'].includes(settings.songMode)) settings.songMode = 'sound';
  let history = saved.history || []; // every answer: { ex, truth, answer }
  const progressions = savedProgressions();

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  }
  function save() {
    history = history.slice(-2000);
    try { localStorage.setItem(KEY, JSON.stringify({ settings, history })); } catch { /* still usable */ }
  }

  // Read from the song player's saved songs. Never changes them.
  function savedProgressions() {
    try { return Progression.fromSongs(Library.all()); } catch { return []; }
  }

  // ---- Small helpers ----
  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }
  function show(id) {
    for (const screen of document.querySelectorAll('.screen')) screen.hidden = screen.id !== id;
    window.scrollTo(0, 0);
  }
  const answerName = id => CHORDS[id] ? CHORDS[id].label : id[0].toUpperCase() + id.slice(1);
  const percent = (right, total) => Math.round(100 * right / total) + '%';

  function table(rows) {
    const body = el('tbody');
    for (const [a, b] of rows) body.append(el('tr', {}, el('td', { textContent: a }), el('td', { textContent: b })));
    return el('table', {}, body);
  }

  // ---- Setup screen ----
  for (const [id, { label, hint }] of Object.entries(EXERCISES)) {
    $('exercises').append(el('label', {},
      el('input', { type: 'radio', name: 'exercise', value: id }),
      el('span', {}, label, el('small', { textContent: hint }))));
  }
  for (const [id, { label }] of Object.entries(CHORDS)) {
    $('types').append(el('label', {},
      el('input', { type: 'checkbox', name: 'types', value: id }),
      el('span', { textContent: label })));
  }

  const form = $('setup');
  for (const input of form.querySelectorAll('input')) {
    input.checked = input.name === 'types'
      ? settings.types.includes(input.value) : settings[input.name] === input.value;
  }
  form.addEventListener('change', () => { readForm(); save(); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (settings.exercise === 'song' && !progressions.length) { $('song-empty').scrollIntoView({ block: 'center' }); return; }
    if (typesProblem()) { $('types-error').textContent = typesProblem(); return; }
    startSession();
  });

  function readForm() {
    const data = new FormData(form);
    for (const name of ['exercise', 'mode', 'instrument', 'gap', 'count', 'songMode']) settings[name] = data.get(name);
    settings.types = data.getAll('types');
    for (const part of form.querySelectorAll('[data-for]')) {
      part.hidden = !part.dataset.for.split(' ').includes(settings.exercise);
    }
    if (progressions.length) $('song-empty').hidden = true;
    $('types-error').textContent = '';
  }

  function typesProblem() {
    if (settings.exercise === 'chord' && settings.types.length < 2) return 'Pick at least two chord types to tell apart.';
    if (settings.exercise === 'member' && settings.types.length < 1) return 'Pick at least one chord type.';
    return '';
  }

  function openSetup() {
    readForm();
    const rows = [], notes = [];
    for (const [ex, { label }] of Object.entries(EXERCISES)) {
      const recent = history.filter(h => h.ex === ex).slice(-50);
      if (!recent.length) continue;
      const right = recent.filter(h => h.answer === h.truth).length;
      rows.push([label, `${percent(right, recent.length)} of last ${recent.length}`]);
      if (ex === 'highlow' || ex === 'song') continue;
      for (const { truth, answer, count } of Theory.mixUps(history, ex)) {
        if (count > 1) notes.push([`${answerName(truth)}, heard as ${answerName(answer)}`, `${count} times`]);
      }
    }
    $('progress').hidden = !rows.length;
    $('progress-body').replaceChildren(table(rows));
    if (notes.length) $('progress-body').append(
      el('p', { className: 'note', textContent: 'What you mix up most. These come up more often in your quizzes.' }), table(notes));
    show('setup');
  }

  $('reset').addEventListener('click', () => {
    if (!confirm('Clear all your saved answers? This cannot be undone.')) return;
    history = [];
    save();
    openSetup();
  });

  // ---- Sounds for each question ----
  function chordSteps(root, type, mode, tag) {
    const notes = chordNotes(root, type);
    const together = { notes, length: 2.2, tag };
    const broken = notes.map(n => ({ notes: [n], length: 0.65, tag }));
    return mode === 'together' ? [together] : mode === 'broken' ? broken : [...broken, together];
  }
  const degreeNote = (q, degree) => chordNotes(q.root, q.type)[Theory.DEGREES.indexOf(degree)];
  const pause = { notes: [], length: 0.35 };

  const progressionSteps = (chords, tag) =>
    chords.map((chord, i) => ({ notes: Progression.sound(chord), length: 1.5, tag: tag || `chord${i}` }));
  const oneChord = (chord, tag) => [{ notes: Progression.sound(chord), length: 2.4, tag }];

  function questionSteps(q) {
    if (q.ex === 'song') return progressionSteps(q.chords);
    if (q.ex === 'highlow') return [{ notes: [q.first], length: 0.9 }, { notes: [q.second], length: 1.4 }];
    const chord = chordSteps(q.root, q.type, settings.mode);
    return q.ex === 'chord' ? chord : [...chord, pause, { notes: [degreeNote(q, q.truth)], length: 1.6 }];
  }

  // The listen-again buttons shown after an answer. `auto` ones play by themselves after a mistake.
  function comparisons(q, answer) {
    const wrong = answer !== q.truth;
    if (q.ex === 'highlow') return [{ id: 'heard', label: 'Both notes', steps: questionSteps(q), auto: wrong }];
    if (q.ex === 'song') {
      // Compare just the chord that differs. The buttons above play the rest.
      const real = q.chords[q.index], changed = q.changed[q.index];
      return [
        { id: 'heard', label: `Correct: ${real}`, steps: oneChord(real, 'heard'), auto: wrong },
        { id: 'guess', label: `${findingChord() ? 'Wrong chord' : wrong ? 'Your answer' : 'Changed'}: ${changed}`, steps: oneChord(changed, 'guess'), auto: wrong },
        ...bySound() ? [] : [{ id: 'all', label: wrong ? 'Play all of your answer' : 'Play all of the changed one', steps: progressionSteps(q.changed, 'all') }],
      ];
    }
    const slow = { id: 'slow', label: 'One note at a time', steps: chordSteps(q.root, q.type, 'broken', 'slow') };
    if (q.ex === 'chord') {
      const list = [{ id: 'heard', label: `Correct: ${answerName(q.truth)}`, steps: chordSteps(q.root, q.type, 'together', 'heard'), auto: wrong }];
      if (wrong) list.push({ id: 'guess', label: `Your answer: ${answerName(answer)}`, steps: chordSteps(q.root, answer, 'together', 'guess'), auto: true });
      return [...list, slow];
    }
    const single = (id, label, degree) => ({ id, label, steps: [{ notes: [degreeNote(q, degree)], length: 1.2, tag: id }], auto: wrong });
    const list = [single('heard', `Correct: ${q.truth}`, q.truth)];
    if (wrong) list.push(single('guess', `Your answer: ${answer}`, answer));
    return [...list, slow];
  }

  function explain(q) {
    if (q.ex === 'song') {
      const place = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][q.index];
      if (bySound()) {
        const number = q.options.findIndex(o => o.id === 'changed') + 1;
        return `In sequence ${number}, the ${place} chord was ${q.changed[q.index]} instead of ${q.chords[q.index]}.`;
      }
      return `The ${place} chord is ${q.chords[q.index]}, not ${q.changed[q.index]}.`;
    }
    if (q.ex === 'highlow') {
      return `${noteName(q.first)} to ${noteName(q.second)}: ${q.distance} half step${q.distance > 1 ? 's' : ''} ${q.truth}.`;
    }
    const names = chordNames(q.root, q.type);
    const chord = `${rootName(q.root, q.type)} ${CHORDS[q.type].label.toLowerCase()}: ${names.join(' – ')}.`;
    return q.ex === 'chord' ? chord : `${chord} The note was ${names[Theory.DEGREES.indexOf(q.truth)]}.`;
  }

  // ---- Little keyboard picture ----
  function keyboard(q) {
    const notes = q.ex === 'highlow' ? [q.first, q.second] : chordNotes(q.root, q.type);
    const names = q.ex === 'highlow' ? notes.map(noteName) : chordNames(q.root, q.type);
    const isBlack = m => [1, 3, 6, 8, 10].includes(m % 12);
    const from = Math.floor(Math.min(...notes) / 12) * 12;
    const to = Math.max(from + 23, Math.ceil((Math.max(...notes) + 1) / 12) * 12 - 1);
    const W = 30, H = 96;
    let white = 0, lower = '', upper = '';
    for (let m = from; m <= to; m++) {
      const i = notes.indexOf(m), on = i >= 0;
      const black = isBlack(m);
      const x = black ? white * W - 9 : white++ * W;
      const w = black ? 18 : W, h = black ? 58 : H;
      const fill = on ? 'var(--accent)' : black ? 'light-dark(#2b3432, #0a0e0d)' : 'light-dark(#fff, #c3cdca)';
      let key = `<rect x="${x}" y="1" width="${w}" height="${h}" rx="2" fill="${fill}" stroke="light-dark(#8b9894, #3a4643)"/>`;
      if (on) key += `<text x="${x + w / 2}" y="${h - 8}" fill="var(--on-accent)">${names[i]}</text>`;
      if (black) upper += key; else lower += key;
    }
    return `<svg viewBox="-1 0 ${white * W + 2} ${H + 2}" role="img" aria-label="Piano keys: ${names.join(', ')}">${lower}${upper}</svg>`;
  }

  // ---- Quiz ----
  let session, question, answered;

  function startSession() {
    session = { total: Number(settings.count), log: [], skipped: new Set() };
    show('quiz');
    nextQuestion();
  }

  function nextQuestion() {
    if (session.log.length >= session.total) return finish();
    ask(settings.exercise === 'song'
      ? Progression.makeQuestion(partsLeft(), history, question)
      : Theory.makeQuestion(settings, history, question && question.root));
  }

  // Song parts you have not skipped in this session.
  const partsLeft = () => progressions.filter(p => !session.skipped.has(p.key));

  // "Different part": drop this question without counting it, and ask about another part.
  function swapPart() {
    if (answered) return;
    session.skipped.add(question.truth);
    ask(Progression.makeQuestion(Progression.otherParts(partsLeft(), question.songId), history));
  }

  function ask(newQuestion) {
    question = newQuestion;
    picked = null;
    window.scrollTo(0, 0);
    answered = false;
    $('prompt').textContent = findingChord() ? 'Which chord does not match?' : bySound() ? 'Which sequence matches these chords?' : PROMPTS[question.ex];
    $('target').textContent = bySound() ? Progression.write(question.chords) : '';
    $('target').hidden = !bySound();
    $('context').textContent = question.ex === 'song' ? [question.title, question.where].filter(Boolean).join(': ') : '';
    $('context').hidden = question.ex !== 'song';
    drawLyrics();
    $('options').classList.toggle('wide', question.ex === 'song');
    $('replay').hidden = fromMemory() || bySound();
    $('replay-label').textContent = question.ex === 'song' ? 'Play all' : 'Play again';
    $('swap').hidden = question.ex !== 'song' || partsLeft().length < 2;
    drawSteps();
    showCheck();
    $('feedback').hidden = true;
    $('options').replaceChildren(...question.options.map(({ id, label }, i) => {
      if (bySound()) return sequenceCard(id, i + 1);
      const button = el('button', { type: 'button', className: 'answer' }, label, el('kbd', { textContent: i + 1 }));
      button.dataset.id = id;
      button.addEventListener('click', () => answer(id));
      return button;
    }));
    updateBar();
    // Songs wait for you to press the chord buttons. Other exercises start by themselves.
    if (question.ex === 'song') { Player.stop(); mark(null); } else playQuestion();
  }

  // In this mode you see the real chords, then compare two sequences by ear.
  const bySound = () => question.ex === 'song' && ['sound', 'find'].includes(settings.songMode);
  // Here you must find the one wrong chord, which also tells which sequence is wrong.
  const findingChord = () => question.ex === 'song' && settings.songMode === 'find';
  let picked = null; // the chord you tapped last: { id, number, index, button }

  function pickChord(choice) {
    if (!findingChord() || answered) return;
    if (picked) { picked.button.classList.remove('picked'); picked.button.ariaPressed = 'false'; }
    picked = choice;
    picked.button.classList.add('picked');
    picked.button.ariaPressed = 'true';
    showCheck();
  }

  function showCheck() {
    $('check').hidden = !findingChord() || answered;
    $('check').disabled = !picked;
    $('check').textContent = picked
      ? `Sequence ${picked.number}, chord ${picked.index + 1} is wrong` : 'Tap the chord that sounds wrong';
  }

  function checkPick() {
    if (!picked || answered) return;
    const rightSequence = picked.id === 'changed', rightPlace = picked.index === question.index;
    if (rightSequence && rightPlace) return answer(question.truth);
    answer('missed', rightSequence ? 'Right sequence, but a different chord'
      : rightPlace ? 'Right chord number, but the other sequence' : 'Not quite');
  }

  function sequenceCard(id, number) {
    const chords = id === 'changed' ? question.changed : question.chords;
    const tag = i => `sequence${number}-${i}`;
    const notes = el('div', { className: 'notes' }, ...chords.map((chord, i) => {
      const button = el('button', { type: 'button', textContent: i + 1, ariaLabel: `Sequence ${number}, chord ${i + 1}` });
      button.dataset.id = tag(i);
      button.addEventListener('click', () => {
        play(oneChord(chord, tag(i)));
        pickChord({ id, number, index: i, button });
      });
      return button;
    }));
    notes.style.setProperty('--columns', chords.length > 4 ? 3 : chords.length);
    const all = el('button', { type: 'button', textContent: 'Play all' });
    all.addEventListener('click', () => play(progressionSteps(chords).map((step, i) => ({ ...step, tag: tag(i) }))));
    const pick = el('button', { type: 'button', className: 'answer', textContent: `Pick sequence ${number}` });
    pick.dataset.id = id;
    pick.addEventListener('click', () => answer(id));
    pick.hidden = findingChord();
    const card = el('section', { className: 'sequence' }, el('h2', { textContent: `Sequence ${number}` }), notes,
      el('div', { className: 'choices' }, all, pick));
    card.dataset.sequence = id;
    return card;
  }

  // After answering: color both sequences and show the chord names on the buttons.
  function revealSequences(chosen) {
    for (const card of $('options').querySelectorAll('.sequence')) {
      const id = card.dataset.sequence;
      if (id === question.truth) card.classList.add('right');
      else if (id === chosen || findingChord()) card.classList.add('wrong');
      const chords = id === 'changed' ? question.changed : question.chords;
      card.querySelectorAll('.notes button').forEach((button, i) => {
        button.textContent = chords[i];
        button.ariaLabel = null;
        if (id === 'changed' && i === question.index) button.classList.add('culprit');
        else if (picked && picked.button === button) button.classList.add('missed');
        button.classList.remove('picked');
        button.ariaPressed = null;
      });
      card.querySelector('.answer').hidden = true;
    }
  }

  // Long parts start with four lines, so the chord buttons stay within reach.
  function drawLyrics(all = false) {
    const lines = question.lyrics || [];
    const shown = all || lines.length <= 5 ? lines : lines.slice(0, 4);
    $('lyrics').hidden = !lines.length;
    $('lyrics').replaceChildren(...shown.map(textContent => el('p', { textContent })));
    if (shown.length === lines.length) return;
    const more = el('button', { type: 'button', textContent: 'Show all lyrics' });
    more.addEventListener('click', () => drawLyrics(true));
    $('lyrics').append(more);
  }

  // One button per chord. The names stay hidden until you have answered.
  function drawSteps() {
    const chords = question.ex === 'song' && !fromMemory() && !bySound() ? question.chords : [];
    $('steps').style.setProperty('--columns', chords.length > 4 ? 3 : chords.length || 1);
    $('steps').replaceChildren(...chords.map((chord, i) => {
      const button = el('button', { type: 'button', textContent: answered ? `${i + 1}: ${chord}` : `Chord ${i + 1}` });
      button.dataset.id = `chord${i}`;
      button.addEventListener('click', () => play(oneChord(chord, `chord${i}`)));
      return button;
    }));
  }

  // In this mode the song stays silent until you have answered.
  const fromMemory = () => question.ex === 'song' && settings.songMode === 'memory' && !answered;

  function updateBar() {
    const done = session.log.length;
    const right = session.log.filter(h => h.answer === h.truth).length;
    $('counter').textContent = `Question ${Math.min(done + (answered ? 0 : 1), session.total)} of ${session.total}`;
    $('score').textContent = `${right} correct`;
    $('meter').max = session.total;
    $('meter').value = done;
  }

  function playQuestion() {
    play(questionSteps(question));
  }

  // Plays sounds and lights up the matching listen-again button.
  function play(steps) {
    mark(null);
    Player.play(settings.instrument, steps, mark);
  }
  function mark(tag) {
    for (const button of document.querySelectorAll('#steps button, #compare button, .notes button')) button.classList.toggle('sounding', button.dataset.id === tag);
  }

  function answer(id, partly) {
    if (answered) return;
    answered = true;
    const right = id === question.truth;
    const entry = { ex: question.ex, truth: question.truth, answer: id };
    if (question.name) entry.name = question.name;
    $('replay').hidden = bySound();
    $('swap').hidden = true;
    drawSteps();
    showCheck();
    session.log.push(entry);
    history.push(entry);
    save();
    updateBar();

    if (bySound()) revealSequences(id);
    for (const button of $('options').querySelectorAll('.answer')) {
      button.disabled = true;
      if (button.dataset.id === question.truth) button.classList.add('right');
      else if (button.dataset.id === id) button.classList.add('wrong');
    }
    $('verdict').textContent = right ? 'Correct' : question.ex === 'song' ? partly || 'Not quite' : `Not quite. It was ${question.ex === 'member' ? 'the ' : ''}${question.ex === 'member' && question.truth !== 'Root' ? question.truth : answerName(question.truth).toLowerCase()}.`;
    $('verdict').className = right ? 'right' : 'wrong';
    $('explain').textContent = explain(question);
    $('keys').innerHTML = question.ex === 'song' ? '' : keyboard(question);
    $('keys').hidden = question.ex === 'song';

    const list = comparisons(question, id);
    $('compare').replaceChildren(...list.map(({ id, label, steps }) => {
      const button = el('button', { type: 'button', textContent: label });
      button.dataset.id = id;
      button.addEventListener('click', () => play(steps));
      return button;
    }));
    $('next').textContent = session.log.length >= session.total ? 'See results' : 'Next';
    $('feedback').hidden = false;
    $('next').focus({ preventScroll: true });
    $('next').scrollIntoView({ block: 'nearest' });

    const auto = list.filter(c => c.auto);
    if (auto.length) play([pause, ...auto.flatMap(c => c.steps)]);
  }

  $('replay').addEventListener('click', playQuestion);
  $('swap').addEventListener('click', swapPart);
  $('check').addEventListener('click', checkPick);
  $('next').addEventListener('click', nextQuestion);
  $('end').addEventListener('click', () => session.log.length ? finish() : (Player.stop(), openSetup()));

  document.addEventListener('keydown', event => {
    if ($('quiz').hidden || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (event.key.toLowerCase() === 'r' && !$('replay').hidden) playQuestion();
    const option = question.options[Number(event.key) - 1];
    if (option && !findingChord()) answer(option.id);
  });

  // ---- Results ----
  function finish() {
    Player.stop();
    const { log } = session;
    const isRight = h => h.answer === h.truth;
    $('result-title').textContent = `${log.filter(isRight).length} of ${log.length} correct`;
    const rows = [...new Set(log.map(h => h.truth))].map(truth => {
      const asked = log.filter(h => h.truth === truth);
      return [asked[0].name || answerName(truth), `${asked.filter(isRight).length} of ${asked.length}`];
    });
    $('result-body').replaceChildren(table(rows));
    show('results');
    $('again').focus();
  }
  $('again').addEventListener('click', startSession);
  $('change').addEventListener('click', openSetup);

  openSetup();

  // Keep a copy for offline use. Only works from a web address, not a double-clicked file.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('../sw.js').catch(() => { /* still works online */ });
  }
})();
