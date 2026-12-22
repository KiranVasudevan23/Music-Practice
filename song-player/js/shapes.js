// Guitar chord diagrams: which frets to press, and a drawing of them.
// Shapes read from the thickest string to the thinnest. First the frets
// (x = don't play, 0 = open), then the fingers (1 = index to 4 = little).
(function (root) {
  const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const STRINGS = [4, 9, 2, 7, 11, 4]; // E A D G B E

  // Saved shapes, for chords usually played with open strings.
  const OPEN = {
    'C': 'x32010 032010', 'D': 'xx0232 000132', 'E': '022100 023100', 'G': '320003 210003', 'A': 'x02220 001230',
    'Am': 'x02210 002310', 'Dm': 'xx0231 000231', 'Em': '022000 023000',
    'A7': 'x02020 002030', 'B7': 'x21202 021304', 'C7': 'x32310 032410', 'D7': 'xx0212 000213', 'E7': '020100 020100', 'G7': '320001 320001',
    'Amaj7': 'x02120 002130', 'Cmaj7': 'x32000 032000', 'Dmaj7': 'xx0222 000123', 'Emaj7': '021100 031200', 'Fmaj7': 'xx3210 003210', 'Gmaj7': '320002 320001',
    'Am7': 'x02010 002010', 'Dm7': 'xx0211 000211', 'Em7': '020000 020000',
    'Asus2': 'x02200 001200', 'Dsus2': 'xx0230 000130', 'Esus2': '024400 013400', 'Fsus2': 'xx3011 003011', 'Gsus2': '300233 200134',
    'Asus4': 'x02230 001230', 'Csus4': 'x33011 034011', 'Dsus4': 'xx0233 000134', 'Esus4': '022200 023400', 'Gsus4': '330013 230014',
    'A7sus4': 'x02030 002030', 'D7sus4': 'xx0213 000213', 'E7sus4': '020200 020300', 'G7sus4': '330011 340011',
    'Aadd9': 'x02420 001320', 'Cadd9': 'x32033 021034', 'Eadd9': '022102 023104', 'Gadd9': '3x0203 200103',
    'Amadd9': 'x02410 002410', 'Emadd9': '024000 013000',
    'A6': 'x02222 001111', 'C6': 'x32210 042310', 'D6': 'xx0202 000203', 'E6': '022120 023140', 'G6': '320000 210000',
    'Am6': 'x02212 002314', 'Dm6': 'xx0201 000201', 'Em6': '022020 012030',
    'A9': 'x02423 001423', 'E9': '020102 020103', 'G9': '300201 300201',
    'Amaj9': 'x02424 001314', 'Emaj9': '021102 031204', 'Gmaj9': '300202 300102',
    'Am9': 'x02413 002413', 'Em9': '020002 020003',
    'Adim': 'x0121x 001320', 'Ddim': 'xx0131 000131', 'Edim': '0120xx 012000',
    'Adim7': 'x01212 001324', 'Bbdim7': 'x1202x 012030', 'Ddim7': 'xx0101 000102', 'Edim7': '012020 012030',
    'Am7b5': 'x0101x 001020', 'Dm7b5': 'xx0111 000111', 'Em7b5': '010030 010040',
    'Aaug': 'x03221 004231', 'Daug': 'xx0332 000231', 'Eaug': '032110 032110', 'Gaug': '321003 321004',
    'A5': 'x022xx 001200', 'D5': 'xx023x 000130', 'E5': '022xxx 012000',
    'E7#9': '020133 020134', 'A7b9': 'x02323 001324', 'E7b9': '020101 030102', 'G7b9': '320101 430102',
    'A13': 'x02022 001023', 'E13': '020120 020130',
    'Ammaj7': 'x02110 003120', 'Dmmaj7': 'xx0221 000231', 'Emmaj7': '021000 021000',
    // A different note in the bass
    'A/C#': 'x42220 041230', 'A/E': '002220 001230', 'A/G': '3x2220 401230',
    'Am/C': 'x32210 042310', 'Am/E': '002210 002310', 'Am/F#': '2x2210 203410', 'Am/G': '3x2210 402310', 'Am7/G': '302010 302010',
    'Bb/D': 'xx0331 000341', 'Bm/A': 'x04432 003421',
    'C/B': 'x22010 023010', 'C/D': 'xx0010 000010', 'C/E': '032010 032010', 'C/G': '332010 342010',
    'D/A': 'x00232 000132', 'D/C': 'x30232 030142', 'D/E': '000232 000132', 'D/F#': '2x0232 100243', 'D7/F#': '2x0212 200314',
    'Dm/A': 'x00231 000231', 'Dm/C': 'x30231 030241', 'Dm/F': '1x0231 100342',
    'E/B': 'x22100 023100', 'E/G#': '422100 423100', 'Em/B': 'x22000 012000', 'Em/D': 'xx0000 000000', 'Em/G': '322000 312000',
    'F/A': 'x03211 003211', 'F/C': 'x33211 034211', 'F/E': '003211 003211', 'F/G': '3x3211 304211',
    'G/A': 'x00003 000003', 'G/B': 'x20033 010034', 'G/D': 'xx0003 000003', 'G/F#': '2x0003 200003',
  };

  // Shapes that slide up the neck to make the same kind of chord in any key.
  // The first number says which string holds the root note (0 = thickest).
  // Frets are measured from the lowest one, so 0 here is a pressed string.
  const MOVABLE = {
    '': ['0 022100 134211', '1 x02220 012341'],
    'm': ['0 022000 134111', '1 x02210 013421'],
    '7': ['0 020100 131211', '1 x02020 013141'],
    'maj7': ['0 0x110x 103420', '1 x02120 013241'],
    'm7': ['0 020000 131111', '1 x02010 013121'],
    'sus2': ['1 x02200 013411'],
    'sus4': ['0 022200 123411', '1 x02230 012341'],
    '7sus4': ['0 020200 131411', '1 x02030 013141'],
    'add9': ['2 xx2102 003214', '1 x3203x 032140'],
    '6': ['0 1x021x 201430', '1 x02222 013333'],
    'm6': ['0 1x011x 201340'],
    '69': ['1 x10011 021134', '0 100011 211134'],
    '9': ['1 x10111 021333', '0 020102 131214'],
    'maj9': ['1 x1021x 021430'],
    'm9': ['1 x2022x 021340', '0 020002 131114'],
    'dim': ['1 x0121x 012430'],
    'dim7': ['1 x1202x 023140', '2 xx0101 001324'],
    'm7b5': ['1 x0101x 013240', '0 1x110x 203410'],
    'aug': ['1 x2100x 032110', '2 xx2110 004231'],
    '5': ['0 022xxx 134000', '1 x022xx 013400'],
    '7#9': ['1 x1012x 021340'],
    '7b9': ['1 x1010x 021310'],
    '7#5': ['0 0x011x 102340'],
    '13': ['0 0x012x 102340', '1 x10133 021344'],
    'mmaj7': ['0 021000 132111', '1 x02110 014231'],
  };
  // Movable shapes with the third or fifth in the bass, by chord type and distance from the root.
  const MOVABLE_BASS = {
    '/4': ['1 x4222x 031110'], '/7': ['1 002220 112341'], 'm/7': ['1 002210 113421'],
  };

  // Different ways to write the same kind of chord.
  const ALIAS = {
    'maj': '', 'sus': 'sus4', '7sus': '7sus4', '9sus': '9sus4', '7M': 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7', 'add2': 'add9', '2': 'add9', 'madd2': 'madd9',
    '6/9': '69', '6add9': '69', '+': 'aug', '7+': '7#5', '+7': '7#5', 'aug7': '7#5', '°': 'dim', '°7': 'dim7',
    'ø': 'm7b5', 'ø7': 'm7b5', 'm7-5': 'm7b5', 'mM7': 'mmaj7', '7-9': '7b9', '7+9': '7#9',
  };

  const pitchOf = (letter, sign) => (PITCH[letter] + (sign === '#' ? 1 : sign === 'b' ? 11 : 0)) % 12;

  // 'F#m7/E' -> { pitch: 6, type: 'm7', bass: 4 }
  function read(label) {
    const plain = label.replace(/♯/g, '#').replace(/♭/g, 'b');
    const match = plain.match(/^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/);
    if (!match) return null;
    let type = match[3].replace(/[()\s,]/g, '').replace(/^M(?=$|\d)/, 'maj').replace(/^(?:min|-)/, 'm');
    if (type in ALIAS) type = ALIAS[type];
    const pitch = pitchOf(match[1], match[2]);
    const bass = match[4] ? pitchOf(match[4], match[5]) : pitch;
    return { pitch, type, bass, name: match[1] + match[2] + match[3], bassName: (match[4] || '') + (match[5] || '') };
  }
  const key = chord => `${chord.pitch}|${chord.type}|${chord.bass}`;

  const saved = new Map(Object.entries(OPEN).map(([label, shape]) => {
    const [frets, fingers] = shape.split(' ');
    return [key(read(label)), {
      frets: [...frets].map(f => f === 'x' ? null : Number(f)), fingers: [...fingers].map(Number),
    }];
  }));

  // Slides a movable shape to the right place on the neck.
  function slide(shape, pitch) {
    const [string, frets, fingers] = shape.split(' ');
    const base = [...frets].map(f => f === 'x' ? null : Number(f));
    // For chords with another bass note, the root is named by the open A string.
    const rootFret = frets === 'x4222x' ? 0 : base[string];
    let move = (pitch - STRINGS[string] - rootFret + 24) % 12;
    const lowest = Math.min(...base.filter(f => f !== null));
    if (lowest + move < 1) move += 12;
    return { frets: base.map(f => f === null ? null : f + move), fingers: [...fingers].map(Number), lowest: lowest + move };
  }

  function lookUp(chord) {
    const found = saved.get(key(chord));
    if (found) return found;
    const shapes = chord.bass === chord.pitch ? MOVABLE[chord.type]
      : MOVABLE_BASS[`${chord.type}/${(chord.bass - chord.pitch + 12) % 12}`];
    if (!shapes) return null;
    const { frets, fingers } = shapes.map(s => slide(s, chord.pitch)).sort((a, b) => a.lowest - b.lowest)[0];
    return { frets, fingers };
  }

  // Returns { frets, fingers, note }, or null if there is no shape for it.
  // note is set when the bass note is not part of the shape.
  function find(label) {
    const chord = read(label);
    if (!chord) return null;
    const exact = lookUp(chord);
    if (exact) return { ...exact, note: '' };
    if (chord.bass === chord.pitch) return null;
    const main = lookUp({ ...chord, bass: chord.pitch });
    return main && { ...main, note: `Shows ${chord.name}, without the ${chord.bassName} bass` };
  }

  // ---- Drawing ----
  function svg(tag, attributes, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const name in attributes) node.setAttribute(name, attributes[name]);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function draw(label, { frets, fingers }) {
    const pressed = frets.filter(f => f > 0);
    const highest = Math.max(0, ...pressed);
    const first = highest > 4 ? Math.min(...pressed) : 1; // fret at the top of the drawing
    const x = string => 22 + string * 14, y = fret => 22 + (fret - first) * 22;
    const picture = svg('svg', {
      viewBox: '0 0 106 114', role: 'img',
      'aria-label': `${label}, thickest string first: ${frets.map(f => f === null ? 'muted' : f || 'open').join(', ')}`,
    });
    for (let i = 0; i < 6; i++) picture.append(svg('line', { x1: x(i), x2: x(i), y1: 22, y2: 110 }));
    for (let i = 0; i < 5; i++) picture.append(svg('line', { x1: 22, x2: 92, y1: 22 + i * 22, y2: 22 + i * 22, class: i || first > 1 ? '' : 'nut' }));
    if (first > 1) picture.append(svg('text', { x: 9, y: 37 }, first));
    frets.forEach((fret, i) => { if (!fret) picture.append(svg('text', { x: x(i), y: 14 }, fret === null ? '×' : '○')); });
    for (const finger of new Set(fingers.filter(Boolean))) {
      const from = fingers.indexOf(finger), to = fingers.lastIndexOf(finger), top = y(frets[from]) + 11;
      picture.append(svg('rect', { x: x(from) - 7, y: top - 7, width: x(to) - x(from) + 14, height: 14, rx: 7 }));
      picture.append(svg('text', { x: x(from), y: top + 3.8, class: 'finger' }, finger));
    }
    return picture;
  }

  root.Shapes = { find, draw, saved: Object.keys(OPEN), types: Object.keys(MOVABLE) };
})(this);
