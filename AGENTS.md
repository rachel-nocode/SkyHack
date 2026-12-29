# Rules for AI tools working in this repo

This repo holds one folder per hackathon project, in `apps/`. Read [README.md](README.md) first, then the README and `AGENTS.md` of the project you are changing.

- **Stay inside one project.** Projects share nothing: no code, no packages, no settings. Any folder in `apps/` must keep working if someone copies it out.
- **Prove it works.** Run `npm run check` in the project's folder before you call anything done. GitHub runs the same command on every pull request.
- **Never push to `main`.** Work on a branch and open a pull request. The live websites are built from `main`.
- **Never move a submission tag.** It marks exactly what the judges saw.
- **Keep it original.** No brands, characters, music, pictures or models that belong to someone else.
- **Never commit secrets.** Keys and passwords go in the website's settings, not in the repo.
- **Tell the truth in write-ups.** Only say a tool was used if it was.
