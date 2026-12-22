// Reads pasted songs and moves chords up or down. No screen code in here,
// so it can be tested on its own (see tests/run.js).
(function (root) {
  // A chord: a letter A-G, maybe sharp or flat, then things like m, 7, sus4, /G.
  const CHORD = /^[A-G][#b♯♭]?(?:maj|min|dim|aug|sus|add|omit|no|alt|m|M|°|ø|Δ|\+|-|[#b♯♭]?\d|\/\d|\([#b♯♭\da-z,+ ]*\))*(?:\/[A-G][#b♯♭]?)?$/;
  // Things allowed on a chord line that are not chords: x2, N.C., %, dashes.
  const FILLER = /^(?:\(?x\d+\)?|\(?\d+x\)?|N\.?C\.?|[-–—/%.:~*]+)$/i;
  const SECTION = /^(?:(?:pre-?|post-?)?chorus|verse|bridge|intro|outro|solo|interlude|instrumental|refrain|hook|ending|tag|coda)\b[\s\d:x().-]*$/i;

  function isChord(token) {
    if (CHORD.test(token)) return true;
    const bare = token.replace(/^[(*]+|[)*,]+$/g, '');
    if (CHORD.test(bare)) return true;
    const parts = bare.split('-');
    return parts.length > 1 && parts.every(part => CHORD.test(part));
  }

  // Every word on a line with its position. Bar lines (|) count as gaps.
  const tokens = line => [...line.matchAll(/[^\s|]+/g)].map(m => ({ label: m[0], col: m.index }));

  function isChordLine(line) {
    const all = tokens(line);
    return all.some(t => isChord(t.label)) && all.every(t => isChord(t.label) || FILLER.test(t.label));
  }

  const isTab = line => /^\s*[A-Ga-g]?[#b]?\s*[|:].*--/.test(line) || /^\s*-{2}[-\d|hpbsx/\\~ ]{6,}$/.test(line);

  // Splits lyrics into words, each carrying its chords, so lines can wrap on a
  // small screen without a chord drifting away from its word.
  function buildWords(text, marks) {
    if (marks.length) text = text.padEnd(marks[marks.length - 1].col + 1);
    // A chord on the space just before a word belongs to that word.
    marks = marks.map((mark, i) => {
      const { col } = mark, next = marks[i + 1];
      const beforeWord = text[col] === ' ' && /\S/.test(text[col + 1] || ' ');
      return beforeWord && !(next && next.col <= col + 1) ? { ...mark, col: col + 1 } : mark;
    });
    const words = [];
    for (const match of text.matchAll(/\S+ ?|\s+/g)) {
      const start = match.index, end = start + match[0].length;
      const here = marks.filter(m => m.col >= start && m.col < end);
      const isGap = !match[0].trim();
      if (isGap && !here.length) continue;
      const pieces = [];
      if (!here.length || here[0].col > start) {
        pieces.push({ chord: '', text: text.slice(start, here.length ? here[0].col : end) });
      }
      here.forEach((mark, i) => pieces.push({
        chord: mark.label, text: text.slice(mark.col, here[i + 1] ? here[i + 1].col : end),
      }));
      if (isGap) for (const p of pieces) { if (p.chord) words.push([{ chord: p.chord, text: ' ' }]); }
      else words.push(pieces);
    }
    return words;
  }

  // Turns the pasted text into a list of lines the screen can draw.
  function parse(source) {
    const lines = source.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ')
      .replace(/\[\/?(?:ch|tab)\]/g, '').replace(/\t/g, '        ').split('\n').map(l => l.trimEnd());
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i], trimmed = line.trim();
      if (!trimmed) {
        if (out.length && out[out.length - 1].kind !== 'blank') out.push({ kind: 'blank' });
        continue;
      }

      // ChordPro instructions, for example {comment: Softly} or {soc}
      const directive = trimmed.match(/^\{\s*([\w-]+)\s*(?::\s*(.*?))?\s*\}$/);
      if (directive) {
        const [, name, value] = directive;
        const part = { soc: 'Chorus', start_of_chorus: 'Chorus', sov: 'Verse', start_of_verse: 'Verse', sob: 'Bridge', start_of_bridge: 'Bridge' }[name];
        if (/^(c|comment|ci|comment_italic)$/.test(name) && value) out.push({ kind: 'section', text: value });
        else if (part) out.push({ kind: 'section', text: value || part });
        continue;
      }

      const bracket = trimmed.match(/^\[([^\]]+)\]:?$/);
      if (bracket && !isChord(bracket[1])) { out.push({ kind: 'section', text: bracket[1] }); continue; }
      if (SECTION.test(trimmed)) { out.push({ kind: 'section', text: trimmed.replace(/:$/, '') }); continue; }
      if (isTab(line)) { out.push({ kind: 'tab', text: line }); continue; }

      // Chords inside the lyrics: [Am]Like [G]this
      const inline = [...line.matchAll(/\[([^\]]+)\]/g)].filter(m => isChord(m[1]));
      if (inline.length) {
        let lyric = '', from = 0;
        const marks = inline.map(m => {
          lyric += line.slice(from, m.index);
          from = m.index + m[0].length;
          return { label: m[1], col: lyric.length };
        });
        lyric += line.slice(from);
        if (lyric.trim()) out.push({ kind: 'lyric', words: buildWords(lyric, marks) });
        else out.push({ kind: 'chords', text: marks.map(m => m.label).join('   ') });
        continue;
      }

      // Chords on their own line, which belong to the lyric line below
      if (isChordLine(line)) {
        const next = lines[i + 1] || '';
        const isLyric = next.trim() && !isChordLine(next) && !isTab(next) && !SECTION.test(next.trim()) && !/^\s*[[{]/.test(next);
        if (isLyric) { out.push({ kind: 'lyric', words: buildWords(next, tokens(line)) }); i++; }
        else out.push({ kind: 'chords', text: trimmed });
        continue;
      }
      out.push({ kind: 'lyric', words: buildWords(line, []) });
    }
    while (out.length && out[out.length - 1].kind === 'blank') out.pop();
    return out;
  }

  // Title, artist and writers, if the pasted text includes them as {title: ...}
  function details(source) {
    const find = names => (source.match(new RegExp(`^\\s*\\{\\s*(?:${names})\\s*:\\s*(.+?)\\s*\\}`, 'mi')) || [])[1] || '';
    return { title: find('title|t'), artist: find('artist|subtitle|st'), writers: find('composer|lyricist') };
  }

  // The capo fret a pasted song asks for, from a line such as "Capo 3" or {capo: 3}. Otherwise 0.
  function capo(source) {
    const found = source.match(/^\s*[[{(*]?\s*capo\b\s*:?\s*(?:on\s+)?(?:the\s+)?(?:fret\s+)?(\d)(?!\d)/mi);
    return found && Number(found[1]) <= 7 ? Number(found[1]) : 0;
  }

  // ---- Transposing ----
  const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLATS  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pitchOf = (letter, sign) => (PITCH[letter] + (/[#♯]/.test(sign) ? 1 : /[b♭]/.test(sign) ? -1 : 0) + 12) % 12;

  // Should the new key use flats? Guessed from the first chord of the song.
  function usesFlats(lines, steps) {
    for (const line of lines) {
      const labels = line.kind === 'chords' ? tokens(line.text).map(t => t.label)
        : line.kind === 'lyric' ? line.words.flat().map(p => p.chord) : [];
      const first = labels.find(isChord);
      if (!first) continue;
      const [, letter, sign, minor] = first.match(/([A-G])([#b♯♭]?)(m(?!aj))?/);
      const pitch = (pitchOf(letter, sign) + steps + 120) % 12;
      return (minor ? [0, 2, 3, 5, 7, 10] : [1, 3, 5, 8, 10]).includes(pitch);
    }
    return false;
  }

  function transposeChord(label, steps, flats) {
    if (!steps || !isChord(label)) return label;
    return label.replace(/(^|[/(*-])([A-G])([#b♯♭]?)/g, (_, before, letter, sign) =>
      before + (flats ? FLATS : SHARPS)[(pitchOf(letter, sign) + steps + 120) % 12]);
  }

  function transpose(lines, steps) {
    if (!steps) return lines;
    const flats = usesFlats(lines, steps);
    const move = label => transposeChord(label, steps, flats);
    return lines.map(line =>
      line.kind === 'chords' ? { ...line, text: line.text.replace(/[^\s|]+/g, move) }
      : line.kind === 'lyric' ? { ...line, words: line.words.map(w => w.map(p => ({ ...p, chord: move(p.chord) }))) }
      : line);
  }

  // The plain chords in one piece of text: '(G)' -> ['G'], 'G-D-Em' -> ['G', 'D', 'Em']
  function chordsIn(label) {
    if (!isChord(label)) return [];
    const bare = CHORD.test(label) ? label : label.replace(/^[(*]+|[)*,]+$/g, '');
    return CHORD.test(bare) ? [bare] : bare.split('-');
  }

  // The chords and plain lyrics in each part of a song, in order:
  // [{ name: 'Verse 1', chords: ['G', 'D'], lyrics: ['First line', 'Second line'] }]
  function sections(source, steps = 0) {
    const out = [{ name: '', chords: [], lyrics: [] }];
    for (const line of transpose(parse(source), steps)) {
      if (line.kind === 'section') { out.push({ name: line.text, chords: [], lyrics: [] }); continue; }
      if (line.kind === 'lyric') {
        const words = line.words.flat().map(p => p.text).join('').replace(/\s+/g, ' ').trim();
        if (/\p{L}{2}/u.test(words)) out[out.length - 1].lyrics.push(words); // skips things like "x4"
      }
      const labels = line.kind === 'chords' ? tokens(line.text).map(t => t.label)
        : line.kind === 'lyric' ? line.words.flat().map(p => p.chord).filter(Boolean) : [];
      out[out.length - 1].chords.push(...labels.flatMap(chordsIn));
    }
    return out.filter(part => part.chords.length);
  }

  root.Music = { isChord, isChordLine, parse, details, transpose, sections, chordsIn, capo };
})(this);
