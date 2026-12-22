# Caspian Circuit

A car racing game that runs in the browser: seven rivals, three laps, and a time of day that changes with every lap. Available in English and Azerbaijani.

- **Tracks:** the Caspian coast, the snowy Shahdag serpentine, and narrow Old City streets between stone walls.
- **Weather:** clear, rain (snow on Shahdag) with less grip, or fog. *Random* picks one per race.
- **Garage:** five cars with different speed, acceleration, handling and nitro. Coins from races buy cars and upgrades.
- **World records:** a shared table of the best race time per track.
- **Rooms:** race with friends online, as a single race or a cup of three or five, with a horn and emoji.

## Run

Play at https://caspian-circuit.pages.dev, or open `index.html` in a browser. There is nothing to install and no libraries are used. Online play needs an internet connection and works from the published page or a local server, not from the file directly.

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
| H | horn |
| 1–5 | emoji (in rooms) |
| P / Esc | pause |
| M | sound |

On a phone the throttle is automatic and the rest is on-screen buttons.

Nitro refills over time, and faster when you drive right behind another car (slipstream).

## Playing with friends

Choose **Play with friends**, create a room and send the invite link or the five-letter code. A race takes 2 to 8 people on different computers or phones; computer rivals fill the empty places. The host picks the track, weather, difficulty and number of races, and starts the race. In a cup the track changes after every race and points (10, 8, 6, 5, 4, 3, 2, 1) go by place among the people in the room. Your choice of car counts in rooms; upgrades do not.

How it works:

- `server/` is a Cloudflare Worker. Each room is one Durable Object that relays messages over WebSockets. Rooms are not stored: a room disappears when the last player leaves.
- World records are kept in one more Durable Object. A time is sent only when the player presses the button, and stores a name, a random player id, the car and the time. Send the same id again to improve or rename a row.
- Each browser simulates its own car and sends its position 10 times a second. Other cars are predicted between updates, so they can appear slightly off when the connection is slow.
- One player's browser also simulates the computer rivals. If that player leaves, another one takes over.
- Results and record times are reported by the players' browsers. The server refuses impossible times but cannot prove the rest, so treat the table as friendly.

To run the server locally:

```sh
cd server && npm install && npm run dev
```

A game opened from `http://localhost:8080` then uses it automatically. To host your own copy, deploy with `npm run deploy`, set your site in `ALLOWED_ORIGINS` (`server/wrangler.jsonc`) and the server address in `js/config.js`. An empty address hides online play.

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
| `js/race.js` | physics, weather effects, rival behaviour, results (no DOM) |
| `js/tracks.js` | track shapes and roadside objects (no DOM) |
| `js/cars.js` | cars, upgrades, prices and prizes (no DOM) |
| `js/garage.js` | coins, owned cars, garage screen |
| `js/records.js` | world records screen and sending a time |
| `js/ui.js` | shared option row |
| `js/render.js` | pseudo-3D road, sky, city skyline |
| `js/sprites.js` | cars and roadside objects drawn in code |
| `js/audio.js` | engine and effects made with WebAudio |
| `js/i18n.js` | language detection and text lookup |
| `js/online.js` | room screens, keeping a race in step between browsers |
| `js/net.js` | connection to a room and the shared clock |
| `js/config.js` | address of the room server |
| `js/main.js` | screens, input, HUD, records |
| `server/` | multiplayer room server |

To add a track, add an entry to `TRACKS` and `DECORATE` in `js/tracks.js`, its colours to `SKIES` and `KERBS` in `js/render.js`, and its name to the locale files. For difficulty, see `DIFFICULTY` in `js/race.js`.

## Tests

```sh
npm test
```

A simple bot drives a full race on every track, in every weather and at every difficulty level, an online race is simulated with network delay, and the locale files are checked against each other.

Font: Barlow Condensed (SIL Open Font License, `fonts/OFL.txt`).
