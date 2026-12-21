# Caspian Circuit

A car racing game that runs in the browser. Seven rivals, three laps: the race starts at sunset and ends at night, on a road through a boulevard, a city, an oil field and hills. Available in English and Azerbaijani.

## Run

Open `index.html` in a browser. There is nothing to install and no libraries are used.

To try it on a phone, start a local server and open `http://YOUR-COMPUTER-IP:8080` from the same network:

```sh
npm start   # requires python3
```

## Controls

| Key | Action |
|---|---|
| ↑ / W | throttle |
| ↓ / S | brake |
| ← → / A D | steer |
| Space / Shift | nitro |
| P / Esc | pause |
| M | sound |

On a phone the throttle is automatic and the rest is on-screen buttons.

Nitro refills over time, and faster when you drive right behind another car (slipstream).

## Languages

The game starts in the browser's language if it is available, otherwise in English. The choice made in the menu is remembered.

All text lives in `locales/`, one file per language. To add a language:

1. Copy `locales/en.js` to a new file, for example `locales/de.js`.
2. Change the `en:` key to the language code and translate the values.
3. Add a `<script>` tag for the file next to the others in `index.html`.

The menu picks it up automatically, and `npm test` checks that no key is missing. The locale files are plain scripts rather than JSON so that the game also works when `index.html` is opened directly from disk.

## Code

| File | Contents |
|---|---|
| `js/race.js` | track, physics, rival behaviour, results (no DOM) |
| `js/render.js` | pseudo-3D road, sky, city skyline |
| `js/sprites.js` | cars and roadside objects drawn in code |
| `js/audio.js` | engine and effects made with WebAudio |
| `js/i18n.js` | language detection and text lookup |
| `js/main.js` | screens, input, HUD, records |

To change the track, see `buildTrack()` in `js/race.js`; for difficulty, see `DIFFICULTY` in the same file.

## Tests

```sh
npm test
```

A simple bot drives a full race at every difficulty level, and the locale files are checked against each other.

Font: Barlow Condensed (SIL Open Font License, `fonts/OFL.txt`).
