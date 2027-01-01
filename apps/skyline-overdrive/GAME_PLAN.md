# Skyline Overdrive: game plan

**Pitch.** Get this heart to the hospital before it stops. Motorcycle combat on a highway above the clouds, through five areas, with a whole gang on your tail.

**References and what we take from each**

| Reference | What we take | What we leave |
|---|---|---|
| Classic motorcycle brawlers | Fighting side by side at speed, kicks, weapon pickups, traffic as a hazard | Names, art, characters, gore |
| Road combat journeys | Area after area, new places, tougher enemies, bikes and then cars and trucks, one new power after each area | Shops, money, random maps |
| Arcade racers | Nitro, near misses, big jumps, a clear finish line | Long menus |

**Two ways to play**

- **Ride** is the story, The Heart: five areas, about seven minutes from the first to the last.
- **Quick race** is one road, eight riders and about 80 seconds, against the ghost of the best ride of the day. It is for a queue at an event.

**One rule above all others: playing comes first.** One sentence on the start screen, one tap, and the bike is moving. From there to the hospital there is nothing else to press. The story is told on the road, in lines short enough to read at full speed.

**Stack.** Browser (Three.js, React, TypeScript, Vite). Judges and booth staff open a link. No install, works on a phone, works offline once loaded.

## The story

You are Nine, the best rider of a gang called The Toll. Their boss, the Tollkeeper, is dying, and he paid to jump the line for a new heart. A doctor told you to take the box and not look inside. Halfway there, Doc tells you who it was meant for all along: Wren, the person you love. So the whole gang is after you, and the boss comes himself.

## Core loop

1. A wave turns up: ahead of you, behind you, or down from the rooftops.
2. Fight side by side: strike, kick, and hit them during their wind-up for a counter.
3. Use the road: the barrier, the edge, the traffic, and each other.
4. Every knockout charges the heart. Clear the road and get through the gate.
5. The gate slams, a cloud rolls over you, and you come out on the next road. Your weapon, nitro, ring and points come along, and the heart is full again.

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
| Overdrive | Q or F | Either bumper | Flame button |
| Brake | S or Down | Left trigger | Drag left thumb down |
| Pause | Esc or P | Start | The button at the top. It works with every finger on the glass, at any moment of a ride |

## The five areas

| Area | The place | Who is waiting | New here |
|---|---|---|---|
| 1. Golden Mile | Low sun, towers above the clouds, a glass hall | Runners and Bruisers. Then Salt and Pepper, who used to ride with you. Then four at once | Knockouts charge the heart |
| 2. Thunderhead | Fog, rain, lightning, and a bridge with its middle gone | Bombers with mines, the first Crusher, and Flare | A car. When its lights flash, brake or boost |
| 3. Rustworks | A steel mill: fire, slag, and rivers of melted steel | Mauls with hammers, Links with chains, a Hauler, and Anvil, who built your bike | Barrels roll at you. Swing to send them back |
| 4. Neon Quarter | Narrow streets, shops, and your face on a wanted poster | Razors from the rooftops, two Crushers, and Vesper, who wants your place | Blades block. Kick to break through |
| 5. First Light | Snowy mountains, a giant white bridge, sunrise | Everyone who is left, and the Tollkeeper in his truck | Smash his four glowing tanks |

## Who is after you

| | What they do | What beats them |
|---|---|---|
| Runner, Bruiser | Ride up beside you and swing | A kick into something hard |
| Bomber | Drops mines in your lane | Ride round them, then catch up |
| Link | A chain, with a long reach | Get close, or strike first |
| Maul | Charges with a hammer | Swerve at the last second |
| Razor | Blocks light swings | A kick, a counter or a heavy weapon |
| Crusher (car) | Flashes its lights and swings across the road | Brake or boost, and it hits the wall or a friend |
| Hauler (truck) | Rolls barrels off the back | Swing in time, and they roll back |
| The Tollkeeper (rig) | Ploughs, rams, and rolls barrels. He gets angry at half his tanks, and then they come two at a time | Go in, smash a tank, get out. One good swing sends both barrels back |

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
6. **Release check.** ✓ No clipping, no stuck states, no errors in a full run on desktop and phone sizes, and nothing big that flashes more than three times in a second.

## Added after the first playtest

Rachel played the first version and picked these two from a list of three.

