# SKYLINE OVERDRIVE

60-second AAA 3D motorcycle combat sprint for **Category 3: Event Mini Game** of the Cloud9 x JetBrains: Sky's The Limit Hackathon 2026.

Fans jump on a booth PC or tablet, carve a rain-slicked dusk highway, nitro past traffic, and KO rival bikers from P8 to P1. A second monitor shows a live offline leaderboard with no Wi-Fi required.

All bikes, cars, highway pieces, textures, sky, and sound are original and generated in-engine. Audio is synthesized with the Web Audio API.

## Install and run

```bash
npm install && npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

The player view is the default URL. The spectator board is the same app with `?view=leaderboard`.

## Controls

- **A / D** or **Left / Right**: steer and lean. Mouse-X and touch-drag also steer.
- **W / Up / Shift** or **right-click**: nitro boost.
- **Space / Left-click**: strike the nearest rival in range. **J / K** force left/right strikes.
- **S / Down**: brake / drift.

## Booth dual-monitor setup

1. Connect the event PC to two displays and extend the desktop (do not mirror).
2. Open the player view fullscreen on monitor 1.
3. Click **Open Booth Display**, or open `?view=leaderboard` on monitor 2.
4. Fullscreen the spectator window. The **NOW PLAYING** ticker shows position, speed, KOs, and score.
5. Sound toggle is on the start screen.
6. After each run, the fan enters a 3-character tag. **NEXT PLAYER** (or `R`) resets the sprint for the next person.

No network is required after the page is loaded. Daily scores persist in `localStorage`.

### Booth operator controls

On the spectator display:

- Click the subtle **OPS** corner button, or press `Shift+O`.
- **Reset Daily Board** restores the five sample booth scores after confirmation.
- **Export Scores CSV** downloads the current daily board.

## Rendering breakdown

SKYLINE OVERDRIVE implements twelve AAA 3D techniques in Three.js / WebGL2:

1. **Procedural noise** — Simplex/fBM textures for wet asphalt, carbon, paint, concrete, and terrain.
2. **Normal maps** — Tangent-space maps for road grain, cracks, tire ruts, carbon weave, and concrete seams.
3. **Roughness maps** — Puddles and painted fairings stay glossy; rubber and barriers stay rough.
4. **Ambient occlusion** — AO maps plus contact-shadow planes under bikes, cars, and roadside props.
5. **HDRI dusk sky** — Procedural equirectangular sky converted with `PMREMGenerator` for IBL.
6. **Soft shadows** — `PCFShadowMap` sunset key light with long contact shadows.
7. **Planar reflection** — Wet-road `Reflector` pass blended over the asphalt.
8. **Translucent glow** — Horizon haze, neon barriers, and taillight/headlight halos.
9. **Particles** — Rain, tire spray, combat sparks, and cyan nitro embers.
10. **Volumetric light** — Additive headlight cones and gantry god-ray shafts.
11. **Motion blur** — Speed/nitro radial blur, FOV kick, and edge speed-lines.
12. **Color grade + bloom** — `EffectComposer`, `UnrealBloomPass`, ACES tone mapping, teal/warm grade, vignette.

## Methodology Write-up

Category 3 asks for an Event Mini Game that works in a live booth: instant pickup, short rounds, spectator energy, and reliable all-day operation.

SKYLINE OVERDRIVE solves that brief in four ways:

1. **Zero tutorial loop.** One PLAY button, a 60-second P8→P1 sprint, then rank, tag, and Next Player.
2. **Addictive combat racing.** Lean steering, nitro risk/reward, telegraphed rival swings, parry KOs, near-miss charges, and crash recovery keep a booth run intense without becoming frustrating.
3. **Booth operations.** Dual-monitor `BroadcastChannel` plus `storage` fallback, daily `localStorage` scores, CSV export, and confirmed reset.
4. **Original AAA presentation.** Three.js WebGL2, procedural assets, synthesized audio, DPR capping, pooled highway chunks, and clean disposal on reset.

## Tech

- Vite, React, TypeScript, Three.js
- WebGL2 renderer with post-processing
- Web Audio API synthesized SFX
- `localStorage` daily board
- `BroadcastChannel` live booth sync
