// Open tests/index.html in a browser to run these checks.
const T = Theory, S = Synth;
function assert(ok, message) { if (!ok) throw new Error(message || 'check failed'); }
assert.strictEqual = (a, b, m) => assert(a === b, `${m || ''} expected ${b}, got ${a}`);
assert.notStrictEqual = (a, b) => assert(a !== b, `did not expect ${a}`);
assert.deepStrictEqual = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));

// Spelling
assert.deepStrictEqual(T.chordNames(60, 'min'), ['C', 'E♭', 'G']);
assert.deepStrictEqual(T.chordNames(62, 'maj'), ['D', 'F♯', 'A']);
assert.deepStrictEqual(T.chordNames(59, 'dim'), ['B', 'D', 'F']);
assert.deepStrictEqual(T.chordNames(60, 'aug'), ['C', 'E', 'G♯']);
assert.deepStrictEqual(T.chordNames(67, 'dom7'), ['G', 'B', 'D', 'F']);
const pitch = n => [0, 2, 4, 5, 7, 9, 11]['CDEFGAB'.indexOf(n[0])]
  + (n.match(/♯/g) || []).length - (n.match(/♭/g) || []).length;
for (const type in T.CHORDS) for (let m = 48; m < 60; m++) {
  const notes = T.chordNotes(m, type);
  T.chordNames(m, type).forEach((n, i) => assert.strictEqual((pitch(n) + 12) % 12, notes[i] % 12, n));
}

// Questions
const base = { instrument: 'piano', types: Object.keys(T.CHORDS), gap: 'wide' };
for (const instrument of ['piano', 'guitar']) for (const exercise of ['highlow', 'chord', 'member'])
  for (const gap of ['wide', 'medium', 'narrow']) {
    let previous;
    for (let i = 0; i < 1000; i++) {
      const q = T.makeQuestion({ ...base, instrument, exercise, gap }, [], previous);
      assert(q.options.some(o => o.id === q.truth));
      assert.notStrictEqual(q.root, previous);
      if (exercise === 'highlow') {
        assert.strictEqual(q.truth === 'higher', q.second > q.first);
        const d = Math.abs(q.second - q.first);
        assert(d >= T.GAPS[gap][0] && d <= T.GAPS[gap][1]);
      }
      previous = q.root;
    }
  }

// Missed chords come up more often
const history = Array.from({ length: 10 }, () => ({ ex: 'chord', truth: 'dim', answer: 'min' }));
let dim = 0;
for (let i = 0; i < 5000; i++)
  if (T.makeQuestion({ ...base, exercise: 'chord', types: ['min', 'dim'] }, history).truth === 'dim') dim++;
assert(dim / 5000 > 0.75 && dim / 5000 < 0.85, 'expected about 80%, got ' + dim / 5000);
assert.deepStrictEqual(T.mixUps(history, 'chord'), [{ truth: 'dim', answer: 'min', count: 10 }]);

