// Music knowledge and question-making. No sound and no screen code in here,
// so it can be tested on its own (see tests/run.js).
(function (root) {
  // Each chord is a recipe: how many half steps each note sits above the root.
  const CHORDS = {
    maj:  { label: 'Major',       steps: [0, 4, 7] },
    min:  { label: 'Minor',       steps: [0, 3, 7] },
    dim:  { label: 'Diminished',  steps: [0, 3, 6] },
    aug:  { label: 'Augmented',   steps: [0, 4, 8] },
    dom7: { label: 'Dominant 7th', steps: [0, 4, 7, 10] },
    maj7: { label: 'Major 7th',   steps: [0, 4, 7, 11] },
    min7: { label: 'Minor 7th',   steps: [0, 3, 7, 10] },
  };
  const DEGREES = ['Root', '3rd', '5th', '7th'];

  // How far apart the two notes are in the high/low exercise, in half steps.
  const GAPS = { wide: [5, 12], medium: [2, 4], narrow: [1, 1] };

  // Lowest and highest root note for each instrument (60 = middle C).
  const RANGES = { piano: [48, 64], guitar: [45, 60] };

  // ---- Note names ----
  const LETTERS = 'CDEFGAB';
  const LETTER_PITCH = [0, 2, 4, 5, 7, 9, 11];
  const FLAT_ROOTS  = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const MINOR_ROOTS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
  const DIM_ROOTS   = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

  const noteName = midi => FLAT_ROOTS[midi % 12];

  function rootName(midi, type) {
    if (type === 'aug' && midi % 12 === 6) return 'G♭'; // avoids a double sharp
    const names = type === 'dim' ? DIM_ROOTS
      : type === 'min' || type === 'min7' ? MINOR_ROOTS : FLAT_ROOTS;
    return names[midi % 12];
  }

  // Chord notes use every other letter (C-E-G), so C minor is C-E♭-G, not C-D♯-G.
  function chordNames(rootMidi, type) {
    const first = LETTERS.indexOf(rootName(rootMidi, type)[0]);
    return CHORDS[type].steps.map((step, i) => {
      const letter = (first + i * 2) % 7;
      const offset = ((rootMidi + step - LETTER_PITCH[letter]) % 12 + 18) % 12 - 6;
      return LETTERS[letter] + (offset > 0 ? '♯'.repeat(offset) : '♭'.repeat(-offset));
    });
  }

  const chordNotes = (rootMidi, type) => CHORDS[type].steps.map(s => rootMidi + s);

  // ---- Picking what to ask ----
  const randInt = (lo, hi, rng) => lo + Math.floor(rng() * (hi - lo + 1));

  // Things missed recently get up to 4 times the chance of being asked.
  function weight(history, exercise, id) {
    const recent = history.filter(h => h.ex === exercise && h.truth === id).slice(-20);
    if (!recent.length) return 1;
    return 1 + 3 * recent.filter(h => h.answer !== id).length / recent.length;
  }

  function pickWeighted(ids, weightOf, rng) {
    const weights = ids.map(weightOf);
    let r = rng() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ids.length; i++) {
      r -= weights[i];
      if (r < 0) return ids[i];
    }
    return ids[ids.length - 1];
  }

  function pickRoot(instrument, previous, rng) {
    const [lo, hi] = RANGES[instrument];
    let midi;
    do midi = randInt(lo, hi, rng); while (midi === previous);
    return midi;
  }

  function makeQuestion(settings, history, previousRoot, rng = Math.random) {
    const ex = settings.exercise;
    const rootMidi = pickRoot(settings.instrument, previousRoot, rng);

    if (ex === 'highlow') {
      const truth = rng() < 0.5 ? 'higher' : 'lower';
      const distance = randInt(...GAPS[settings.gap], rng);
      const [first, second] = truth === 'higher'
        ? [rootMidi, rootMidi + distance] : [rootMidi + distance, rootMidi];
      return {
        ex, truth, root: rootMidi, distance, first, second,
        options: [{ id: 'higher', label: 'Higher' }, { id: 'lower', label: 'Lower' }],
      };
    }

    if (ex === 'chord') {
      const type = pickWeighted(settings.types, id => weight(history, ex, id), rng);
      return {
        ex, truth: type, root: rootMidi, type,
        options: settings.types.map(id => ({ id, label: CHORDS[id].label })),
      };
    }

    // 'member': which note of the chord was played?
    const type = settings.types[randInt(0, settings.types.length - 1, rng)];
    const degrees = DEGREES.slice(0, CHORDS[type].steps.length);
    const truth = pickWeighted(degrees, id => weight(history, ex, id), rng);
    return {
      ex, truth, root: rootMidi, type,
      options: degrees.map(id => ({ id, label: id })),
    };
  }

  // The most common wrong answers, for example "diminished heard as minor".
  function mixUps(history, exercise, limit = 3) {
    const counts = new Map();
    for (const h of history.filter(h => h.ex === exercise).slice(-200)) {
      if (h.answer === h.truth) continue;
      const key = h.truth + '|' + h.answer;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([key, count]) => {
      const [truth, answer] = key.split('|');
      return { truth, answer, count };
    });
  }

  const Theory = { CHORDS, DEGREES, GAPS, RANGES, noteName, rootName, chordNames, chordNotes, weight, makeQuestion, mixUps };
  root.Theory = Theory;
})(this);
