# SkyHack

One home for all of Rachel's hackathon projects. Each project has its own folder, its own checks and its own website.

| Project | Play it | What it is | Hackathon |
|---|---|---|---|
| [Skyline Overdrive](apps/skyline-overdrive) | [skyline-overdrive.vercel.app](https://skyline-overdrive.vercel.app) | Motorcycle combat on a highway above the clouds. Get a heart to the hospital while a gang tries to take it back. | Cloud9 x JetBrains "Sky's The Limit" 2026, Category 3: Event Mini Game |

![Skyline Overdrive: a rider from behind, with a glowing heart in the box on the bike. A paper ticket hangs from it](apps/skyline-overdrive/public/preview.jpg)

## Run a project

```bash
git clone https://github.com/rachel-nocode/SkyHack.git
cd SkyHack/apps/skyline-overdrive
npm install
npm run dev
```

You need [Node](https://nodejs.org) 22.12 or newer.

## How this repo stays healthy

- **Every project stands alone.** Projects share no code and no packages. Changing one can't break another, and any folder still works if you copy it out.
- **Every change gets checked.** GitHub runs `npm run check` in every project, on every pull request. New projects are found automatically.
- **Every website updates itself.** Each project is its own Vercel site. A site rebuilds when `main` changes.
- **Every entry gets frozen.** A tag marks the exact version the judges saw, so later work never changes it.

## Add a project

1. Make a folder in `apps/` with a `package.json`, a `package-lock.json`, a `README.md` and a `LICENSE`.
2. Give it these commands: `dev` to work on it, `build` to make the website, and `check` to test everything.
3. In Vercel, choose **Add New → Project**, pick this repo, and set **Root Directory** to the new folder.
4. Add a row to the table at the top, with the new address.

## Send a project to a hackathon

1. Merge everything, then open the live website and try it once.
2. Freeze it: `git tag skyline-overdrive-cloud9-2026 && git push origin skyline-overdrive-cloud9-2026`
3. Send the judges the website, this repo and the video.

AI coding tools should read [AGENTS.md](AGENTS.md) before they change anything.

## Licence

MIT. See [LICENSE](LICENSE).
