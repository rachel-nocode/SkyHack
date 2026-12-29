# Skyline Overdrive: game plan

**Pitch.** Motorcycle combat on a highway above the clouds. Ride from sunset into a thunderstorm and out into the night. Knock seven rivals off the skyline before the finish gate.

**References and what we take from each**

| Reference | What we take | What we leave |
|---|---|---|
| Classic motorcycle brawlers | Fighting side by side at speed, kicks, weapon pickups, traffic as a hazard | Names, art, characters, gore |
| Arcade racers | Nitro, near misses, big jumps, a clear finish line | Long menus, upgrades |

**Size.** One polished level, about 80 seconds a run. It is a booth game: a stranger must get it in five seconds and want another go.

**Stack.** Browser (Three.js, React, TypeScript, Vite). Judges and booth staff open a link. No install, works on a phone, works offline once loaded.

## Core loop

1. Catch the next rival (nitro, drafting, near misses fill nitro).
2. Fight side by side: strike, kick, and hit them during their wind-up for a counter.
3. Use the road: kick them into the barrier, over the edge, or into traffic.
4. A knockout refills health and nitro. Move up a place. Repeat until the gate.

**Win.** Cross the gate in first place. **Lose.** You never get kicked out: a wreck costs time and places, so every fan gets a full run.

## Controls

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Steer | A / D or arrows | Left stick | Drag left thumb |
| Strike | Space or J | X / Square | Strike button |
| Kick | K or E | A / Cross | Kick button |
| Nitro | W, Up or Shift | Right trigger | Nitro button |
| Brake | S or Down | Left trigger | Drag left thumb down |

## The run

| Distance | Stretch | Light | Who you meet |
|---|---|---|---|
| 0 to 1,300 m | Golden Mile | Low sun over a sea of clouds | Moth and Grit, brawlers. Then Salt and Pepper, twins who flank you |
| 1,300 to 1,950 m | The Atrium | Road runs through a glass tower | Anvil, a heavy who rams. Dodge and he hits the wall |
| 1,950 to 3,050 m | Thunderhead | Dive into the cloud: fog, rain, lightning, a broken bridge to jump | Flare, who drops mines |
| 3,050 to 4,600 m | Afterdark | Stars, moon, neon, city glow under the clouds | Vesper, the leader. Two phases |

## Art direction

- Colour tells the story: coral and gold, then slate, then deep indigo with signal cyan.
- One strong silhouette per screen: sun, tower, storm, moon.
- Everything is original and made in code: bikes, riders, city, sky, sound and music.

## Milestones and "done when"

A ✓ means built and checked.

1. **Rules.** ✓ Race, fighting, rivals and traffic run without graphics. *Done when* automated riders of three skill levels finish hundreds of races with sane times and places.
2. **World.** ✓ Road, clouds, sky, city, storm, night. *Done when* every stretch has a screenshot worth sharing.
3. **Riders.** ✓ Bikes and jointed riders that steer, swing, kick, get hit and fall. *Done when* hands hold the bars and weapons, and knockouts tumble believably.
4. **Feel.** ✓ Camera, impact, particles, sound, music, touch and gamepad. *Done when* a hit reads with the sound off, and with the picture off.
5. **Booth.** ✓ Start screen, results, name tag, leaderboard display. *Done when* two runs back to back need no staff.
6. **Release check.** ✓ No clipping, no stuck states, no errors in a full run on desktop and phone sizes.

## Added after the first playtest

Rachel played the first version and picked these two from a list of three.

- **Takedown camera.** ✓ When a rival goes down, time slows and the view swings out to follow the crash. *Done when*
  - every knockout starts one, it ends by itself in about two seconds (three for the leader), and the view is back behind the player;
  - nothing can hurt the player while the camera is away, and the bike steers round traffic by itself;
  - the camera never ends up inside a wall, the road or a vehicle.
- **Share card.** ✓ The finish makes a poster with your rider, time and tag. *Done when*
  - it shows this run's own numbers, on a wide screen and on a phone;
  - it can be saved or shared from a phone, and still be seen where saving is not possible.

## Visual pass

Rachel's note after the second playtest: make it look more like a big-studio game.

- **Hero bike.** ✓ Sculpted in Blender, with race graphics, made-up sponsors and glossy paint.
- **Riders.** ✓ Sculpted race leathers, armour and gloves, and a different helmet for every rival.
- **Skies.** ✓ Clouds painted ahead of time by working out how light passes through them. *Done when* each stretch has its own sky, reflections match it, and phones lose no speed.
- **Light and mist.** ✓ *Done when* shaded sides look cool instead of brown, and no rider or road gets lost in the dark.
- **Road, towers and tunnel.** ✓ *Done when* close-ups of all three hold up on a big screen.

## Not in this version

Upgrades, multiple tracks, online scores, multiplayer. Pitch them first, build them only if agreed.
