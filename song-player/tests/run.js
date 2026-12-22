// Open tests/index.html in a browser to run these checks.
function same(actual, expected, name) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${name}: expected ${b}, got ${a}`);
}
const simple = line => line.words ? line.words.map(w => w.map(p => (p.chord && `[${p.chord}]`) + p.text).join('')).join('~') : line.text;
const first = text => simple(Music.parse(text)[0]);

for (const c of ['C', 'F#m7', 'Bbmaj7', 'Dsus4', 'G/B', 'Cadd9', 'E7#9', 'Am7b5', 'C6/9', 'Bdim', 'Eaug', 'C(add9)', '(G)', 'G-D-Em', 'A7sus4', 'E♭m'])
  same(Music.isChord(c), true, c);
for (const w of ['Baby', 'Hello', 'Be', 'Dad', 'Good', 'Face', 'and', 'I', 'H', 'Dim', 'Every', ''])
  same(Music.isChord(w), false, w);
same(Music.isChordLine('| G  | D/F# | Em  x2'), true, 'bar lines');
same(Music.isChordLine('A day in the sun'), false, 'lyric starting with A');

same(first('G      D\nTuning up'), '[G]Tuning ~[D]up', 'chords above');
same(first('    C\nWonderful'), 'Wond[C]erful', 'chord inside a word');
same(first('G    D     A\nHello'), '[G]Hello[D] ~[A] ', 'chords past the end');
same(first('G  D\nSlow roll'), '[G]Slo[D]w ~roll', 'chord inside a short word');
same(first('G   D\nSlow roll'), '[G]Slow ~[D]roll', 'chord on the space before a word');
same(first('[G]Tuning [D]up'), '[G]Tuning ~[D]up', 'inline chords');
same(first('[ch]G[/ch]      [ch]D[/ch]\nTuning up'), '[G]Tuning ~[D]up', 'tagged chords');
same(Music.parse('[Verse 1]\nG D\n\nChorus:\nC\nC\nLa\ne|--3--0--|\n{title: x}').map(l => l.kind),
  ['section', 'chords', 'blank', 'section', 'chords', 'lyric', 'tab'], 'line kinds');

const move = (text, n) => Music.transpose(Music.parse(text), n).map(simple);
same(move('G  D/F#  Em7', 2), ['A  E/G#  F#m7'], 'up 2');
same(move('C  Am  F', 3), ['Eb  Cm  Ab'], 'flat key');
same(move('Am  N.C.  G', -2), ['Gm  N.C.  F'], 'down 2');
same(move('| Bb | F |', 12), ['| Bb | F |'], 'octave');
same(move('Bmaj7  E', 1), ['Cmaj7  F'], 'wraps past B');
same(Music.details('{title: My Song}\n{artist: Me}\n[G]La'), { title: 'My Song', artist: 'Me', writers: '' }, 'details');

same(Music.sections('G D\n[Verse 1]\nG   D\nLa la\n[C]Oh (Em) \n[Chorus]\nC-G  x2  N.C.\ne|--3--0--|', 0),
  [{ name: '', chords: ['G', 'D'], lyrics: [] }, { name: 'Verse 1', chords: ['G', 'D', 'C'], lyrics: ['La la', 'Oh (Em)'] }, { name: 'Chorus', chords: ['C', 'G'], lyrics: [] }], 'sections');
same(Music.sections('G      D            C\nWonder of   it all\n[Am]Hel[G]lo [C]again\nx4')[0].lyrics, ['Wonder of it all', 'Hello again'], 'plain lyrics');
same(Music.sections('[Verse]\nG D', 2), [{ name: 'Verse', chords: ['A', 'E'], lyrics: [] }], 'sections follow transpose');

// Chord diagrams: every shape must have the right notes and be possible to hold
const TONES = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7],
  '7sus4': [0, 5, 7, 10], add9: [0, 2, 4, 7], madd9: [0, 2, 3, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 69: [0, 2, 4, 7, 9],
  9: [0, 2, 4, 7, 10], maj9: [0, 2, 4, 7, 11], m9: [0, 2, 3, 7, 10], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10],
  aug: [0, 4, 8], 5: [0, 7], '7#9': [0, 3, 4, 7, 10], '7b9': [0, 1, 4, 7, 10], '7#5': [0, 4, 8, 10], 13: [0, 4, 7, 9, 10], mmaj7: [0, 3, 7, 11],
};
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteOf = name => (NOTES.indexOf(name[0]) + (name[1] === '#' ? 1 : name[1] === 'b' ? 11 : 0)) % 12;
function checkShape(label) {
  const [, rootName, type, bassName] = label.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
  const shape = Shapes.find(label), rootNote = noteOf(rootName), bass = noteOf(bassName || rootName);
  const fail = why => { throw new Error(`${label}: ${why} ${JSON.stringify(shape)}`); };
  if (!shape || shape.note) fail('has no shape');
  const { frets, fingers } = shape, wanted = TONES[type].map(t => (t + rootNote) % 12);
  if (frets.length !== 6 || fingers.length !== 6) fail('needs six strings');
  const sounding = frets.map((f, i) => f === null ? null : ([4, 9, 2, 7, 11, 4][i] + f) % 12).filter(n => n !== null);
  if (sounding[0] !== bass) fail('wrong bass note');
  if (sounding.some((n, i) => !wanted.includes(n) && !(i === 0 && bassName))) fail('wrong note');
  // The fifth is often left out of bigger chords. Everything else must be there.
  if (wanted.some(n => !sounding.includes(n) && !(TONES[type].length > 3 && n === (rootNote + 7) % 12))) fail('missing note');
  const pressed = frets.filter(f => f > 0);
  if (Math.max(...pressed) - Math.min(...pressed) > 3) fail('too wide');
  frets.forEach((f, i) => {
    if ((f > 0) !== (fingers[i] > 0)) fail('finger without a fret');
    fingers.forEach((other, j) => {
      if (!fingers[i] || !other) return;
      if (fingers[i] === other && f !== frets[j]) fail('one finger on two frets');
      if (fingers[i] < other && f > frets[j]) fail('crossed fingers');
      if (fingers[i] === other && frets.slice(i, j).some(between => between === null || between < f)) fail('barre over an open string');
    });
  });
}
let shapesChecked = 0;
for (const label of Shapes.saved) { checkShape(label); shapesChecked++; }
for (const note of [...NOTES, 'Db', 'Eb', 'Gb', 'Ab', 'Bb', 'Cb']) {
  for (const type of Shapes.types.filter(t => t !== '69')) { checkShape(note + type); shapesChecked++; }
  for (const [type, step] of [['', 4], ['', 7], ['m', 7]]) { checkShape(`${note}${type}/${NOTES[(noteOf(note) + step) % 12]}`); shapesChecked++; }
}
const fretsOf = label => { const s = Shapes.find(label); return s && s.frets.map(f => f === null ? 'x' : f).join(' '); };
same(['G', 'F', 'Bm', 'F#m', 'C#m7', 'Bb', 'Ab'].map(fretsOf), ['3 2 0 0 0 3', '1 3 3 2 1 1', 'x 2 4 4 3 2', '2 4 4 2 2 2', 'x 4 6 4 5 4', 'x 1 3 3 3 1', '4 6 6 5 4 4'], 'familiar shapes');
same([['GM7', 'Gmaj7'], ['Amin', 'Am'], ['Dsus', 'Dsus4'], ['B♭', 'Bb'], ['Am(maj7)', 'Ammaj7'], ['C°', 'Cdim'], ['C6/9', 'C69'], ['D/D', 'D']].filter(([a, b]) => !fretsOf(a) || fretsOf(a) !== fretsOf(b)), [], 'other spellings');
same([Shapes.find('G7#5b9'), Shapes.find('C7/F#').note], [null, 'Shows C7, without the F# bass'], 'chords without a shape');
log(`${shapesChecked} chord shapes checked`);

// Sing along: the notes behind each chord
const pitches = notes => [...new Set(notes.map(n => n % 12))].sort((a, b) => a - b);
for (const note of NOTES) {
  for (const type of Object.keys(TONES)) {
    const wanted = pitches(TONES[type].map(t => t + noteOf(note)));
    for (const instrument of ['piano', 'guitar']) {
      const notes = Voicing.notes(note + type, instrument), found = pitches(notes);
      const fifth = (noteOf(note) + 7) % 12;
      same(found.filter(n => !wanted.includes(n)), [], `${note}${type} ${instrument} wrong notes`);
      same(wanted.filter(n => !found.includes(n) && !(instrument === 'guitar' && n === fifth)), [], `${note}${type} ${instrument} missing notes`);
      same(notes[0] % 12, noteOf(note), `${note}${type} ${instrument} bass`);
    }
  }
}
same(Voicing.notes('G', 'guitar'), [43, 47, 50, 55, 59, 67], 'open G on guitar');
same(Voicing.notes('C7/F#', 'guitar')[0] % 12, 6, 'unusual bass is played');
same(pitches(Voicing.notes('C11', 'piano')), [0, 4, 5, 7, 10], '11 chord');
same(['(G)', 'G-D-Em', 'N.C.', 'x2', 'C6/9', 'D/F#'].map(Music.chordsIn), [['G'], ['G', 'D', 'Em'], [], [], ['C6/9'], ['D/F#']], 'chords in a label');
// The longer notes must stay in tune and still be heard after three seconds
for (const instrument of ['piano', 'guitar', 'strings']) {
  for (const midi of [40, 52, 64, 72]) {
    const rate = 44100, once = Synth[instrument](midi, rate, 6, true), f = Synth.frequency(midi);
    const strength = (hz, from) => {
      let x = 0, y = 0;
      for (let i = 0; i < rate; i++) {
        const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / rate), s = w * once[(from + i) % once.length];
        x += s * Math.cos(2 * Math.PI * hz * i / rate); y += s * Math.sin(2 * Math.PI * hz * i / rate);
      }
      return Math.hypot(x, y);
    };
    let best = 0, top = 0;
    for (let cents = -40; cents <= 40; cents += 2) {
      const now = strength(f * Math.pow(2, cents / 1200), 4410);
      if (now > top) { top = now; best = cents; }
    }
    // Strings are detuned on purpose for warmth, so allow them a little more.
    same(Math.abs(best) <= (instrument === 'strings' ? 10 : 6), true, `${instrument} ${midi} is out of tune by ${best} cents`);
    let late = 0;
    for (let i = 0; i < rate / 2; i++) late += once[(3 * rate + i) % once.length] ** 2;
    // High notes die away sooner, as on a real guitar. Whole chords are checked below.
    if (midi <= 64) same(Math.sqrt(late / (rate / 2)) > 0.004, true, `${instrument} ${midi} fades too soon`);
  }
}
// Every chord must still be heard after three seconds
for (const instrument of ['piano', 'guitar']) {
  for (const label of ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Dm', 'F#m', 'C#m7', 'Bb', 'Ebmaj7']) {
    const rate = 44100, notes = Voicing.notes(label, instrument), sounds = notes.map(n => Synth[instrument](n, rate, 4, true));
    let late = 0;
    for (let i = 3 * rate; i < 3.5 * rate; i++) late += sounds.reduce((sum, wave) => sum + wave[i], 0) ** 2 / notes.length;
    same(Math.sqrt(late / (rate / 2)) > 0.004, true, `${label} on ${instrument} fades too soon`);
  }
}
for (const rate of [44100, 48000]) {
  for (const midi of [40, 55, 66]) {
    const wave = Synth.strings(midi, rate), end = wave.length - 1;
    let step = 0, peak = 0;
    for (let i = 1; i <= end; i++) { step = Math.max(step, Math.abs(wave[i] - wave[i - 1])); peak = Math.max(peak, Math.abs(wave[i])); }
    same(Math.abs(wave[0] - wave[end]) <= step, true, 'strings repeat without a click');
    same(peak < 0.6 && peak > 0.1, true, `strings loudness ${peak}`);
  }
}

// Capo helper
same(['Capo 3\nG', '{capo: 2}', '[Capo on 4th fret]', 'Capo: fret 5', 'G D\nno capo here', 'Capo 12'].map(Music.capo), [3, 2, 4, 5, 0, 0], 'capo note');
const open = Capo.best('G C D Em', 0);
same([open.capo, open.transpose, open.hard], [0, 0, []], 'easy song needs no capo');
const flat = Capo.best('Bb Eb F Gm', 0);
same([flat.capo, flat.chords, flat.hard], [3, ['G', 'C', 'D', 'Em'], []], 'capo removes barre chords');
same(Capo.best('G C D Em', 2).chords, ['G', 'C', 'D', 'Em'], 'higher key, same shapes');
same(Capo.best('G C D Em', 2).capo, 2, 'capo for higher key');
same(Capo.best('La la', 0), null, 'no chords');
same(Capo.ease('G C D', 0) <= Capo.best('G C D', 3).ease, true, 'an easy song is not told to move');
for (let sound = -11; sound <= 11; sound++) {
  const found = Capo.best('Bb Eb F Gm', sound);
  same((found.capo + found.transpose - sound) % 12 === 0, true, `capo ${sound} keeps the key`);
}

// Library and backup
if (localStorage !== testStorage) throw new Error('Stopped, to protect your real songs');
const s = Library.save({ title: 'One', text: 'G\nLa' });
Library.save({ id: s.id, transpose: 2 });
Library.save({ id: s.id, singTranspose: -3 });
same([Library.get(s.id).transpose, Library.get(s.id).singTranspose], [2, -3], 'separate keys');
same([Library.all().length, Library.get(s.id).title, Library.get(s.id).transpose], [1, 'One', 2], 'save keeps other details');
const file = Library.backup();
same(Library.restore(file), { added: 0, updated: 0, unchanged: 1 }, 'restore twice');
Library.remove(s.id);
same(Library.restore(file), { added: 1, updated: 0, unchanged: 0 }, 'restore after delete');
same(Library.get(s.id).text, 'G\nLa', 'text survives');
for (const bad of ['nope', '{}', '[]', 'null']) {
  let message = '';
  try { Library.restore(bad); } catch (e) { message = e.message; }
  same(message, 'That file is not a Song Player backup.', 'bad file');
}
same(Library.all().length, 1, 'bad file changes nothing');
// Awkward input must not freeze the page
const t = performance.now();
Music.parse('C' + '1'.repeat(5000) + 'z\n' + 'C' + 'm'.repeat(5000) + 'z');
same(performance.now() - t < 500, true, 'stays fast');
log('All tests passed');