// Song progressions
const P = Progression, eq = assert.deepStrictEqual;
eq(P.sound('C'), [48, 52, 55]);
eq(P.sound('Am7'), [57, 60, 64, 67]);
eq(P.sound('Cmaj7'), [48, 52, 55, 59]);
eq(P.sound('Bdim'), [59, 62, 65]);
eq(P.sound('Dsus4'), [50, 55, 57]);
eq(P.sound('G/B'), [47, 55, 59, 62]);
eq(P.sound('Cadd9'), [48, 52, 55, 62]);
eq(P.sound('Am7b5'), [57, 60, 63, 67]);
eq(P.sound('Bb5'), [58, 65, 70]);
eq(['G', 'Em', 'G7', 'Cmaj7', 'F#m7', 'D/F#'].map(P.flip), ['Gm', 'E', 'Gm7', 'Cm7', 'F#7', 'Dm/F#']);
eq(P.shorten('G G D Em C G D Em C G'.split(' ')), { chords: ['G', 'D', 'Em', 'C'], partial: false });
eq(P.shorten('G D A E B C F'.split(' ')), { chords: ['G', 'D', 'A', 'E'], partial: true });
const songs = [
  { id: 'a', title: 'A', transpose: 0, text: '[Verse]\nG D Em C\n[Verse 2]\nG D Em C\n[Chorus]\nC G D' },
  { id: 'b', title: 'B', transpose: 2, text: 'Am F' },
  { id: 'c', title: 'No chords', transpose: 0, text: 'La la la' },
];
const found = P.fromSongs(songs);
eq(found.map(p => p.title + p.section), ['AVerse', 'AChorus', 'B']);
eq(found[2].chords, ['Bm', 'G']);
const parts = [['a', 'Outro'], ['a', 'Verse 1'], ['a', 'Pre-Chorus'], ['b', 'Solo'], ['c', 'Verse']].map(([songId, section]) => ({ songId, section }));
const names = list => list.map(p => p.songId + p.section);
eq(names(P.otherParts(parts, 'a')), ['aVerse 1', 'aPre-Chorus']);
eq(names(P.otherParts(parts, 'b')), ['bSolo']);
eq(names(P.otherParts(parts, 'z')), ['aVerse 1', 'aPre-Chorus', 'cVerse']);
const twins = P.fromSongs([{ id: 't', title: 'T', transpose: 0, text: '[Intro]\nG D Em C\n[Verse]\nG D Em C\nLa la la\n[Outro]\nC G D' }]);
eq(twins.map(p => [p.section, p.lyrics]), [['Verse', ['La la la']], ['Outro', []]]);
let last, firstIsRight = 0;
for (let i = 0; i < 3000; i++) {
  const q = P.makeQuestion(found, [], last);
  assert(!last || q.songId !== last.songId, 'same song twice in a row');
  last = q;
  const differences = q.chords.filter((c, n) => c !== q.changed[n]).length;
  assert(differences === 1 && q.chords[q.index] !== q.changed[q.index], 'exactly one chord should change');
  assert(q.options.length === 2 && q.options.some(o => o.id === q.truth));
  if (q.options[0].id === q.truth) firstIsRight++;
}
// A song with many parts should not crowd out a song with one
const mix = P.fromSongs([
  { id: 'long', title: 'L', transpose: 0, text: '[Verse]\nG D Em\n[Chorus]\nC G D\n[Bridge]\nAm F C\n[Outro]\nEm C D' },
  { id: 'short', title: 'S', transpose: 0, text: 'A E D' }, { id: 'other', title: 'O', transpose: 0, text: 'E B A' }]);
const asked = {};
let before;
for (let i = 0; i < 6000; i++) { before = P.makeQuestion(mix, [], before); asked[before.name] = (asked[before.name] || 0) + 1; }
const longTotal = ['L, Verse', 'L, Chorus', 'L, Bridge', 'L, Outro'].map(n => asked[n]);
assert(longTotal.every(n => n > 400 && n < 600), 'parts evenly mixed: ' + longTotal);
assert(asked.S > 1800 && asked.S < 2200 && asked.O > 1800 && asked.O < 2200, 'songs evenly mixed');
// With one song, at least the part changes
const single = mix.filter(p => p.songId === 'long');
for (let i = 0; i < 500; i++) { const q = P.makeQuestion(single, [], before); assert(q.truth !== before.truth, 'same part twice in a row'); before = q; }

assert(firstIsRight > 1350 && firstIsRight < 1650, 'right answer should be in either place equally');

// Tuning: find the strongest frequency near the target and measure the error in cents
function centsOff(samples, rate, f) {
  let best = -1, at = 0;
  const from = Math.floor(rate * 0.1), n = Math.floor(rate * 1.2);
  for (let cents = -40; cents <= 40; cents += 1) {
    const w = 2 * Math.PI * f * Math.pow(2, cents / 1200) / rate;
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      const v = samples[from + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
      re += v * Math.cos(w * i); im += v * Math.sin(w * i);
    }
    const power = re * re + im * im;
    if (power > best) { best = power; at = cents; }
  }
  return at;
}
for (const rate of [44100, 48000]) for (const name of ['piano', 'guitar']) {
  let worst = 0, peak = 0;
  const start = Date.now();
  let count = 0, spent = 0;
  for (let m = 33; m <= 76; m += 4) {
    const t = Date.now();
    const s = S[name](m, rate);
    spent += Date.now() - t; count++;
    for (const v of s) { assert(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); }
    worst = Math.max(worst, Math.abs(centsOff(s, rate, S.frequency(m))));
  }
  log(`${name} at ${rate}: worst tuning error ${worst} cents, peak ${peak.toFixed(2)}, ${(spent / count).toFixed(0)} ms per note`);
  assert(worst <= 4);
}
log('All tests passed');
