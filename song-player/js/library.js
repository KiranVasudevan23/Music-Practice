// Saves songs in this browser, on this device. Nothing is sent anywhere.
(function (root) {
  const KEY = 'song-player-songs';
  const clamp = (value, lo, hi, fallback) => Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : fallback;
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // Fills in anything missing and ignores anything unexpected.
  function tidy(song) {
    const text = key => typeof song[key] === 'string' ? song[key] : '';
    return {
      id: text('id') || newId(), title: text('title') || 'Untitled', artist: text('artist'),
      writers: text('writers'), text: text('text'),
      transpose: Math.round(clamp(song.transpose, -11, 11, 0)),
      singTranspose: Math.round(clamp(song.singTranspose, -11, 11, 0)), // key for Sing along
      capo: Number.isInteger(song.capo) ? clamp(song.capo, 0, 7, 0) : null, // null: whatever the song text says
      speed: Math.round(clamp(song.speed, 1, 40, 12)),
      updated: clamp(song.updated, 0, Infinity, 0),
    };
  }

  function all() {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    try { return JSON.parse(raw).map(tidy); }
    catch {
      localStorage.setItem(KEY + '-damaged', raw); // keep a copy rather than lose it
      return [];
    }
  }
  // Throws if the browser is out of space, so the screen can say so.
  const write = songs => localStorage.setItem(KEY, JSON.stringify(songs));

  const get = id => all().find(song => song.id === id);

  function save(changes) {
    const songs = all();
    const at = songs.findIndex(song => song.id === changes.id);
    const song = tidy({ ...(at >= 0 ? songs[at] : {}), ...changes, updated: Date.now() });
    if (at >= 0) songs[at] = song; else songs.push(song);
    write(songs);
    return song;
  }

  const remove = id => write(all().filter(song => song.id !== id));

  const backup = () => JSON.stringify({ app: 'song-player', version: 1, songs: all() }, null, 2);

  // Adds songs from a backup. If a song is in both places, the newer one wins.
  function restore(json) {
    let data;
    try { data = JSON.parse(json); } catch { /* handled below */ }
    if (!data || data.app !== 'song-player' || !Array.isArray(data.songs)) {
      throw new Error('That file is not a Song Player backup.');
    }
    const songs = new Map(all().map(song => [song.id, song]));
    const result = { added: 0, updated: 0, unchanged: 0 };
    for (const item of data.songs.filter(s => s && typeof s === 'object').map(tidy)) {
      const mine = songs.get(item.id);
      if (mine && mine.updated >= item.updated) { result.unchanged++; continue; }
      result[mine ? 'updated' : 'added']++;
      songs.set(item.id, item);
    }
    write([...songs.values()]);
    return result;
  }

  root.Library = { all, get, save, remove, backup, restore };
})(this);
