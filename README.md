# Music Practice

One app with two parts: ear training, and a song player with scrolling lyrics and chords.

Double-click `index.html` to start. Nothing to install, no ads or trackers.

**Your songs are never part of this folder.** They are saved only in the browser where you add them.
Do not upload a `song-player-backup` file to GitHub. That would make your songs public.

## Put it on your phone with GitHub Pages

1. On github.com, create a new **public** repository, for example `Music-Practice`.
2. Choose **uploading an existing file**, drag in everything inside this folder, and commit.
3. Go to **Settings > Pages**. Under **Branch**, pick `main` and `/ (root)`, then save.
4. After a minute or two, open the link it shows on your phone.
5. iPhone (Safari): **Share > Add to Home Screen**. Android (Chrome): **menu > Add to Home screen**.
6. Open it once from the new icon while online. After that it works offline.
7. To bring in songs: **Back up songs** on your Mac, then **Restore from a file** on the phone.

## Song progressions quiz

In ear training, **Song progressions** uses the songs saved in the song player on the same device.
It has four quiz types: pick the right sound, find the wrong chord, pick the right names, and from memory.
Label parts of your songs, like `[Verse]` and `[Chorus]`, so it can tell you which part it is asking about.

## What each part does

| File or folder | Job |
|---|---|
| `index.html`, `style.css` | The start screen |
| `ear-trainer/` | The ear training app |
| `song-player/` | The song player app |
| `manifest.webmanifest`, `icons/` | App name and icon for your phone |
| `sw.js` | Keeps a copy so the app works offline |

Open `ear-trainer/tests/index.html` or `song-player/tests/index.html` to check the inner workings.
