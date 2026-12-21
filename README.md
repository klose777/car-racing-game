# Xəzər Həlqəsi

Brauzerdə işləyən avtomobil yarışı oyunu. 7 rəqib, 3 dövrə: yarış günbatanda başlayır, gecə bitir. Yol bulvardan, şəhərdən, neft yatağından və təpələrdən keçir.

## İşə salmaq

`index.html` faylını brauzerdə açmaq kifayətdir. Quraşdırma və kitabxana lazım deyil.

Telefonda yoxlamaq üçün lokal server qaldırın və eyni şəbəkədən `http://KOMPUTERIN-IP-SI:8080` ünvanını açın:

```sh
npm start   # python3 tələb edir
```

## İdarə

| Düymə | Nə edir |
|---|---|
| ↑ / W | qaz |
| ↓ / S | əyləc |
| ← → / A D | döndərmək |
| Boşluq / Shift | nitro |
| P / Esc | fasilə |
| M | səs |

Telefonda qaz avtomatikdir, qalan idarə ekrandakı düymələrlədir.

Nitro zamanla dolur. Başqa maşının düz arxasında gedəndə (hava axını) daha tez dolur.

## Kod

| Fayl | Məzmun |
|---|---|
| `js/race.js` | trek, fizika, rəqiblərin davranışı, nəticələr (DOM-dan asılı deyil) |
| `js/render.js` | psevdo-3D yol, səma, şəhər silueti |
| `js/sprites.js` | kodla çəkilən maşınlar və yol kənarı obyektlər |
| `js/audio.js` | WebAudio ilə mühərrik və effekt səsləri |
| `js/main.js` | ekranlar, idarə, göstəricilər, rekordlar |

Treki dəyişmək üçün `js/race.js` içində `buildTrack()`, çətinlik üçün `DIFFICULTY` hissəsinə baxın.

## Test

```sh
npm test
```

Testlərdə sadə bot hər çətinlik səviyyəsində tam yarış sürür.

Şrift: Barlow Condensed (SIL Open Font License, `fonts/OFL.txt`).
