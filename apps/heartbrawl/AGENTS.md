# Rules for changing HeartBrawl

Read [README.md](README.md) for the layout and [GAME_PLAN.md](GAME_PLAN.md) for what the game is and is not. Suggest new features before building them.

## Where code goes

- `src/sim` holds the rules. It never touches the screen, the clock or `Math.random`: the same seed must always give the same race. An area of the story is one file in `src/sim/areas`: a road, its waves and who is in them.
- `src/render` and `src/audio` show what the rules say. They never change a race. A place along a road is one file in `src/render/places`.
- `src/play` runs the session. Every word of the story is in `src/play/story.ts`. `src/ui` draws menus and only ever imports types from code that loads Three.js, so the menu appears before the world has loaded.
- The game's name and address are in `src/name.ts`, and nowhere else in the code. Browsers still file what they remember under the first name, Skyline Overdrive. Leave that alone, or everybody starts over.
- Use what exists before adding more. No repeated code, no new packages without a reason.

## Tests

- Any change to the rules needs a test in `src/sim`. An autopilot takes whole rides there, from beginner to expert, so balance problems show up: 90 quick races in `race.test.ts`, and every area of the story in `delivery.test.ts`.
- `npm run check` must pass.

## The look

- Metres, with bikes facing down −Z. Never edit the `.bin` models by hand: change the scripts in `art` and export again.
- Nothing borrowed: no brands, no downloaded models, pictures or sounds.
- Nothing big may flash more than three times in a second. That can harm people with epilepsy. Arrows, stripes and puddles that race past under the wheels must melt away at speed: `racing` in `src/render/atmosphere.ts` says how much. Anything that lights up a big part of the picture asks `src/render/dazzle.ts` how brightly it may shine. `src/render/iris.ts` counts the flashes in the finished picture and dims it before there are too many. That is a safety net, not a reason to add more light. After changing lights, patterns or the camera, open `/dev/flash-check.html`. It must say "Nothing flashes too fast".
- Some people set their device to show less motion. Then nothing in the styles may go on for ever: next to an endless `animation`, give it an `opacity` to come to rest in. All style sheets share the names of their `@keyframes`.
- Lines thinner than about three pixels break up into dots. `uPixel` tells a shader how wide a pixel is: keep the line that wide, and fade it instead.
- Send directions along with the corners of a shape. Measured from one pixel to the next, with `dFdx`, they are too coarse out where the road ends.

## What test computers hide

After changing the picture or the sound, run `npm run dev` and open `/dev/phone-check.html`. It must say "No broken pixels", that the sound works, and that nothing is left behind: a booth runs all day, so whatever is made for a ride has to be thrown away after it, a rider's skeleton too. It rides every road: a new place or scene belongs in its list.

**Sound.** Devices play at different rates: test browsers at 44,100 samples a second, many phones and computers at 48,000. Echoes only work when they are made at `ctx.sampleRate`.

Keep it serious. No bleeps, chimes or slide whistles: a clean note sounds like a toy. Build effects from the gestures in `src/audio/foley.ts`. A phone's speaker plays almost nothing below 380 Hz, so a blow needs a `whump` as well as a `thud`. `/dev/listen.html` turns any sound, or a whole ride, into a recording to measure.

**Shaders.** Desktop graphics chips forgive these. iPhones draw black dots or bars.

- Never raise a number that could be below zero to a power, or normalize a zero-length direction.
- Clamp values that arrive from the vertex shader. They can overshoot at the edges.
- Take derivatives outside `if` blocks, and use `textureLod` inside them.
- Keep the brackets in `projectionMatrix * (viewMatrix * world)`. The roads are kilometres long, and without them things that lie close together flicker through each other.
- Do not add lights while the game runs. Every shader would rebuild, and phones would freeze.
