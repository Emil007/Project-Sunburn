# Project Sunburn

**Holiday Island (1996) for modern systems** – Windows, macOS, Linux, Steam Deck and the browser.

[**▶ Play in the browser**](https://emil007.github.io/Project-Sunburn/) ·
[**⬇ Downloads**](https://github.com/Emil007/Project-Sunburn/releases/latest) ·
[Modding guide](MODDING.md)

You need your own Holiday Island CD (English or German) as a disc image. No game data is included.

| The original (1996) | Project Sunburn, with mods |
|---|---|
| <img src="docs/screenshots/vanilla-windows.png" alt="The original: the island fills the 640×480 screen and the general map and finance windows cover it" width="100%"> | <img src="docs/screenshots/game-desktop.png" alt="With mods: a bigger island view, and the general map and finance windows next to it" width="100%"> |
| 640×480, the island fills the screen and every window covers it | Bigger island view, windows sit next to it and can be moved anywhere |
| <img src="docs/screenshots/vanilla-menu.png" alt="The original new-game menu" width="100%"> | <img src="docs/screenshots/menu-desktop.png" alt="The new-game menu on a bigger desktop" width="100%"> |
| The new-game menu at 640×480 | The same menu on your full screen |

<p align="center"><img src="docs/screenshots/zoom.png" alt="The whole island on one screen, and the same resort at normal size" width="100%"><br><em>Zoom: the whole island on one screen, and the blue hotels on it at normal size</em></p>

<p align="center"><img src="docs/screenshots/scenarios.png" alt="The scenario editor, and a scenario with its goal window in the game" width="100%"><br><em>Scenario editor: your own islands, goals and events, shared as a link</em></p>

<p align="center"><img src="docs/screenshots/phone.png" alt="On a phone: the challenge of the week on the start page, and the game with the buttons for touch screens" width="100%"><br><em>On a phone: the challenge of the week, and the game with buttons for touch screens</em></p>

<p align="center"><img src="docs/screenshots/rivals.png" alt="The same island after two years: with the original rivals, and with the smarter ones" width="100%"><br><em>Smarter rivals: the same island after two years, with the original rivals (left) and with the mod on Hard (right)</em></p>

<p align="center"><img src="docs/screenshots/advisor.png" alt="The island advisor explaining a hotel, with the island coloured by location" width="100%"><br><em>Island advisor: why a building is full or empty, and where the good places are (blue)</em></p>

<p align="center"><img src="docs/screenshots/statistics.png" alt="The statistics window with the chart of all players, and the list of saved games with island pictures" width="100%"><br><em>Statistics for all players (F8), and the saved games with a picture of each island</em></p>

<p align="center"><img src="docs/screenshots/free-art.png" alt="The same place with the disc's pictures and with the free ones" width="100%"><br><em>Free art: the same place with the pictures from the disc, and with the free ones</em></p>

<p align="center"><img src="docs/screenshots/launcher.png" alt="The launcher with the disc library, the achievements and the mods" width="90%"><br><em>The launcher: your discs, mods, achievements and settings</em></p>

> **Disclaimer: 100% AI.** This port (the Win16 runtime, the launcher, the mods, the tools and this
> documentation) was written entirely by an AI (Claude, by Anthropic), directed and tested by a human.
> No line of code was written by hand. Expect AI-typical mistakes, and please report what you find.

A port of **Holiday Island** (Sunflowers, 1996) to Windows, macOS, Linux and the web browser.

The game is a 16‑bit Windows 3.1 program written in Delphi 1. This port doesn't ship any game data.
It contains a purpose-built Win16 runtime that runs the original program code from **your own CD**.
It also reimplements the Windows 3.1 services the game uses, on top of modern technology:

| Original (1996)                        | This port                                                        |
|----------------------------------------|------------------------------------------------------------------|
| 16‑bit x86 CPU + 387 FPU               | Interpreter in TypeScript (verified against Unicorn/QEMU)        |
| Windows 3.1 KERNEL/USER/GDI            | Reimplemented: windows, messages, palettes, DIBs, fonts, timers  |
| VGA/VESA 640×480×256                   | WebGL 2 renderer, screen filters and bigger desktops as mods     |
| WaveMix DLL sound mixer                | WebAudio mixer                                                   |
| MIDI on a 1996 sound card (calypso!)   | **GeneralUser GS** SoundFont synth (spessasynth)                 |
| Video for Windows (Cinepak/MS‑ADPCM)   | Built‑in Cinepak and ADPCM decoders                              |
| CD‑ROM drive + installer               | Reads .iso / .bin+.cue / .mdf+.mds images (or an installed game folder) directly; the install is rebuilt automatically |

Both the **English** and the **German** releases are supported. The game language is whatever
the disc you add is, and you can keep both in the library and switch between them.

**German extended edition.** In October 1997 the game came out again in Germany with twelve scenarios
instead of six, and that disc is hard to find today. The English disc already holds the extended game,
so with **both discs** in the library a third version appears, *Deutsch (erweitert)*: the extended game
with the texts, voices and pictures of the German disc, in DM and with German dates. Only the names,
goals and endings of the six extra scenarios are on neither disc in German; those are our own words. (The
program is the English one of 1997, not the one from the German re-release.)

<p align="center"><img src="docs/screenshots/extended.png" alt="The scenario menu of the German extended edition with its twelve scenarios" width="60%"></p>

## Playing

You need the original **Holiday Island CD** (English or German) as a disc image: `.iso`,
`.bin`+`.cue` or `.mdf`+`.mds`. The port contains no game data.

An **installed game folder** (the one with `HOLIDAY.EXE`) works too: pick it with *Choose game
folder…*, drop the folder, or drop a `.zip` of it. That includes the small English **RIP** release
(about 6 MB), which has no films and empty speech files: the films are skipped and the game stays
silent where people talk; everything else, music and sound effects included, is complete.

Add it in the launcher by dropping the files, or paste a **download link** – a download page, an
archive.org item or a direct link. The launcher finds the disc image behind the link, unpacks `.zip`
files and keeps only the image. Where it works:

* **Desktop app:** any site. If a page needs a click or a browser check, it opens in a window: start the
  download there and the launcher takes it over.
* **Web version:** archive.org and sites that allow downloads from other web pages (CORS). For other sites,
  download the file yourself and drop it in, or set up the optional [download proxy](tools/cors-proxy).

### Windows
Extract `ProjectSunburn-<version>-Windows-x64.zip` (or `-arm64`) and start `Project Sunburn.exe`.

### macOS
Open `ProjectSunburn-<version>-macOS-arm64.dmg` (Apple Silicon) or `-x64.dmg` (Intel) and drag the app to
Applications. The app isn't notarized by Apple: the first time, right-click it → **Open**, or run
`xattr -cr "/Applications/Project Sunburn.app"`.

### Linux, Steam Deck and Linux handhelds
Run `ProjectSunburn-<version>-Linux-x86_64.AppImage` (`chmod +x` first), or extract the `.tar.gz` and
run `project-sunburn`. ARM64 builds (Raspberry Pi, ARM handhelds) are included as `-arm64`.
On the Steam Deck, add the AppImage to Steam as a non-Steam game. With the **Gamepad controls** mod
(on by default):

| Gamepad | Action |
|---|---|
| Left stick | move the mouse pointer (L1 / L2 = slow) |
| A / B | left / right mouse button (swappable for Nintendo layout) |
| D-pad, right stick | scroll the island |
| Y / X | Enter / Escape |
| Start / Select | menu / fullscreen |

### Browser and installable web app (also Android and iPad)
The web version runs in Chrome, Edge and Firefox, and in Safari 17+. On phones and tablets it can be
installed: **Install app** at the bottom of the launcher (Chrome/Edge/Android), or Share → **Add to Home
Screen** (Safari). After the first start it works offline. Touch controls: tap = click, hold = right
click, drag = drag, two fingers = scroll the island, pinch = zoom (mod *Zoom*), three-finger tap = menu. With the mod *Touch buttons*, buttons at the right
edge do what otherwise needs a keyboard: whole island, undo, island advisor, statistics, goals, the device's own
keyboard (to name a saved game) and the menu. They fold away with **…**.

To host it yourself, any static web server works, because `coi.js` provides the cross-origin isolation
the emulator needs (`npm run serve` for a local test). The official build is at https://emil007.github.io/Project-Sunburn/.

Disc images are imported once into the browser's private storage (OPFS). Nothing is uploaded anywhere.

### Saves
**Saves…** next to each disc lists your saved islands with a picture of the island, the date in the game, your
money, the player and the scenario, to rename, delete or download them one by one. Games saved with version
1.15 or older, or without the mod *Scenarios*, show the picture, the player and the day you saved.

Savegames (`MAPS\*.MAP`), high scores and other files the game writes are kept per language in private
storage and restored on the next start. **Export saves** / **Import saves** next to each disc in the
launcher move them as a `.zip` (or single `.MAP` files). The format is the game's own and the same in
the English and the German release, so saves can go from one version to the other, between the web and
the desktop app, between devices, and to or from the original game's `MAPS` folder.

The mods add a small block behind the game's own data (scenario goals, statistics, the details in the
list), which the original game does not read. **Original format** next to a save, or **Export all in original
format**, leaves it out: the file is then byte for byte what the 1997 game writes.

### Controls & options
* **F11**: fullscreen. **F10**: menu (scaling, aspect, volumes, video quality, fullscreen, quit to launcher).
* **F9**: cheat menu (mod *Cheat menu*, see [Cheats](#cheats)).
* The picture is never scaled down: game pixels are shown 1:1 (or 2×, 3× … when there is room, and
  on high‑DPI screens). A smaller window shows less of the screen instead of a smaller, blurry
  picture, and game windows that would end up outside are moved back into view. "Fit to window"
  under Settings → Scaling restores free scaling.
* The game's own options (music track, volumes, game speed …) work as in the original.
* **How the speeds fit together:** the game's own *Game Speed* slider (Options) sets how long a day
  lasts, from about a fifth of the normal speed to four times it. The speed buttons (▶ / ▶▶ / ▶▶▶)
  multiply that by 1, 5 or 10. Fast-forward in the cheat menu runs the calendar as fast as your computer can
  (a year takes some ten seconds) and stops exactly on the day; *Freeze time* stops the clock. Afterwards your
  speed button choice is back.
* Game windows can be dragged by their title bar, as in the original.

### Cheats
**F9** in a running game opens the cheat menu (mod *Cheat menu*, on by default). It changes the game through the game's own data and
routines, so everything that follows (news, auctions, bankruptcies) happens by the game's rules:

| Cheat | What it does |
|---|---|
| +1 million / +1 billion | Money, like the original cheat but without its penalty. |
| Freeze money | Your balance stays the same whatever you spend. |
| Original cheat without penalty | The original money cheat (hold **Ctrl + Shift + Alt** and press **G**) marks your game and you can no longer win. With this on you still can. |
| Buildings: unlock next / all | The buildings that otherwise appear during the game (villas, the named hotels, clubs, …). "Next" is announced in the news the next day. |
| Attractions: start next auction / all | Start the next landmark auction (it begins the next day), or put every landmark (Stonehenge, Eiffel Tower, …) into the Attractions menu at its auction starting price. |
| Fast-forward a week / month / year | The game runs at up to 100× speed until the date is reached (a year takes about ten seconds), so construction, tourists, money and events all happen as usual. News and auctions pause it and play at normal speed; **Stop** ends it early. |
| Finish construction | All your building sites are finished at once. Your rivals' sites are left alone. |
| Instant building | Whatever you place is finished straight away, even with time frozen. |
| Freeze time | The clock stops: no new days, construction waits. |
| Rivals: bankrupt | Pick one computer player by name and colour. They go bankrupt by the game's own rules and their property is auctioned. You can't pick yourself. |

Cheats from the menu never cost you the win. The game also has a hidden developer key in the German
release: **Ctrl + Shift + Alt + N / M** make the game clock faster or slower.

## Scenario editor

Under **Scenarios** on the start page you make your own games and play other people's. You choose

* the **island**: a new one (atoll, group or one large island, with more or less land, hills and rivers) or one
  of the maps on your CD. Each new island has a number, and the same settings with the same number give the same
  island for everyone, in the English and the German game.
* the **start**: money, debts, credit limit, year, level, up to seven rivals and their money
* the **goals**: company value, guests a month, reputation, all rivals bankrupt, buildings to own, or simply
  holding out, with or without a time limit
* the **events**: storm floods, earthquakes, oil spills, money and messages on dates you set
* the **buildings**: what can't be built, and whether later buildings come at their usual time, at once or never

**Copy link** gives you a link that holds the whole scenario. It opens in the web version, and the part behind
the `#` is not sent to the server. **Save as file** makes a small `.json` file. Neither contains anything from
the disc. In the game, **T** shows the goals and how far you are. Saved games remember their scenario, and you
win or lose with the game's own films and results. Achievements are off while you play one.

### Challenge of the week and random islands
At the top of the same list:

* **Challenge of the week**: a new one every Monday, with its own island and rules. Everyone who plays it gets the
  same island, money and rivals. After five years the company value (every third week the guests a month) counts.
  Your best result stays on the start page, and **Copy result** gives you a text with a link for comparing with
  others. There is no server and no ranking list; the challenge is worked out from the week's number. The arrows go back to earlier weeks.
  Results with cheats don't count.
* **Random island**: a new island with a random shape and number of rivals, no goal. **Change…** opens it in the editor.

## Original bugs that are fixed

On by default, switched off with *Settings → Fix mistakes of the original release*:

* The English CD's music track "Floatin'" plays (it ended in "MCI error 275").
* Fast double clicks count as two clicks while building, planting or raising land. The second was lost.
* An earthquake no longer keeps flattening buildings ten times a second while the news is open.
* Tents, kiosks and stands notice a road that is built after them. Roads matter: a building without one
  within four squares is rated lower.
* Rivals bid sensibly at expensive auctions. Above about £8.6 million (21 million DM) of room to bid, the
  calculation overflowed. The developers fixed this themselves in the German re-release of October 1997.
* A runway is safe again after soft-soap sabotage is over. Every plane landing there kept crashing.
* When two rivals go bankrupt in the same month, both estates are auctioned, a month apart. The second one
  used to overwrite the first, which was never sold (also fixed in the re-release, like the next two).
* The clock no longer stands still for good if the news window is gone but the game still waits for it.
* The Green Island scenario starts with advertising, yearly renovation and automatic compensation switched
  off. All three were left on, with advertising at the highest level, and ate the starting money.

Most of these were found thanks to the [VacationDestination](https://github.com/Doridian/VacationDestination)
and [holidaydecomp](https://github.com/maci0/holidaydecomp) projects, which document how the game works
inside. The fixes here are written for this project and contain none of their code.

## RecompLauncher
[RecompLauncher](https://github.com/elripalda/RecompLauncher) can install, update and start Project
Sunburn (Windows and Linux): every release carries a `recomplauncher.json`. Drop in your disc image (or
an installed game folder, such as the unpacked RIP release), and
the launcher checks it, shows the settings below on the game's page and starts the game straight away.
Saves go to `Documents/Project Sunburn/Saves`, so the launcher's backups and cloud saves include them.

Known good disc images (shown as verified):

| Image | Size | CRC32 | MD5 |
|---|---|---|---|
| German release (Bomico), `.iso` (archive.org) | 210,239,488 | `01c52522` | `27f9164bcdabdd6cc748dccf46324a94` |
| English release, `.mdf` (with its `.mds`) | 414,510,048 | `130c7f4b` | `6ab6ea37183f0d755fb4a520aad7956b` |

The desktop app takes the same options on the command line (for shortcuts and other front-ends):
`--disc <image or game folder>` (play it; added to the library once), `--launcher` (show the launcher instead),
`--fullscreen` / `--windowed`, `--set scale=fit` (also `aspect`, `video`, `music`, `sfx`, `musicSrc`, `ui`),
`--mod large-view=on`, `--modset display-filter.style=crt`. A disc image dropped on the program starts it.

## Original game + mods
Without mods the port shows the game as it was in 1996: 640×480, 256 colours, pixels scaled with plain
nearest‑neighbour. Every change to the game is a **mod** you switch on in the launcher (**Mods**); the screen filter
(sharp, smooth, Scale4x, CRT), true-colour films and the fixes for mistakes of the original release are mods, too, and
are switched under **Settings**. The **Recommended** preset is on by default. **Original** turns everything off, also the
ones under Settings: then no mod code is loaded at all and saved games are exactly what the game writes. An automatic
test (`npm test`) checks that for every version. Mods take effect at the next start.

What stays is the player around the game: fullscreen, scaling, volumes, the F10 menu and basic touch input.

| Mod | What it does |
|---|---|
| Cheat menu *(recommended)* | **F9**, see [Cheats](#cheats). Changes nothing until you use it. |
| Scenarios *(recommended)* | The [scenario editor](#scenario-editor), the challenge of the week and random islands. Also adds the date and your money to saved games for the list of saves. |
| Touch buttons *(recommended)* | Buttons at the right edge of touch screens for what otherwise needs a keyboard. |
| Large island view *(recommended)* | See much more of the island: the map window gets bigger than 640×480 (automatically fitted to your screen, or a fixed size; up to about 4060×2100, enough to fill a 4K screen), and the screen around it leaves room for the finance, map and other windows, so they open next to the island instead of covering it. Every window can be moved by its title bar. Saves stay compatible with the original. |
| Modern menus *(recommended)* | Drop shadows, fade‑in, optional dimming behind game windows. |
| Gamepad controls *(recommended)* | Gamepad / Steam Deck controls, see above. |
| Quality of life *(recommended)* | Scroll the island with the mouse wheel or by dragging with the right mouse button, optional edge scrolling. Scrolling always moves the island, also with the finance window in front or in building mode (the arrow keys too). On the overview map, drag with the right mouse button, and a right click glides there instead of jumping. |
| Autosave *(recommended)* | Saves on the 1st of every in‑game month as `AUTOyymm` and keeps the newest 5 (adjustable). Load them like any other save. |
| Game speed *(recommended)* | Three buttons in front of the date: ▶ normal, ▶▶ five times, ▶▶▶ ten times as fast (**F5** / **F6** / **F7**, gamepad RB); **Pause** stops the clock. Only the calendar runs faster: days, building work, accounts and rivals. People, pictures, news and messages keep their pace, so it stays smooth and readable. The news and auctions stop the clock on the day they begin, and with the clock stopped you can still look around and build. |
| Zoom *(recommended)* | Zoom out until you see the **whole island**, or in to see the art up close: **+** / **−** or **Ctrl + mouse wheel** step from the whole island over 1/8×, ¼× and ½× to 1×, 1.5×, 2× and 3×, towards the mouse pointer. **Tab** shows the whole island and goes back, **\*** on the number pad returns to 1×. Scrolling, clicking and building work at every size. The picture is painted by the game's own drawing routine, so it shows exactly what you would see there. It is made ready in the background when an island starts, and only the places where something changed are painted again. |
| Island advisor *(recommended)* | **L**: point at any building to see why it is full or empty: its condition, road, location and price, the demand on the island, and whether enough visitors can arrive at all. For your own buildings it suggests the rent or price that earns the most, and it lists your emptiest ones (a click goes there). It can also colour the whole island by how good each place is, or every building by how full it is. It calculates with the game's own formulas. If you like, **automatic rent** sets the best rent once a month, for single buildings or for all; otherwise it only reads, and the game plays exactly as before. |
| Smarter rivals | In the original, many computer players never build anything: they look for a harbour site inland, give up and wait for another island. The others build at random and run up debts. With this mod they pick a good place to start, work out what earns most before they build, set sensible rents and prices, mind their money and build roads where they need them. They get no extra money from it. Three levels: on *Easy* they are slow and make mistakes, on *Hard* they are fast and accurate. In our test games on a big island, they were worth about £0.8 million each after three years on *Easy*, £2.4 million on *Normal*, and £4.6 million after just over two years on *Hard*; in the original most were at zero or in debt. Off in the challenge of the week, so that everyone has the same rivals. |
| Achievements *(recommended)* | 31 achievements, from the first finished building to winning every scenario, all nine landmarks and sixty years on one island. They pop up while you play; the list with your progress is on the start page. Cheats from the F9 menu switch them off until the next new island (fast-forward and frozen time are fine). Started from RecompLauncher, they also count in its *Recomp Achievements*. |
| Statistics *(recommended)* | **F8** compares all players: company value, money minus debts, guests, occupancy and reputation, as a table and as a chart over 1 year, 5 years or the whole game. It reads the history the game itself keeps (ten years), so it also works with older saves; what is older than that is kept in the saved game from now on. |
| Undo *(recommended)* | **Ctrl + Z** takes back what you just built (buildings or roads, up to 20 steps and ten days back) for the full price. Felled palms don't come back. |
| Free art and sound | A complete second look: new pictures, films, voices, sounds and music from the free (CC0) [Holiday Free Data](https://github.com/maci0/holiday-free-data) project. Choose for each what comes from your disc and what is free; the pictures can also be mixed (free island with the original windows, or the other way round). The parts are downloaded from the mod's card (pictures 8 MB, voices 9 MB, films 130–195 MB). Rules, prices, texts and saves stay as they are, so the free voices may word a news report differently from the text on screen. It also gives the small "RIP" versions films and voices. |
| Skip intros | Skip the intro film and/or the flight to the island after Start. |
| Custom SoundFont | Play the music with your own .sf2/.sf3. |
| Currency | Replace DM / £ in all game texts, e.g. with € (also $, ¥, CHF, öS, ₿, custom). Missing symbols are drawn into the game's own bitmap font. |

Mods are folders or `.zip` files with a `mod.json`. They can replace game files, add screen shaders,
patch the game's code, edit its forms, hook Windows calls, add UI helpers or bring a SoundFont.
**[MODDING.md](MODDING.md)** documents the format. `examples/sepia-island` is a small example to start from (also attached
to every release as `sepia-island-example-mod.zip`).

## What the port always does (not mods)
* Fixes that make the game run correctly on a modern system without touching your files. Win16
  programs build names like `GELD    .BMP` (blank‑padded 8.3 names). DOS ignored the blanks but modern
  file systems don't, which caused the well‑known "couldn't find image …" error when the TV starts.
  The runtime handles these names the DOS way. Empty (0‑byte) sound files play as silence instead
  of raising MCI errors. No renaming or replacing of game files is needed.
* Music through a high‑quality GM/GS SoundFont instead of a 1996 OPL3/wavetable card. The calypso and
  samba tracks get proper steel drums, percussion and brass.
* No installer, no 256‑colour mode switch, no VESA driver, no CD swapping. Startup takes seconds.
* Fault tolerance: if the original code hits a protection fault, it goes through the game's own Delphi
  exception handler, as on real Windows, instead of killing the process.

## Building from source

```
npm ci
npm run build            # web version -> dist/web   (npm run serve: http://localhost:8080)
npm run desktop:prepare  # minified web build copied into electron/web
cd electron && npm ci
npx electron-builder --linux AppImage tar.gz --x64 --arm64   # or --win zip / --mac dmg zip
```

**Releases are built by GitHub Actions.** Raise `"version"` in `package.json` and push to `main` (or push a
tag like `v1.2.0`): `.github/workflows/release.yml` builds Windows (x64/arm64), macOS (x64/arm64),
Linux (x64/arm64) and the web version, creates the tag and publishes a GitHub release with all files. `pages.yml` publishes the web version on GitHub Pages on every push to `main`
(enable it under Settings → Pages → Source: GitHub Actions). `ci.yml` type-checks and builds pull requests.

Tests and tools:
* `npm run harness`, then `node build/harness.js --disc <image> --ms 60000 --out shots`. This is a
  headless runner with scripted input (`--script`), screenshots, mods (`--mods id[=json]`) and API, file,
  MCI and DOS tracing.
* `python3 tools/e2e_browser.py --disc <image files>` is a browser smoke test with Playwright.
* `python3 tools/difftest.py <seed> <n>` is a randomized CPU differential test against Unicorn.

## Layout
```
src/core      x86 CPU (16/32‑bit, protected mode selectors) and x87 FPU
src/win16     NE loader, KERNEL/DOS/DPMI, USER, GDI, MMSYSTEM/MCI, WAVEMIX, TOOLHELP, WIN87EM
src/media     Cinepak, AVI, WAV/ADPCM, MIDI timing
src/assets    ISO9660/BIN/CUE/MDS disc reader, LZHUF unpacker for the Sunflowers installer, install builder
src/platform  Browser host: emulator worker (SharedArrayBuffer protocol), launcher + mod manager, WebGL, audio
src/mods      Mod runtime (file overlays, code patching, API hooks, DFM form editor)
web/mods      Built‑in mods (also the best examples)
electron      Desktop shell (serves the web build with cross‑origin isolation)
```

## Legal
This repository contains no part of Holiday Island: no code, graphics, sound, music, video or text,
apart from the screenshots in `docs/screenshots`, which show the game running in this port.
The game runs from the player's own CD. The port's own code is MIT‑licensed (see `LICENSE`).
Bundled third‑party components are listed in `THIRD_PARTY_NOTICES.md`.

## Thanks

**[maci0](https://github.com/maci0)** deserves the biggest thank-you. He got in touch, pointed this project
to his work and collected links to everyone else working on Holiday Island in one place:

* [holidaydecomp](https://github.com/maci0/holidaydecomp), a reconstruction of the game's source that builds
  the original programs byte for byte. Its documentation of how the game works inside helped with the bug
  fixes, the building cheats, the zoom, the island advisor, the achievements and the German extended
  edition.
* [Holiday Free Data](https://github.com/maci0/holiday-free-data), the free pictures, films, voices, sounds and
  music behind the "Free art and sound" mod. It includes recordings by Bert76 (ducks) and avphillips (gull)
  from Wikimedia Commons, and instruments from the Versilian Studios Chamber Orchestra Community Edition.

Thanks also to:

* **[Doridian](https://github.com/Doridian)** for [VacationDestination](https://github.com/Doridian/VacationDestination),
  a decompilation and native port of the game, whose notes helped find several of the original's bugs.
* **[elripalda](https://github.com/elripalda)** for [RecompLauncher](https://github.com/elripalda/RecompLauncher) and
  [Recomp Achievements](https://github.com/elripalda/RecompAchievements).

Project Sunburn contains no code from any of these projects.

Other ways to play or explore Holiday Island:
[HolidayIsland-SourcePort](https://github.com/BockwurstWilly/HolidayIsland-SourcePort) by BockwurstWilly,
[OpenHolidayIsland](https://github.com/dtnprt/OpenHolidayIsland) by dtnprt,
[openHI](https://github.com/darookee/openHI) by darookee and
[VacIsland](https://github.com/Dan2908/VacIsland) by Dan2908.

## Credits & licenses
* Holiday Island © 1996 Sunflowers Interactive. Game data comes from your own CD and isn't included.
* GeneralUser GS SoundFont © S. Christian Collins, redistributed under its license (see `web/soundfont/LICENSE.txt`).
* Holiday Free Data by maci0 (CC0 1.0), downloaded on request by the "Free art and sound" mod.
* spessasynth_lib (Apache‑2.0) for SoundFont synthesis.
* Interface font glyphs rendered from DejaVu Sans (Bitstream Vera license).
