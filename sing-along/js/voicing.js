// Decides which notes to play when you tap a chord in Sing along.
(function (root) {
  const GUITAR = [40, 45, 50, 55, 59, 64]; // open strings, as piano key numbers

  // Moves a note up or down in octaves until it sits just above "low".
  const place = (note, low) => low + (((note - low) % 12) + 12) % 12;

  // Piano and strings: one low bass note, and the chord close together in the
  // middle, so chords change smoothly and leave room for a voice on top.
  function keys(label) {
    const plain = label.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[()\s,]/g, '')
      .replace(/-5/, 'b5').replace(/69/, '6/9');
    const [, name, type, bass] = plain.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
    const chord = Progression.sound(name + type);
    const low = chord[0];
    // Notes the quiz leaves out of bigger chords
    if (/13/.test(type)) chord.push(low + (/b13/.test(type) ? 8 : 9));
    if (/11|add4/.test(type)) chord.push(low + (/#11/.test(type) ? 6 : 5));
    if (/^m?(add)?2$/.test(type)) chord.push(low + 2);
    const middle = [...new Set(chord.map(note => place(note, 55)))].sort((a, b) => a - b);
    return [place(bass ? Progression.sound(bass)[0] : low, 40), ...middle];
  }

  // Guitar: the same strings and frets as the chord diagram, if there is one.
  function notes(label, instrument) {
    const shape = instrument === 'guitar' && Shapes.find(label);
    if (shape && !shape.note) return shape.frets.map((f, i) => f === null ? null : GUITAR[i] + f).filter(n => n !== null);
    return keys(label);
  }

  // Chords like G7alt or C(no3) are played as something plainer.
  const simplified = label => /alt|omit|no/.test(label);

  root.Voicing = { notes, simplified };
})(this);
