# Skyline Overdrive: game plan

**Pitch.** Get this heart to the hospital before it stops. Motorcycle combat on a highway above the clouds, through five areas, with a whole gang on your tail.

**References and what we take from each**

| Reference | What we take | What we leave |
|---|---|---|
| Classic motorcycle brawlers | Fighting side by side at speed, kicks, weapon pickups, traffic as a hazard | Names, art, characters, gore |
| Road combat journeys | Area after area, new places, tougher enemies, bikes and then cars and trucks | Upgrade shops, random maps |
| Arcade racers | Nitro, near misses, big jumps, a clear finish line | Long menus |

**Two ways to play**

- **Ride** is the story, The Heart: five areas, about seven minutes from the first to the last.
- **Quick race** is one road, eight riders and about 80 seconds. It is for a queue at an event.

**One rule above all others: playing comes first.** One sentence on the start screen, one tap, and the bike is moving. The story is told on the road, in lines short enough to read at full speed.

**Stack.** Browser (Three.js, React, TypeScript, Vite). Judges and booth staff open a link. No install, works on a phone, works offline once loaded.

## The story

You are Nine, the best rider of a gang called The Toll. Their boss, the Tollkeeper, is dying, and he paid to jump the line for a new heart. A doctor told you to take the box and not look inside. Halfway there, Doc tells you who it was meant for all along: Wren, the person you love. So the whole gang is after you, and the boss comes himself.

## Core loop

1. A wave turns up: ahead of you, behind you, or down from the rooftops.
2. Fight side by side: strike, kick, and hit them during their wind-up for a counter.
3. Use the road: the barrier, the edge, the traffic, and each other.
4. Every knockout charges the heart. Clear the road and get through the gate.

**Win.** Reach the hospital with the heart still beating. **Lose.** The battery runs flat. That area starts again, a little kinder each time. The areas before it stay won.

| The battery | |
|---|---|
| Always | It runs down, a little faster in each area up to the fourth |
| Knockouts, power cells on the road, and a cleared wave | Charge it |
| A crash | Costs a part of it |
| Nearly flat | The box turns from gold to red, the heart beats faster, and Doc calls for help |

## Controls

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Steer | A / D or arrows | Left stick | Drag left thumb |
| Strike | Space or J | X / Square | Strike button |
| Kick | K or E | A / Cross | Kick button |
| Nitro | W, Up or Shift | Right trigger | Nitro button |
| Brake | S or Down | Left trigger | Drag left thumb down |

## The five areas

| Area | The place | Who is waiting | New here |
|---|---|---|---|
| 1. Golden Mile | Low sun, towers above the clouds, a glass hall | Runners and Bruisers. Then Salt and Pepper, who used to ride with you. Then four at once | Knockouts charge the heart |
| 2. Thunderhead | Fog, rain, lightning, and a bridge with its middle gone | Fuses with mines, the first Crusher, and Flare | A car. When its lights flash, brake or boost |
| 3. Rustworks | A steel mill: fire, slag, and rivers of melted steel | Mauls with hammers, Links with chains, a Hauler, and Anvil, who built your bike | Barrels roll at you. Swing to send them back |
| 4. Neon Quarter | Narrow streets, shops, and your face on a wanted poster | Razors from the rooftops, two Crushers, and Vesper, who wants your place | Blades block. Kick to break through |
| 5. First Light | Snowy mountains, a giant white bridge, sunrise | Everyone who is left, and the Tollkeeper in his truck | Smash his four glowing tanks |

## Who is after you

| | What they do | What beats them |
|---|---|---|
| Runner, Bruiser | Ride up beside you and swing | A kick into something hard |
| Fuse | Drops mines in your lane | Ride round them, then catch up |
| Link | A chain, with a long reach | Get close, or strike first |
| Maul | Charges with a hammer | Swerve at the last second |
| Razor | Blocks light swings | A kick, a counter or a heavy weapon |
| Crusher (car) | Flashes its lights and swings across the road | Brake or boost, and it hits the wall or a friend |
| Hauler (truck) | Rolls barrels off the back | Swing in time, and they roll back |
| The Tollkeeper (rig) | Ploughs, rams, and gets angry at half his tanks | Go in, smash a tank, get out |

