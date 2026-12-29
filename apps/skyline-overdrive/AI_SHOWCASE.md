# How Skyline Overdrive was made with AI

Rachel directed. AI built. This page says who did what, what went wrong, and how it was caught.

**Entry:** Cloud9 x JetBrains "Sky's The Limit" hackathon 2026, Category 3: Event Mini Game, and the AI workflow bonus prize.

## Who did what

- **Rachel** chose the idea, the look and what to build next. Rachel also played it on a phone, found the worst bug, and picked features from a short list. Anything not picked was not built.
- **Claude Code**, with the Opus 5.6 model, wrote the game and its tests. It sculpted the bikes and riders with Blender scripts, painted the skies with a small program, and made every sound in code.
- **Codex** reviewed the pull request and found two real bugs.
- **JetBrains tools:** see [the JetBrains step](#the-jetbrains-step).

## How we worked

1. **Say what should feel better.** Not how to code it. "These lines look like a bug" is a perfect request.
2. **Write "done when" first.** Each part in [GAME_PLAN.md](GAME_PLAN.md) has a short list that proves it works.
3. **Let the tests ride.** The rules know nothing about graphics, so the tests can ride 90 whole races in a few seconds, from beginner to expert. If a change makes the game unfair, they show it.
4. **Then look at it.** A test can't tell you that a crash feels good. So every round was also checked in pictures, at phone and computer size.

## Four bugs worth telling

### The black lines only a phone could see

On Rachel's phone, the headlights drew black dashes inside a white glare. The test computer drew them perfectly.

The cause was one sum. At the edge of each beam, the code raised a number just below zero to a power. That sum has no answer. Computers quietly make one up. A phone says "not a number" and draws black, and the glow around it spreads white.

The pickups, the nitro and the lamps used the same kind of sum. All of them are fixed. Now a [phone check](dev/phone-check.ts) makes a computer as strict as a phone, rides the whole road twice and counts broken pixels. With the old bug put back, it finds trouble in 269 of 344 pictures. Without it, none.

### The city built inside out

Every tower wall faced inwards, so the sun lit the wrong side. Nothing crashed and no test failed. The city only looked flat. Close-up pictures gave it away.

### The game that went silent outside the test computer

Devices don't all play sound at the same speed. The test browser played 44,100 samples a second. Many phones and computers play 48,000, and an echo made for one speed is refused by the other.

So on those devices the sound crashed as it started. The crash happened inside the key press, which took the whole keyboard down with it. Every test passed, because the test browser was the one place it worked. Claude found it while making the sound for our video at 48,000.

Echoes now match the device, and a sound problem can never stop a key press again. Tests cover both.

### The rider who came 0th

The score board kept the best 100 rides of the day. Anyone below that was told they came "0th". Codex spotted it by reading the code. Every ride is kept now, and a test checks it.

## What we'd tell the next team

- Give the AI a way to check itself. One good test beats a page of instructions.
- Look at the picture, not only at the tests.
- Test where people will play. Our two worst bugs could not happen on the test computer.

## The JetBrains step

> Not done yet. Rachel fills this in afterwards, and nothing goes here that didn't happen.

| | |
|---|---|
| Tool and version | |
| The job | |
| What I asked for, in my own words | |
| What the agent got right first time | |
| What I sent back, and why | |
| How I tested it | |
| Pictures | |

## Check it yourself

```bash
npm install
npm run check
```

That runs the code style, the tests with their 90 races, the types and a full build. For the phone check, run `npm run dev` and open `/dev/phone-check.html`.
