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