## The quick race

| Distance | Stretch | Light | Who you meet |
|---|---|---|---|
| 0 to 1,300 m | Golden Mile | Low sun over a sea of clouds | Moth and Grit, brawlers. Then Salt and Pepper, twins who flank you |
| 1,300 to 1,950 m | The Atrium | Road runs through a glass tower | Anvil, a heavy who rams. Dodge and he hits the wall |
| 1,950 to 3,050 m | Thunderhead | Dive into the cloud: fog, rain, lightning, a broken bridge to jump | Flare, who drops mines |
| 3,050 to 4,600 m | Afterdark | Stars, moon, neon, city glow under the clouds | Vesper, the leader. Two phases |

A knockout refills health and nitro. You never get thrown out: a wreck costs time and places, so every fan gets a full run. Cross the gate in first place to win.

## Art direction

- Colour tells the story: coral and gold, slate, furnace orange, neon on deep indigo, then a clean pink sunrise.
- One strong silhouette per screen: sun, storm, chimneys, signs, the white bridge.
- The heart is always in the picture. You see it beat on the back of the bike.
- Everything is original and made in code: bikes, trucks, riders, places, skies, sound and music.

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
  - every knockout starts one, it ends by itself in about two seconds (three for a leader, less for one of many), and the view is back behind the player;
  - nothing can hurt the player while the camera is away, and the bike steers round traffic by itself;
  - the camera never ends up inside a wall, the road or a vehicle.
- **Share card.** ✓ The quick race ends with a poster of your rider, time and tag. *Done when*
  - it shows this run's own numbers, on a wide screen and on a phone;
  - it can be saved or shared from a phone, and still be seen where saving is not possible.

## Visual pass

Rachel's note after the second playtest: make it look more like a big-studio game.

- **Hero bike.** ✓ Sculpted in Blender, with race graphics, made-up sponsors and glossy paint.
- **Riders.** ✓ Sculpted race leathers, armour and gloves, and a different helmet for every rival.
- **Skies.** ✓ Clouds painted ahead of time by working out how light passes through them. *Done when* each stretch has its own sky, reflections match it, and phones lose no speed.
- **Light and mist.** ✓ *Done when* shaded sides look cool instead of brown, and no rider or road gets lost in the dark.
- **Road, towers and tunnel.** ✓ *Done when* close-ups of all three hold up on a big screen.

## The Heart: the story ride

Rachel's idea: go through levels, not one race. Beat the bad guys, ride into a tougher area, change the scenery, and tell a cool story. Rachel picked The Heart from a short list.

- **Waves and areas.** ✓ *Done when*
  - a wave comes early once the road is clear, and nobody waits long with nothing to do;
  - the robot rider, at full skill, wins every area, and a beginner always gets through the first one;
  - the quick race still plays out exactly as it did before.
- **Cars and trucks.** ✓ Crusher, Hauler and the Tollkeeper's rig, sculpted in Blender. *Done when* each one can be beaten in a way no bike can, and each warns you before it hits.
- **Five places.** ✓ *Done when* each has its own road, skyline and light, and no two could be mixed up in a small picture.
- **The heart.** ✓ A glowing box on the bike. *Done when* you can tell how the heart is doing without reading a number.
- **The ending.** ✓ Doctors at the hospital doors, and a sunset ride with Wren. *Done when* it is told in pictures, and one tap leads back to the start.

Rachel's note after the first try: the intro must be way quicker, with far fewer words.

- **Quick start.** ✓ *Done when*
  - the start screen says one short sentence, and one tap starts the ride;
  - the first enemy is there within seconds, and each area opens with one sentence;
  - the ride starts before everything has loaded, and the rest arrives on the way.

## Not in this version

Upgrades between areas, choosing your rider, online scores, multiplayer. Pitch them first, build them only if agreed.
