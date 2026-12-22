// Makes quiz questions from the chord progressions in your saved songs.
(function (root) {
  const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pitchOf = name => (PITCH[name[0]] + (/[#♯]/.test(name) ? 1 : /[b♭]/.test(name) ? -1 : 0) + 12) % 12;

  // Splits "F#m7/C#" into its root (F#), type (m7) and bass note (C#).
  function split(chord) {
    const [, rootName, type, bass] = chord.match(/^([A-G][#b♯♭]?)(.*?)(?:\/([A-G][#b♯♭]?))?$/);
    return { rootName, type, bass };
  }
  const isMinor = type => /^(m(?!aj)|-|dim|°|ø)/.test(type);

  // Which notes to play for a chord name, as piano key numbers (60 = middle C).
  function sound(chord) {
    const { rootName, type, bass } = split(chord);
    let third = isMinor(type) ? 3 : 4, fifth = 7;
    if (/dim|°|ø|[b♭]5/.test(type)) fifth = 6;
    if (/aug|\+|[#♯]5/.test(type)) fifth = 8;
    if (/sus/.test(type)) third = /sus2/.test(type) ? 2 : 5;
    const steps = type === '5' ? [0, 7, 12] : [0, third, fifth];
    const plain = type.replace(/add\d+|[#b♯♭]\d+|sus\d?|6\/9/g, '');
    if (/6/.test(type.replace(/[#b♯♭]6/g, ''))) steps.push(9);
    if (/ø/.test(type)) steps.push(10);
    else if (/7|9|11|13/.test(plain)) steps.push(/dim|°/.test(type) ? 9 : /maj|M|Δ/.test(type) ? 11 : 10);
    if (/9/.test(type)) steps.push(/[b♭]9/.test(type) ? 13 : /[#♯]9/.test(type) ? 15 : 14);
    const low = 48 + pitchOf(rootName);
    const notes = steps.map(step => low + step);
    if (bass) {
      const under = 48 + pitchOf(bass);
      notes.unshift(under < low ? under : under - 12);
    }
    return notes;
  }
  const soundsLike = chord => {
    const notes = sound(chord);
    return notes[0] % 12 + ':' + [...new Set(notes.map(n => n % 12))].sort().join();
  };

  // Major becomes minor and the other way round: G7 -> Gm7, Em -> E.
  function flip(chord) {
    const { rootName, type, bass } = split(chord);
    const seventh = /7|9|11|13/.test(type.replace(/add\d+|[#b♯♭]\d+/g, '')) ? '7' : '';
    return rootName + (isMinor(type) ? '' : 'm') + seventh + (bass ? '/' + bass : '');
  }

  // Keeps a progression short enough to remember.
  function shorten(all) {
    const chords = all.filter((chord, i) => chord !== all[i - 1]);
    for (let size = 2; size <= 6 && size * 2 <= chords.length; size++) {
      if (chords.every((chord, i) => chord === chords[i % size])) return { chords: chords.slice(0, size), partial: false };
    }
    return chords.length <= 6 ? { chords, partial: false } : { chords: chords.slice(0, 4), partial: true };
  }

  // Every progression worth asking about, across all songs.
  function fromSongs(songs) {
    return songs.flatMap(song => {
      const seen = new Map();
      for (const section of Music.sections(song.text, song.transpose)) {
        const { chords, partial } = shorten(section.chords);
        const text = chords.join(' ');
        // If two parts share the same chords, keep the one with lyrics.
        const twin = seen.get(text);
        if (chords.length >= 2 && (!twin || (!twin.lyrics.length && section.lyrics.length))) {
          seen.set(text, { key: `${song.id} ${text}`, songId: song.id, title: song.title, section: section.name, chords, partial, lyrics: section.lyrics });
        }
      }
      const list = [...seen.values()];
      const pool = [...new Set(list.flatMap(p => p.chords))];
      return list.map(p => ({ ...p, pool, siblings: list.map(other => other.chords.join(' ')) }));
    });
  }

  // Changes one chord: either major/minor, or swapped for another chord from the song.
  function alter({ chords, pool, siblings }, rng) {
    const choices = { flipped: [], swapped: [] };
    chords.forEach((chord, index) => {
      const consider = (replacement, list) => {
        const changed = chords.map((c, i) => i === index ? replacement : c);
        const different = soundsLike(replacement) !== soundsLike(chord);
        const repeats = replacement === chords[index - 1] || replacement === chords[index + 1];
        if (different && !repeats && !siblings.includes(changed.join(' '))) list.push({ chords: changed, index });
      };
      consider(flip(chord), choices.flipped);
      pool.forEach(other => consider(other, choices.swapped));
    });
    const [a, b] = rng() < 0.5 ? [choices.flipped, choices.swapped] : [choices.swapped, choices.flipped];
    const list = a.length ? a : b;
    return list.length ? list[Math.floor(rng() * list.length)] : null;
  }

  const write = chords => chords.join(' – ');

  // Picks one item at random. A bigger weight means a better chance.
  function pick(items, weightOf, rng) {
    const weights = items.map(weightOf);
    let r = rng() * weights.reduce((a, b) => a + b, 0);
    return items[Math.max(0, weights.findIndex(w => (r -= w) < 0))];
  }

  // Picks a song first, then a part of it, so long songs do not take over the quiz.
  function makeQuestion(progressions, history, previous, rng = Math.random) {
    const { truth, songId } = previous || {};
    const unless = (list, test) => { const rest = list.filter(p => !test(p)); return rest.length ? rest : list; };
    // Avoid the same song twice in a row, or at least the same part.
    const usable = unless(unless(progressions, p => p.songId === songId), p => p.key === truth);
    // Ones you missed recently come up more often.
    const missed = p => Theory.weight(history, 'song', p.key);
    const partsOf = id => usable.filter(p => p.songId === id);
    const average = list => list.reduce((sum, p) => sum + missed(p), 0) / list.length;
    const song = pick([...new Set(usable.map(p => p.songId))], id => average(partsOf(id)), rng);
    const picked = pick(partsOf(song), missed, rng);
    const other = alter(picked, rng);
    const options = [{ id: picked.key, label: write(picked.chords) }, { id: 'changed', label: write(other.chords) }];
    if (rng() < 0.5) options.reverse();
    const where = [picked.section, picked.partial && `first ${picked.chords.length} chords`].filter(Boolean).join(', ');
    return {
      ex: 'song', truth: picked.key, options, chords: picked.chords, changed: other.chords, index: other.index,
      name: picked.title + (picked.section ? `, ${picked.section}` : ''), title: picked.title, songId: picked.songId, where, lyrics: picked.lyrics,
    };
  }

  // What to offer when you ask for a different part: the same song if possible,
  // and a verse or chorus if there is one. `left` is everything not skipped yet.
  function otherParts(left, songId) {
    const sameSong = left.filter(p => p.songId === songId);
    const pool = sameSong.length ? sameSong : left;
    const main = pool.filter(p => /verse|chorus/i.test(p.section));
    return main.length ? main : pool;
  }

  const usable = songs => fromSongs(songs).filter(p => alter(p, () => 0));
  root.Progression = { sound, flip, shorten, fromSongs: usable, alter, makeQuestion, otherParts, write };
})(this);
