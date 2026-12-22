// Song quiz: asks about the chords of your saved songs, and saves progress.
(function () {
  const $ = id => document.getElementById(id);
  // ---- Saving (stays in this browser, on this computer) ----
  const KEY = 'song-quiz';
  const MODES = ['sound', 'find', 'names', 'memory'];
  const saved = load();
  const settings = Object.assign({ songMode: 'sound', instrument: 'piano', count: '10' }, saved.settings);
  if (!MODES.includes(settings.songMode)) settings.songMode = 'sound';
  let history = saved.history || []; // every answer: { ex: 'song', truth, answer }
  const progressions = savedProgressions();

  // The quiz used to be part of the ear trainer. The first time, bring its answers across.
  function load() {
    try {
      const own = JSON.parse(localStorage.getItem(KEY));
      if (own) return own;
      const old = JSON.parse(localStorage.getItem('ear-trainer'));
      const { songMode, instrument, count } = old.settings;
      return { settings: { songMode, instrument, count }, history: old.history.filter(h => h.ex === 'song') };
    } catch { return {}; }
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
  const percent = (right, total) => Math.round(100 * right / total) + '%';

  function table(rows) {
    const body = el('tbody');
    for (const [a, b] of rows) body.append(el('tr', {}, el('td', { textContent: a }), el('td', { textContent: b })));
    return el('table', {}, body);
  }

  // ---- Setup screen ----
  const form = $('setup');
  for (const input of form.querySelectorAll('input')) input.checked = settings[input.name] === input.value;
  form.addEventListener('change', () => { readForm(); save(); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (progressions.length) startSession();
  });

  function readForm() {
    const data = new FormData(form);
    for (const name of ['songMode', 'instrument', 'count']) settings[name] = data.get(name);
  }

  function openSetup() {
    readForm();
    $('song-empty').hidden = progressions.length > 0;
    $('start').disabled = !progressions.length;
    const recent = history.slice(-50);
    const right = recent.filter(h => h.answer === h.truth).length;
    $('progress').hidden = !recent.length;
    if (recent.length) $('progress-body').replaceChildren(table([['Correct', `${percent(right, recent.length)} of last ${recent.length}`]]));
    show('setup');
  }

  $('reset').addEventListener('click', () => {
    if (!confirm('Clear all your saved quiz answers? This cannot be undone.')) return;
    history = [];
    save();
    openSetup();
  });

  // ---- Sounds for each question ----
  const pause = { notes: [], length: 0.35 };

  const progressionSteps = (chords, tag) =>
    chords.map((chord, i) => ({ notes: Progression.sound(chord), length: 1.5, tag: tag || `chord${i}` }));
  const oneChord = (chord, tag) => [{ notes: Progression.sound(chord), length: 2.4, tag }];

  // The listen-again buttons shown after an answer. `auto` ones play by themselves after a mistake.
  function comparisons(q, answer) {
    const wrong = answer !== q.truth;
    // Compare just the chord that differs. The buttons above play the rest.
    const real = q.chords[q.index], changed = q.changed[q.index];
    return [
      { id: 'heard', label: `Correct: ${real}`, steps: oneChord(real, 'heard'), auto: wrong },
      { id: 'guess', label: `${findingChord() ? 'Wrong chord' : wrong ? 'Your answer' : 'Changed'}: ${changed}`, steps: oneChord(changed, 'guess'), auto: wrong },
      ...bySound() ? [] : [{ id: 'all', label: wrong ? 'Play all of your answer' : 'Play all of the changed one', steps: progressionSteps(q.changed, 'all') }],
    ];
  }

  function explain(q) {
    const place = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][q.index];
    if (bySound()) {
      const number = q.options.findIndex(o => o.id === 'changed') + 1;
      return `In sequence ${number}, the ${place} chord was ${q.changed[q.index]} instead of ${q.chords[q.index]}.`;
    }
    return `The ${place} chord is ${q.chords[q.index]}, not ${q.changed[q.index]}.`;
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
    ask(Progression.makeQuestion(partsLeft(), history, question));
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
    $('prompt').textContent = findingChord() ? 'Which chord does not match?' : bySound() ? 'Which sequence matches these chords?' : 'Which progression is correct?';
    $('target').textContent = bySound() ? Progression.write(question.chords) : '';
    $('target').hidden = !bySound();
    $('context').textContent = [question.title, question.where].filter(Boolean).join(': ');
    drawLyrics();
    $('replay').hidden = fromMemory() || bySound();
    $('swap').hidden = partsLeft().length < 2;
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
    Player.stop(); // waits for you to press the chord buttons
    mark(null);
  }

  // In this mode you see the real chords, then compare two sequences by ear.
  const bySound = () => ['sound', 'find'].includes(settings.songMode);
  // Here you must find the one wrong chord, which also tells which sequence is wrong.
  const findingChord = () => settings.songMode === 'find';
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
    const chords = !fromMemory() && !bySound() ? question.chords : [];
    $('steps').style.setProperty('--columns', chords.length > 4 ? 3 : chords.length || 1);
    $('steps').replaceChildren(...chords.map((chord, i) => {
      const button = el('button', { type: 'button', textContent: answered ? `${i + 1}: ${chord}` : `Chord ${i + 1}` });
      button.dataset.id = `chord${i}`;
      button.addEventListener('click', () => play(oneChord(chord, `chord${i}`)));
      return button;
    }));
  }

  // In this mode the song stays silent until you have answered.
  const fromMemory = () => settings.songMode === 'memory' && !answered;

  function updateBar() {
    const done = session.log.length;
    const right = session.log.filter(h => h.answer === h.truth).length;
    $('counter').textContent = `Question ${Math.min(done + (answered ? 0 : 1), session.total)} of ${session.total}`;
    $('score').textContent = `${right} correct`;
    $('meter').max = session.total;
    $('meter').value = done;
  }

  function playQuestion() {
    play(progressionSteps(question.chords));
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
    $('verdict').textContent = right ? 'Correct' : partly || 'Not quite';
    $('verdict').className = right ? 'right' : 'wrong';
    $('explain').textContent = explain(question);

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
      return [asked[0].name, `${asked.filter(isRight).length} of ${asked.length}`];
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
