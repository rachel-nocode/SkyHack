# HeartBrawl

**[Play it now](https://heartbrawl.vercel.app)**

Motorcycle combat on a highway above the clouds. You carry a heart in a glowing box, and it has to reach the hospital before the battery runs out. The gang wants it back.

![A rider from behind, with a glowing heart in the box on the bike. A paper ticket hangs from it](public/preview.jpg)

There are two ways to play:

- **Ride** is the story, in five areas. Each has its own place and its own enemies, and ends at a gate with a new power for you. Then a cloud rolls over, and you are on the next road. The whole way takes about seven minutes, and one tap.
- **Quick race** is eight riders and one road, over in about 80 seconds. The best rider of the day rides along, made of light. Afterwards you get a code to scan, and a friend can race you on their own phone.

Made for the Cloud9 x JetBrains "Sky's The Limit" hackathon 2026, Category 3: Event Mini Game. It runs in a web browser, on computers and phones, with nothing to install.

It was called Skyline Overdrive until January 2, 2027. Older pictures and the history of this repo still say so.

## Run it on your computer

```bash
npm install
npm run dev
```

Then open the address it prints. You need [Node](https://nodejs.org) 22.12 or newer.

In WebStorm, open the main folder of this repo. The menu next to the green Run button has two folders. **HeartBrawl** holds **Install**, **Play** and **Check everything**. **HeartBrawl tests** holds **Test the rules**. While **Play** runs, the game can sit right beside its code: choose **Tools | IDE Browser | Open New Browser Tab in Right Split**, then type `localhost:5173`.

## Controls

| | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Steer | A and D, or the arrows | Left stick | Left thumb, sideways |
| Strike | Space or J | X | Strike button |
| Kick | K or E | A | Kick button |
| Nitro | W, Up or Shift | Right trigger | Nitro button |
| Overdrive | Q or F | Either bumper | The flame |
| Brake | S or Down | Left trigger | Left thumb, down |
| Pause | Esc or P | Start | The button at the top |

## How to win

- **Keep the heart charged.** Its battery always runs down. Every knockout charges it, so running away is never the answer.
- **Let the road do the work.** Kick a rider into the barrier, over the edge or into traffic. A crash hurts them far more than a hit.
- **Strike while they wind up.** That is a counter, and it does double damage.
- **Fill the ring, then let go.** Fighting with style fills it. When the flame lights up, press Q. For four bars of music the world slows down and you don't, every hit is huge, and cars fly out of your way.
- **Save your fire.** Nobody left to hit? Press Q again. The fire goes out, and what is left waits for the next fight, even in the next area.
- **Let cars hurt themselves.** When a car's lights flash, brake or boost. It swings past you, into the barrier or into one of its own.
- **Send barrels back.** Swing at them as they roll towards you. One swing is enough for two.
- **Grab better weapons.** Ride through the sledges and chains on the road.
- **Pick a power at every gate.** Three signs light up over the road. Ride under the one you want: left hits harder, the middle rides harder, and the right keeps the heart alive.

If the battery runs out, only that area starts again, and a little kinder each time.

## The way to the hospital

| | |
|---|---|
| ![The rider jumps past a white bridge at sunset](src/ui/backdrops/golden.webp) **1. Golden Mile.** Sunset, and the gang has only just noticed. | ![Leaping a broken bridge in a storm, with lightning behind](src/ui/backdrops/thunderhead.webp) **2. Thunderhead.** A storm, the first car, and a bridge with no middle. |
| ![Racing past chimneys that shoot flames](src/ui/backdrops/rustworks.webp) **3. Rustworks.** The steel mill where the gang builds its trucks. | ![A street of neon shops, with a moth made of light over the bridge](src/ui/backdrops/neon.webp) **4. Neon Quarter.** Riders drop in from the rooftops. |
| ![A giant white bridge between snowy mountains at sunrise](src/ui/backdrops/dawn.webp) **5. First Light.** Sunrise, one last bridge, and the boss in his truck. | ![Boosting through a bright glass tower](src/ui/backdrops/atrium.webp) **Quick race.** Sunset, storm and night in 80 seconds. |

## At a booth

- **Quick race** is the one for a queue. Everyone gets a full ride: a crash costs time and places, never the ride.
- **Somebody to beat.** The best ride of the day comes back as a ghost made of light, exactly where that rider was at that moment. Until somebody beats it, that is ACE, who ships with the game.
- **Crowd screen.** Press **Crowd screen** on the start page, or add `#crowd` to the address. Put that window on a second monitor. It shows who is riding and today's best scores. The view behind them follows the ride. While it is open, the computer's screens stay on.
- **The crowd can help.** Press Shift+O on the crowd screen, then **Listen to the crowd**. Now cheering fills the rider's Overdrive. Only how loud it is gets used. No sound is kept or sent anywhere.
- **Something to take home.** Every quick race makes a poster with the rider's photo, tag, place and time, and a square code. Whoever scans the code races that very ride on their own phone. The crowd screen shows the champion's code, so the whole room can try.
- **No internet needed.** Scores and the crowd screen live on that one computer. Only the phones that scan a code need to be online.
- **One file.** `npm run build:single` folds the whole game into `dist-single/index.html`. Copy it to a USB stick and double-click it.
- **Runs itself, all day.** With nobody there, it plays a reel of its best moments. The results make way for the next rider by themselves. While the crowd screen is open, so does a ride that somebody left on pause. Ride after ride, nothing piles up in the memory. If you leave out the crowd screen, switch off sleep and the screen saver.
- **Staff panel.** The same Shift+O also downloads the scores or clears the day.

If a machine struggles, add `?quality=low` to the address. The game also lowers its own picture quality when it has to.

## How it is built

React draws the menus. Three.js draws the world. Everything else is written for this game, in TypeScript.

| Folder | What lives there |
|---|---|
| `src/sim` | The rules: roads, riders, cars, trucks, traffic, scoring. No graphics, so the tests ride 150 whole rides in a few seconds. Every area is one file in `src/sim/areas` |
| `src/render` | The picture: sky, roads, bikes, weather, cameras, effects. Every place is one file in `src/render/places` |
| `src/audio` | The sound: engines, impacts and music, all made from scratch in the browser |
| `src/play` | One arcade machine: controls, sessions, the story, scores, rides that fit into a link, the crowd screen's connection |
| `src/ui` | Menus, the race display, touch controls, the poster |
| `art` | Python scripts that sculpt every bike, vehicle and person with Blender, work out the light in the hospital, paint the skies and the mist, and make the paper of the menus |
| `dev` | Pages for looking at any spot on the road, hearing any sound, and checking for glitches on phones. Never part of the built game |
| `docs` | Pictures of WebStorm at work, for the story of how this was made |

Every bike, truck, rider, building, sound and song is original. No stock models, pictures or samples.

| Command | What it does |
|---|---|
| `npm run dev` | Opens the game while you work on it |
| `npm run check` | Runs every check: code style, tests, types and a full build |
| `npm run build` | Makes the website in `dist` |
| `npm run build:single` | Makes the one-file version in `dist-single` |

The plan, with "done when" checks for every part, is in [GAME_PLAN.md](GAME_PLAN.md). The story of how AI helped is in [AI_SHOWCASE.md](AI_SHOWCASE.md), with the parts that were built in WebStorm and the bugs worth telling.

## A whole ride in a link

There is no server behind the codes. The link itself holds the ride, in about 600 letters.

- Four times a second the game notes how far along the road you are, and eight times a second how far to the side.
- A bike mostly carries on the way it was going, so most notes only say "as expected". A small packer turns those into almost nothing.
- Played back, the ghost is within half a metre of the real ride, 99 times out of 100.
- Three letters at the start seal it. If a single letter is wrong, the game simply opens as usual.
- It holds the ride, its time and three letters for a name. Nothing else about anyone.

## Checking it on phones

Phones draw black dots and white glare where a computer hides the same mistake. So after any change to the picture or the sound:

1. Run `npm run dev`.
2. Open `/dev/phone-check.html` on the address it prints. A computer works, because the page makes it as strict as an iPhone. A real phone on the same Wi-Fi is better still.
3. Wait while it rides every road and the last scene. It counts broken pixels, shows where they are, times the pictures and tries the sound. At the end it makes sure that rides leave nothing behind in the memory. In a hurry, add `?rides=2,5` to the address to pick a few.

One more page, `/dev/flash-check.html`, looks for lights and patterns that flash more than three times in a second. That can harm people with epilepsy, and a game for a big screen in a hall has to be safe for everyone. One of its riders presses every button as fast as it can, like an excited child at a booth. While you play, the picture also counts its own flashes, and dims a little before there are too many.

## Changing the models, the hospital and the skies

The finished ones are already in `src/render`, in `sculptures`, `halls` and `skies`, so you only need this to change them. Models need Python with `bpy`, `numpy` and `meshoptimizer`. Skies need `numba`, `numpy` and `pillow`.

```bash
cd art
python preview.py bike           # take pictures of the model
python export.py bike            # pack it for the game
python halls.py hospital look 24 0:1.7:-55:0:3:-86:22    # take a picture of the hospital
python halls.py hospital bake 96                         # work out its light, in about ten minutes
python sky.py golden --draft     # paint a quick small sky
python sky.py golden             # paint it at full size, in a few minutes
python mist.py                   # paint a tuft of the cloud between two areas
python paper.py                  # make the paper of the menus, and the wear in its ink
```

The sky painter follows sunlight through every cloud, one dot at a time. In the hospital, Blender follows it from the window over the floor to the ceiling. That is far too slow for a phone, so the game loads the finished pictures and lights them with its own colours.

## Licence

MIT. See [LICENSE](LICENSE). The typefaces have their own licences. Signs, bikes and suits are lettered in [Barlow Condensed](https://github.com/jpt/barlow), under the SIL Open Font License. The two on paper, Archivo and Special Elite, are [listed here](src/ui/fonts/README.md).
