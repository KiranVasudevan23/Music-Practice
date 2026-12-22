// Connects everything: reads the setup, runs the quiz, and saves progress.
(function () {
  const $ = id => document.getElementById(id);
  const { CHORDS, noteName, rootName, chordNames, chordNotes } = Theory;

  const EXERCISES = {
    chord:   { label: 'Chord type',          hint: 'Hear a chord. Is it major, minor, or something else?' },
    member:  { label: 'Note within a chord', hint: 'Hear a chord, then one of its notes. Which one was it?' },
    highlow: { label: 'High or low',         hint: 'Hear two notes. Was the second higher or lower?' },
  };
  const PROMPTS = {
    chord: 'What type of chord is this?',
    member: 'Which note of the chord came last?',
    highlow: 'Was the second note higher or lower?',
  };

  // ---- Saving (stays in this browser, on this computer) ----
  const KEY = 'ear-trainer';
  const saved = load();
  const settings = Object.assign({
    exercise: 'chord', types: ['maj', 'min'], mode: 'together',
    instrument: 'piano', gap: 'wide', count: '10',
  }, saved.settings);
  let history = saved.history || []; // every answer: { ex, truth, answer }
  if (!EXERCISES[settings.exercise]) settings.exercise = 'chord'; // the song quiz now has its own page

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  }
  function save() {
    history = history.slice(-2000);
    try { localStorage.setItem(KEY, JSON.stringify({ settings, history })); } catch { /* still usable */ }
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
    if (typesProblem()) { $('types-error').textContent = typesProblem(); return; }
    startSession();
  });

  function readForm() {
    const data = new FormData(form);
    for (const name of ['exercise', 'instrument', 'gap', 'count']) settings[name] = data.get(name);
    settings.types = data.getAll('types');
    for (const part of form.querySelectorAll('[data-for]')) {
      part.hidden = !part.dataset.for.split(' ').includes(settings.exercise);
    }
    $('types-error').textContent = '';
  }

  // "Play the chord" sits on the question screen, so you can change it as you go.
  const modeChoice = $('play-mode');
  for (const input of modeChoice.querySelectorAll('input')) input.checked = input.value === settings.mode;
  modeChoice.addEventListener('change', event => {
    settings.mode = event.target.value;
    save();
    playQuestion(); // hear it the new way straight away
  });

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
      if (ex === 'highlow') continue;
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

  function questionSteps(q) {
    if (q.ex === 'highlow') return [{ notes: [q.first], length: 0.9 }, { notes: [q.second], length: 1.4 }];
    const chord = chordSteps(q.root, q.type, settings.mode);
    return q.ex === 'chord' ? chord : [...chord, pause, { notes: [degreeNote(q, q.truth)], length: 1.6 }];
  }

  // The listen-again buttons shown after an answer. `auto` ones play by themselves after a mistake.
  function comparisons(q, answer) {
    const wrong = answer !== q.truth;
    if (q.ex === 'highlow') return [{ id: 'heard', label: 'Both notes', steps: questionSteps(q), auto: wrong }];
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
    session = { total: Number(settings.count), log: [] };
    show('quiz');
    nextQuestion();
  }

  function nextQuestion() {
    if (session.log.length >= session.total) return finish();
    ask(Theory.makeQuestion(settings, history, question && question.root));
  }

  function ask(newQuestion) {
    question = newQuestion;
    window.scrollTo(0, 0);
    answered = false;
    $('play-mode').hidden = question.ex === 'highlow';
    $('prompt').textContent = PROMPTS[question.ex];
    $('feedback').hidden = true;
    $('options').replaceChildren(...question.options.map(({ id, label }, i) => {
      const button = el('button', { type: 'button', className: 'answer' }, label, el('kbd', { textContent: i + 1 }));
      button.dataset.id = id;
      button.addEventListener('click', () => answer(id));
      return button;
    }));
    updateBar();
    playQuestion();
  }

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
    for (const button of document.querySelectorAll('#compare button')) button.classList.toggle('sounding', button.dataset.id === tag);
  }

  function answer(id) {
    if (answered) return;
    answered = true;
    const right = id === question.truth;
    const entry = { ex: question.ex, truth: question.truth, answer: id };
    session.log.push(entry);
    history.push(entry);
    save();
    updateBar();

    for (const button of $('options').querySelectorAll('.answer')) {
      button.disabled = true;
      if (button.dataset.id === question.truth) button.classList.add('right');
      else if (button.dataset.id === id) button.classList.add('wrong');
    }
    $('verdict').textContent = right ? 'Correct' : `Not quite. It was ${question.ex === 'member' ? 'the ' : ''}${question.ex === 'member' && question.truth !== 'Root' ? question.truth : answerName(question.truth).toLowerCase()}.`;
    $('verdict').className = right ? 'right' : 'wrong';
    $('explain').textContent = explain(question);
    $('keys').innerHTML = keyboard(question);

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
  $('next').addEventListener('click', nextQuestion);
  $('end').addEventListener('click', () => session.log.length ? finish() : (Player.stop(), openSetup()));

  document.addEventListener('keydown', event => {
    if ($('quiz').hidden || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (event.key.toLowerCase() === 'r') playQuestion();
    const option = question.options[Number(event.key) - 1];
    if (option) answer(option.id);
  });

  // ---- Results ----
  function finish() {
    Player.stop();
    const { log } = session;
    const isRight = h => h.answer === h.truth;
    $('result-title').textContent = `${log.filter(isRight).length} of ${log.length} correct`;
    const rows = [...new Set(log.map(h => h.truth))].map(truth => {
      const asked = log.filter(h => h.truth === truth);
      return [answerName(truth), `${asked.filter(isRight).length} of ${asked.length}`];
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
