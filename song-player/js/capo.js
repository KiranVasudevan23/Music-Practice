// Works out where to put a capo so the chord shapes are as easy as possible.
(function (root) {
  const MAX = 7; // highest fret worth suggesting

  // How awkward a chord is: 0 for easy open chords, 3 or more for barre chords.
  function cost(label) {
    const shape = Shapes.find(label);
    if (!shape) return 5;
    let score = 0;
    for (const finger of new Set(shape.fingers.filter(Boolean))) {
      const span = shape.fingers.lastIndexOf(finger) - shape.fingers.indexOf(finger);
      if (span) score = Math.max(score, span > 1 ? 3 : 1); // one finger holding several strings
    }
    if (Math.max(0, ...shape.frets.filter(f => f !== null)) > 4) score += 2;
    return shape.note ? score + 1 : score;
  }

  // The average awkwardness of a song's chords. Chords played often count for more.
  const average = chords => chords.reduce((sum, chord) => sum + cost(chord), 0) / chords.length;
  const chordsAt = (text, transpose) => Music.sections(text, transpose).flatMap(part => part.chords);
  const ease = (text, transpose) => average(chordsAt(text, transpose));

  // sound: how many half steps the music should be from the chords as written.
  // Returns the best { capo, transpose, chords, hard }, or null for a song with no chords.
  function best(text, sound) {
    let found = null;
    for (let capo = 0; capo <= MAX; capo++) {
      const transpose = (sound - capo) % 12;
      const all = chordsAt(text, transpose);
      if (!all.length) return null;
      // A lower capo wins a near tie.
      const score = average(all) + capo * 0.05;
      if (!found || score < found.score) {
        const chords = [...new Set(all)];
        found = { score, ease: average(all), capo, transpose, chords, hard: chords.filter(chord => cost(chord) >= 3) };
      }
    }
    return found;
  }

  root.Capo = { best, ease, cost, MAX };
})(this);
