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

// Library and backup
if (localStorage !== testStorage) throw new Error('Stopped, to protect your real songs');
const s = Library.save({ title: 'One', text: 'G\nLa' });
Library.save({ id: s.id, transpose: 2 });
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
