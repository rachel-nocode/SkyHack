# How HeartBrawl was made with AI

Rachel directed. AI built. This page says who did what, what went wrong, and how it was caught.

**Entry:** Cloud9 x JetBrains "Sky's The Limit" hackathon 2026, Category 3: Event Mini Game, and the AI workflow bonus prize.

The game was called Skyline Overdrive until January 2, 2027, so the pictures of WebStorm still show that name.

## Who did what

- **Rachel** chose the idea, the look and what to build next. Rachel also played it on a phone, found the worst bug, and picked features from a short list. Anything not picked was not built.
- **Claude Code**, with the Opus 5.6 model, wrote the game and its tests. It sculpted the bikes, riders, vehicles and hospital staff with Blender scripts, painted the skies with a small program, and made every sound in code.
- **WebStorm** is where two of the three biggest features were built, with Claude working inside the editor. [The JetBrains step](#the-jetbrains-step) shows how.
- **Codex** reviewed the pull request and found two real bugs.

## How we worked

1. **Say what should feel better.** Not how to code it. "These lines look like a bug" is a perfect request.
2. **Write "done when" first.** Each part in [GAME_PLAN.md](GAME_PLAN.md) has a short list that proves it works.
3. **Let the tests ride.** The rules know nothing about graphics, so the tests can take 150 whole rides in a few seconds, from beginner to expert. If a change makes the game unfair, they show it.
4. **Then look at it.** A test can't tell you that a crash feels good. So every round was also checked in pictures, at phone and computer size.

## The JetBrains step

Rachel picked the three biggest changes to how the game plays from a list on December 29. Two of them were built inside WebStorm: Overdrive, where the world slows down and you don't, and the champion's ghost, the best rider of the day made of light. The third, a new power at every gate, was written in Claude's own workspace, and so was the new look. WebStorm's green Run button then put both through every check.

![WebStorm on Rachel's Mac Studio. On the left the rules of Overdrive, on the right the game with a rider on fire, and below 421 passed tests](docs/webstorm-runs-the-game.jpg)

*January 1. Claude asked for the mouse, Rachel allowed it, and Claude started the game and the tests from WebStorm's run menu. Then Rachel opened the game beside its code. On the right a rider is in Overdrive, and on the left are the rules for exactly that. Below, all 421 tests have just passed.*

![WebStorm with the rules of the race open. The word Move is marked in red. Below, a table of robot riders, and 15 passed tests](docs/webstorm-finds-a-mistake.jpg)

*Overdrive's first evening. Nobody had told this file what a `Move` is, so WebStorm marks it in red. Below are the race tests its Run button had run just before, with robot riders of three skills.*

| | |
|---|---|
| Tool | WebStorm 2026.3.2 on Rachel's two Macs. On the MacBook its built-in MCP server was switched on, which lets Claude work inside the editor |
| What Rachel asked for | "You can drive JetBrains as you see fit to really get this game to be a AAA game" |
| Overdrive, all of it | The rules, the look, the sound, the ring, the flame button for phones, and the crowd that fills the ring by cheering |
| The ghost, all of it | The rules, the rider made of light, rides that fit into a link, square codes to scan, dares, and new results and crowd screens |
| How much that is | 23 new files, and changes in more than seventy others |
| What WebStorm did | It checked the files as they changed, and its green Run button ran the tests: 13 for Overdrive, 15 for the race, 27 for the ghost |
| What it caught first | The race used a type it had never been given. WebStorm underlined it within a minute, before any test had run on it |
| The new look and the powers | On January 1 one press of the same button ran every check on them, on Rachel's other Mac: code style, 421 tests, types and a full build. All of it passed |
| Who holds the keys | WebStorm asks a person before an AI may start a program. We left that switched on |
| What happened outside it | The numbers were found first, in a throwaway copy: Overdrive's with about 1,500 robot rides, and how small and how exact a ghost can be. Pictures, sound levels, phone checks and the reading of codes happened on a second computer |

![A box from WebStorm: an AI wants to run Play. The buttons say Deny and Allow](docs/webstorm-asks-first.jpg)

*An AI wants to start the game, and WebStorm asks a person first. The box that would stop the questions stayed empty.*

### How the ghost went through it

![WebStorm with the tests for the square codes open. On the right, a list of nine test runs from one evening and the next morning, all passed](docs/webstorm-runs-the-tests.jpg)

*The tests for the square codes. On the right are the runs that passed, from one evening to the next morning.*

| December 30, New York time | What happened |
|---|---|
| 1:14 AM | The rules go into WebStorm. The ghost has to stay within a metre of the real ride, and 8 of 8 tests say it does |
| 1:21 AM | A whole ride fits into a link. But 2 of 6 tests fail: computers know a zero and a minus zero, and the link mixed them up |
| 1:25 AM | Fixed in WebStorm. 6 of 6 |
| 10:05 AM | The first pictures. The ghost faded away whenever it came near, so the closest fights were against nobody. No test had noticed. Now it stays |
| 10:11 AM | The page had squeezed the big code on the crowd's screen until its squares were blurred. Now each one is four sharp dots wide, and a code reader finds it in a picture of the whole screen |
| 10:25 AM | The phone check, it turned out, had been riding without the ghost. Now it takes the ghost along |

## From one message to a whole story, in one day

The game was one good race. Then Rachel asked for more: areas that get tougher, waves of bad guys, new scenery, cars, and a cool story to tie it together.

| December 29, New York time | What happened |
|---|---|
| 11:30 AM | Rachel sends the idea. Claude answers with a few stories to choose from |
| 11:47 AM | Rachel picks The Heart |
| 1:38 PM | Rachel has played it. All five areas work, with plain shapes standing in for the car, the trucks and three of the places. The verdict: "The intro needs to be way quicker. Too many words." |
| 2:19 PM | The start is one sentence and one tap. The first enemy is there in seconds |
| 4:28 PM | The steel mill, the neon streets, the sunrise bridge, the trucks, the beating heart and the ending are all in |

Two things made that possible:

- **Rules first, looks later.** An area is a short list: a road, its waves and who is in them. A robot rider played each list hundreds of times to find out if it was hard but fair, before anyone drew a chimney.
- **Play it while it is ugly.** The note about the words came three hours before the art was done. Later, it would have cost much more.

The robot also showed where it was dull. In the first area, an everyday rider spent 27 seconds alone, most of them right before the gate. So now a last wave of four turns up there.

## Four notes, one evening

On December 30, Rachel played the live game and sent four short messages. This is what became of them.

| The note | What it took |
|---|---|
| "The last wave needs to be slightly harder" | "Slightly" is a number. Robot riders of four skills took on the boss, 250 rides each. More helpers for him made it *easier*, because every knockout charges the heart. So his truck learned to roll two barrels at once. An everyday rider now wins 72 first tries in 100 instead of 79, and 99 second tries |
| "There was a slight glitch in between the waves starting" | Claude filmed every start of a wave, picture by picture, at phone and computer size. A new wave could begin in the middle of a knockout scene, so now it waits for the scene to end, and a test makes sure it does. The other faults only showed on phones, most of all with Safari's address bar on screen: the boss's name stood there twice, and words landed on top of his health bar and of your own armour. A script then measured 16 screen sizes, from a small phone to a computer, until no words touched each other |
| "It would be cool if you didn't have to start the levels and they just progressed into each other" | A gate slams, a cloud rolls over, and the next road is there two and a half seconds later. The game swaps the roads while nobody can see it. The song changes on the beat, and the storm is in the sky before you reach it |
| "Some of the sound effects are a little silly. Can we make them more serious?" | Claude can't listen, so it measured. About 25 of the 80 sounds were clean notes, chimes and slides, the stuff of toys. A small slide whistle played after every knockout. Now they are steel, latches, tyres, gas and air, and hardly a clean note is left. Phones were half of the problem: their speakers can't play a deep thud, so only the chimes came through. Every sound now has weight where a phone can play it. The engine changed too, because nearly half of it was one long whine. A test keeps that from coming back |

Rachel's MacBook was not connected that evening, so all four were made in Claude's own workspace and not in WebStorm.

## One sentence, two surprises

On December 31, Rachel wrote from a phone: "We need a way to pause and I want to turn off the fire if I need to save it."

- **There already was a pause button.** It only worked with no other finger on the glass, because a phone makes no click while a second finger is down. In this game a second finger is nearly always down. Every test had tapped with one. Now a test steers with the left thumb, holds nitro with the right one, and pauses with a third finger. It does so in every moment of a ride, up to the cloud between two areas.
- **Saving the fire sounded easy.** One tap puts it out, and the next one lights what is left. Then robot riders switched it on and off as fast as they could, and won 69 of 100 races instead of 39. So lighting it again now costs one beat of music. With that price, the trick wins 40 races in 100, and riding normally wins 45.

## "It looks too similar to games made with AI"

Rachel wrote that about the start screen on December 30, and asked for "maybe different placement, font, and vibe".

Claude first listed what gave it away. A big slanted title on the left. Two slanted buttons under it. A row of keys, small links along the bottom, a purple sunset, and a dark fade so the words could be read. It was a website with a motorcycle behind it.

Two things had to stay: one sentence about the heart, and one tap to ride. Everything else was open.

| December 31, New York time | What happened |
|---|---|
| 3:45 PM | Three looks that have nothing in common, all drawn with the real game: the name built as towers, the name as a patch on a biker's back, and a heart in a box |
| 5:18 PM | Rachel picks the heart, with one tap |
| 6:14 PM | It can be played. The world is cold and stands still, and only the heart beats. A paper tag hangs from the box. Tear off its red end, the colours rush back, and you are riding, all in one take |
| 7:14 PM | The same paper is everywhere: the pause screen, the results, the poster, the crowd's screen and the words during a ride |

What we kept from that day: ask for three ideas that share nothing. Three versions of one idea only tell you which shade you like.

## Nine powers, and none of them a must

Every gate offers three powers. Riding through one picks it, with no button and no stop.

Nine powers are easy to think up and hard to keep fair. So every one has a test, and robot riders took them to the hospital in many different mixes. Two rules came out of that:

- **The gang answers.** With every power you pick, the gang takes 9% more hits and the heart runs down 7% faster. Without that, the last area was a walk in the park.
- **No best one.** If the robots win much more often with one power than with the others, it is too strong, and gets weaker until they don't.

## Eleven bugs worth telling

### The black lines only a phone could see

On Rachel's phone, the headlights drew black dashes inside a white glare. The test computer drew them perfectly.

The cause was one sum. At the edge of each beam, the code raised a number just below zero to a power. That sum has no answer. Computers quietly make one up. A phone says "not a number" and draws black, and the glow around it spreads white.

The pickups, the nitro and the lamps used the same kind of sum. All of them are fixed. Now a [phone check](dev/phone-check.ts) makes a computer as strict as a phone, takes a ride and counts broken pixels. With the old bug put back, it found trouble in 269 of 344 pictures. Without it, none.

### The check that only knew the old road

Then the story came, and the heart on the bike got its glow. That glow used the very same kind of sum. The phone check should have shouted, but it only ever rode the old road, and there is no heart on it.

So the check now rides every road and the last scene. That is how the black dots around the heart came out, before anybody saw them on a phone.

Later, Codex pointed at one more sum like it, in the chimney fire. We could not make that one show, but it made us ask what else the check might miss. Computers also tidy a bad number away when it meets a limit. The check no longer lets them, and right away it found single dark dots on the edges of bikes and riders. Those are gone too.

### The film that raced down the road

A film of the game plays behind the start screen. When starting a ride became one tap, the camera there began to make its cuts one picture too early. The rider only then jumped to the next clip, and the camera flew after them, up to 1,853 metres.

Every test passed, and Claude had looked at pictures of that screen without catching the moment. Codex found it by reading the code. Claude measured it, fixed it and measured again: never more than 7 metres. Now a test makes sure the camera cuts to a rider who turns up somewhere else.

### The city built inside out

Every tower wall faced inwards, so the sun lit the wrong side. Nothing crashed and no test failed. The city only looked flat. Close-up pictures gave it away.

### The game that went silent outside the test computer

Devices don't all play sound at the same speed. The test browser played 44,100 samples a second. Many phones and computers play 48,000, and an echo made for one speed is refused by the other.

So on those devices the sound crashed as it started. The crash happened inside the key press, which took the whole keyboard down with it. Every test passed, because the test browser was the one place it worked. Claude found it while making the sound for our video at 48,000.

Echoes now match the device, and a sound problem can never stop a key press again. Tests cover both.

### The rider who came 0th

The score board kept the best 100 rides of the day. Anyone below that was told they came "0th". Codex spotted it by reading the code. Every ride is kept now, and a test checks it.

### The neon that flickered from far away

A sign of light hangs a hand's width in front of a wall. From close by it was fine. From far away, bits of it came and went.

To know what is in front, a graphics card turns every point into a distance, with three numbers multiplied together. The order should not matter, but computers round after every step, so it does, a little. The wall did the sum in one order and the sign in the other. Far away, that little was more than a hand's width. Now everything in the game does it in the same order.

### The slow motion that stuttered

A takedown plays in slow motion. All tests passed, and nobody had noticed a fault in it. Then Claude made the film for this entry and looked at a fall one picture at a time. Some pictures were sharp, and the ones next to them were streaked.

Falling riders moved in steps of 1/120 of a second. At full speed nobody can see that. At a tenth of it, that is twelve steps a second, and the camera follows the rider, so the whole world jumped along. Now a fall glides from one step to the next, and still ends in the same place. Three tests keep it that way.

### The lights that flashed too fast

The film showed one more thing. The arrows on the ramps flashed about five times a second under the wheels. Anything big that flashes more than three times in a second can harm people with epilepsy, and this game is made for a screen in a crowded hall.

Now they melt into a faint glow at speed, and there is a [flash check](dev/flash-check.ts) that rides every road and measures the light in each quarter of the picture. One of its riders presses every button as fast as it can, because that is what happens at a booth. It found seven more that nobody had seen:

- Before a truck swings, the road next to it turns red, and that red blinked five times a second. Now it grows steadily until the truck comes.
- Smashed vans spun past the camera with their headlights on. Now the lights go out.
- Before overdrive ended, the sky flickered on every beat, and the whole picture flashed white at the end. Now it changes only twice, and softly.
- Riding through an explosion lit up the whole screen. Now fire thins out around the camera.
- In slow motion, the fire behind the bike grew and shrank five times a second, right in front of the camera. Now it burns steadily.
- On a wet road at night, the moon went on and off between the puddles that raced past. Now they run together into one long, steady shine.
- A white flash, an explosion, a bolt of lightning and a row of hits could all come within one second. Now they share [one small rule](src/render/dazzle.ts): a light that would be one too many shines less.

Every one of these changes also made the picture easier to read.

But each of them was for one light, and the rider who presses everything kept finding new mixes. So now the picture [counts its own flashes](src/render/iris.ts) while you play. When there have been enough for one second, it dims a little until that second is over, like the iris of an eye. A test light that blinks seven times a second comes out as three.

### The truck that hid the rider

The rider who presses everything found one more thing. In some pictures of the last fight there was no rider, only the back of a truck.

So Claude asked that question on sixty rides, sixty times a second: is there anything big between the camera and the rider? In the last fight there was, for up to eight seconds. The boss's truck could also stick to the back wheel for 26 seconds and push the player along.

The boss measured from the middle of his truck to the middle of the bike, and his truck is almost fifteen metres long. He also had a favourite side, even with a wall there. Now he measures from his nose, pulls out to the side with room, and the camera stays on the rider's side of the truck. Nobody is hidden for longer than a blink any more, and the fight is as hard as before: the same robots win it as often.

### The riders who never went home

A booth runs all day. So Claude let robots ride again and again in one open page, and counted what was still there after each ride. Every ride left ten tiny pictures in the graphics card's memory: the bones of everybody who had ridden along. The films behind the start screen did the same, every few seconds.

One ride does no harm, and no test would ever notice. A day at a booth would leave tens of thousands. Now riders take everything with them when they leave, and the phone check looks for anything that stays behind.

## What we'd tell the next team

- Give the AI a way to check itself. One good test beats a page of instructions.
- Let the editor look over the AI's shoulder. Ours marked a mistake within a minute, before any test had run on it.
- Look at the picture, not only at the tests.
- Let one robot play badly. Ours found what the good ones never could.
- When the game grows, grow the checks too. A check only protects what it looks at.
- Let people play the ugly version. The best notes come early.
- Test where people will play. Our two worst bugs could not happen on the test computer.

## Check it yourself

```bash
npm install
npm run check
```

That runs the code style, the tests with their 150 whole rides, the types and a full build. For the phone check, run `npm run dev` and open `/dev/phone-check.html`. The flash check is at `/dev/flash-check.html`.

Claude's workspace has no graphics card, so its checks draw every picture the slow way. On January 1 the phone check also ran on a Mac with an M1 Ultra chip, at the best quality. It looked at 435 pictures from three whole rides, and no pixel was broken. A picture took about 6 thousandths of a second. Smooth needs less than 17.
