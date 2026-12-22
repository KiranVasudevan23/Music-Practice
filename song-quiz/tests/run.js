function assert(ok, message) { if (!ok) throw new Error(message || 'check failed'); }
assert.strictEqual = (a, b, m) => assert(a === b, `${m || ''} expected ${b}, got ${a}`);
assert.notStrictEqual = (a, b) => assert(a !== b, `did not expect ${a}`);
assert.deepStrictEqual = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));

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
log('All tests passed');
