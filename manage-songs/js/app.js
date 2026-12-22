// Manage songs: bring a song library in, or save a copy of it.
(function () {
  const $ = id => document.getElementById(id);
  const say = text => { $('message').textContent = text; };
  const songs = count => `${count} song${count === 1 ? '' : 's'}`;

  function showCount() {
    const count = Library.all().length;
    $('count').textContent = count ? `${songs(count)} saved on this device.` : 'No songs saved on this device yet.';
    $('backup').disabled = !count;
  }

  $('backup').addEventListener('click', async () => {
    const count = Library.all().length;
    const name = `song-player-backup-${new Date().toLocaleDateString('en-CA')}.json`;
    const file = new File([Library.backup()], name, { type: 'application/json' });
    // Phones get the share sheet (Save to Files, AirDrop). Computers get a download.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (error) { if (error.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(file);
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    say(`Backup file created with ${songs(count)}.`);
  });

  $('restore').addEventListener('click', () => $('restore-file').click());
  $('restore-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const { added, updated, unchanged } = Library.restore(await file.text());
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      say(`${added} added, ${updated} updated, ${unchanged} already up to date.`);
    } catch (error) {
      say(error.name === 'QuotaExceededError' ? 'This browser is out of storage space, so nothing was saved.' : error.message);
    }
    showCount();
  });

  showCount();
  // Coming back with the Back button shows the latest count.
  addEventListener('pageshow', showCount);

  // Keep a copy of the app for offline use. Needs a web address, not a double-clicked file.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('../sw.js').catch(() => { /* still works online */ });
  }
})();