- **Takedown camera.** ✓ When a rival goes down, time slows and the view swings out to follow the crash. *Done when*
  - every knockout starts one, it ends by itself in about two seconds (three for a leader, less for one of many), and the view is back behind the player;
  - nothing can hurt the player while the camera is away, and the bike steers round traffic by itself;
  - the camera never ends up inside a wall, the road or a vehicle, and never loses the rider behind one.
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
- **Traffic.** ✓ Five sculpted vehicles in place of boxes on wheels. *Done when* they can be told apart by their lights alone, and phones lose no speed.
- **The hospital.** ✓ A hall with daylight worked out in Blender, a floor that mirrors it, and four people who watch you roll in. *Done when* the last picture of the story is the best one.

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

Rachel's notes after playing it on December 30: let the areas run into each other, make the last wave slightly harder, and look at the glitch when a wave starts.

- **One long road.** ✓ *Done when*
  - one tap at the start is enough to reach the hospital, and a lost area needs one more;
  - the next road is there within three seconds of a gate, and the song changes on the beat;
  - you can see the weather of the next area before you get to its gate;
  - nobody can see one road being swapped for the other, on a phone or a computer.
- **A harder last wave.** ✓ *Done when* the boss hits more often, robot riders of every skill win a little less often on their first try, and nearly all of them make it on their second.
- **Waves that start cleanly.** ✓ *Done when* no wave turns up during a takedown, there is a moment to breathe before it, no name is on the screen twice, and no words run into each other on any phone, tablet or computer.

## The big three

Rachel picked all three from a list on December 29. Each one is playable before the next one starts.

### 1. Overdrive ✓

Fight with style, or get the crowd to cheer, and a ring fills up. Press it, and for four bars of music the world slows down while you don't. Every hit is huge, it lands on both sides, and cars fly out of your way.

Press it again and the fire goes out. What is left waits for the next fight, even behind the next gate. Lighting it again costs one beat of music, or switching it on and off all the time would win every race.

*Done when*

- you can tell that it is ready, on, or nearly over with the sound off, and also with the picture off;
- one key, one button or one thumb sets it off, and a new player is shown how in a few words;
- the road, the traffic and every wind-up can still be read while it is on;
- robot riders use it, and every area is still as hard as it was;
- it can be put out and lit again at any time, and nothing of it is lost at a gate, in a knockout scene or during a pause;
- robot riders who save it do about as well as those who don't, and those who only play with the button win nothing by it;
- cheering at the crowd screen fills the ring, and nothing the microphone hears is kept or sent anywhere.

### 2. The champion's ghost ✓

In the quick race, the best rider of the day rides along, made of light. After your race there is a code to scan, and a friend races your ghost on their own phone. The whole ride is inside the link, so it needs no server.

*Done when*

- the ghost is always where the champion was at that moment, to within a metre;
- a phone camera can read the code from the results screen, and one tap starts the race;
- an old or broken link still opens the game, and the race is as good as ever;
- the link holds the ride and its three-letter tag, and nothing else about anyone.

### 3. A new power at every gate ✓

Three big signs light up in every gate but the last, one over each third of the road. Ride under one of them, and it is yours all the way to the hospital. Nobody has to stop, and there is no button.

| Way through | What can wait there |
|---|---|
| Left: hit harder | **Long arm**, hit them from further away. **Live wire**, hits jump to the next rider. **Steel boots**, one kick sends them flying. |
| Middle: ride harder | **Battering ram**, nitro smashes whatever is ahead. **Wheel spikes**, bumping into them hurts them. **Quick fuse**, the flame fills twice as fast. |
| Right: live longer | **Second chance**, your first crash does not count. **Dynamo**, every hit charges the heart. **Magnet**, everything close by flies to you. |

The gang gets a little tougher with every power, or the last area would be a walk in the park.

*Done when*

- picking one takes no button and no stop;
- you can read the three signs on a phone long before you get to them, and always tell which one you are about to get;
- you can see, hear and feel each one in the very next fight, and it is explained in six words or fewer;
- robot riders reach the hospital with any mix of them, and no single one makes the last area easy;
- they stay with you when an area starts again, and they are gone when the story does;
- the quick race has none of them, so that everybody at a booth gets the same ride.

## Not in this version

Choosing your rider, online scores, multiplayer. Pitch them first, build them only if agreed.
