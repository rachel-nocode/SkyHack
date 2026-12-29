# Skyline Overdrive

**[Play it now](https://skyline-overdrive.vercel.app)**

Motorcycle combat on a highway above the clouds. Eight riders, one road, about 80 seconds. Knock the other seven off it.

![Two riders trade blows on a night highway, with a neon bridge ahead](public/preview.jpg)

Made for the Cloud9 x JetBrains "Sky's The Limit" hackathon 2026, Category 3: Event Mini Game. It runs in a web browser, on computers and phones, with nothing to install.

## Run it on your computer

```bash
npm install
npm run dev
```

Then open the address it prints. You need [Node](https://nodejs.org) 22.12 or newer.

## Controls

| | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Steer | A and D, or the arrows | Left stick | Left thumb, sideways |
| Strike | Space or J | X | Strike button |
| Kick | K or E | A | Kick button |
| Nitro | W, Up or Shift | Right trigger | Nitro button |
| Brake | S or Down | Left trigger | Left thumb, down |
| Pause | Esc or P | Start | Pause button |

## How to win

- **Let the road do the work.** Kick a rival into the barrier, over the edge or into traffic. A crash hurts them far more than a hit.
- **Strike while they wind up.** That is a counter, and it does double damage.
- **Grab better weapons.** Ride through the sledges and chains on the road.
- **Stay stylish.** Near misses, jumps and hits build a chain, and the chain multiplies your points.
- **Nobody gets thrown out.** A crash costs time and places, never the ride.

The road runs from a golden sunset, through a glass tower, down into a thunderstorm, and out into a neon night. The leader waits at the end.

| | |
|---|---|
| ![The rider jumps past a bridge at sunset](src/ui/backdrops/golden.webp) | ![Boosting through a bright glass tower](src/ui/backdrops/atrium.webp) |
| ![Leaping a broken bridge in a storm, with lightning behind](src/ui/backdrops/thunderhead.webp) | ![Chasing the leader under the moon](src/ui/backdrops/afterdark.webp) |

## At a booth

- **Crowd screen.** Press **Crowd screen** on the start page, or add `#crowd` to the address. Put that window on a second monitor. It shows who is riding and today's best scores. The view behind them follows the ride.
- **No internet needed.** Scores and the crowd screen live on that one computer.
- **One file.** `npm run build:single` folds the whole game into `dist-single/index.html`. Copy it to a USB stick and double-click it.
- **Runs itself.** With nobody there, it plays a reel of its best moments. The results make way for the next rider by themselves.
- **Staff panel.** Press Shift+O on the crowd screen to download the scores or clear the day.
- **Something to take home.** Every finish makes a poster with the rider's photo, tag, place and time.

If a machine struggles, add `?quality=low` to the address. The game also lowers its own picture quality when it has to.

## How it is built

React draws the menus. Three.js draws the world. Everything else is written for this game, in TypeScript.

| Folder | What lives there |
|---|---|
| `src/sim` | The rules: road, riders, rivals, traffic, scoring. No graphics, so the tests ride 90 whole races in a few seconds |
| `src/render` | The picture: sky, city, road, bikes, weather, cameras, effects |
| `src/audio` | The sound: engines, impacts and music, all made from scratch in the browser |
| `src/play` | One arcade machine: controls, sessions, scores, the link to the crowd screen |
| `src/ui` | Menus, the race display, touch controls, the poster |
| `art` | Python scripts that sculpt the bikes and riders with Blender, and paint the skies |
| `dev` | Pages for looking at any spot on the road, hearing any sound, and checking for glitches on phones. Never part of the built game |

Every bike, rider, building, sound and song is original. No stock models, pictures or samples.

| Command | What it does |
|---|---|
| `npm run dev` | Opens the game while you work on it |
| `npm run check` | Runs every check: code style, tests, types and a full build |
| `npm run build` | Makes the website in `dist` |
| `npm run build:single` | Makes the one-file version in `dist-single` |

The plan, with "done when" checks for every part, is in [GAME_PLAN.md](GAME_PLAN.md). The story of how AI helped, bugs included, is in [AI_SHOWCASE.md](AI_SHOWCASE.md).

## Checking it on phones

Phones draw black dots and white glare where a computer hides the same mistake. So after any change to the picture or the sound:

1. Run `npm run dev`.
2. Open `/dev/phone-check.html` on the address it prints. A computer works, because the page makes it as strict as an iPhone. A real phone on the same Wi-Fi is better still.
3. Wait while it rides the whole road twice. It counts broken pixels, shows where they are, times the pictures and tries the sound.

## Changing the models and skies

The finished ones are already in `src/render/sculptures` and `src/render/skies`, so you only need this to change them. Models need Python with `bpy`, `numpy` and `meshoptimizer`. Skies need `numba`, `numpy` and `pillow`.

```bash
cd art
python preview.py bike           # take pictures of the model
python export.py bike            # pack it for the game
python sky.py golden --draft     # paint a quick small sky
python sky.py golden             # paint it at full size, in a few minutes
```

The sky painter follows sunlight through every cloud, one dot at a time. That is far too slow for a phone, so the game loads the finished picture and lights it with its own colours.

## Licence

MIT. See [LICENSE](LICENSE). The typeface is [Barlow Condensed](https://github.com/jpt/barlow), under the SIL Open Font License.
