# Comic Stories

An interactive Golden Age timeline of DC, Timely (Marvel), and Dell’s Disney comics, 1938–1952, at [www.comicstories.org](https://www.comicstories.org). Explore connected stories and creators, or visit the library for later American comics and Japanese manga. [Read on Cloudflare](https://comicstories.spidercamxneo.workers.dev/).

## Local development

Install [mise](https://mise.jdx.dev/) and [Blood](https://blood-lang.org/) 0.0.24. The mise configuration adds ~/.blood/bin to PATH. In this directory, review mise.toml and run:

```sh
mise trust
mise install
mise run setup
mise run check
mise run dev
```

Open http://127.0.0.1:8080/ (requires Python 3). Run `mise run build` in another terminal after editing and refresh. The build replaces dist/.

## Extending the timeline

Edit content/atlas.mjs to add creators and milestones. Include a cover year, selected collaborators, a source, a related story ID and a note explaining the connection. Add the matching issue thumbnail in assets/issues and credit its source on the About page. These are trusted repository inputs.

src/atlas.mjs builds the timeline, indexes, story and creator fragments. Blood renders each route into the shared layout, generates the library essays and combines search entries. Run `mise run check` to verify links and reciprocal credits.

pnpm manages the Cloudflare CLI and self-hosted fonts. prepare.mjs copies the assets, fonts and licenses into dist/ before Blood renders the pages. The reader needs JavaScript only for filtering and search.

## Deployment

Pushes to `master` automatically run `.github/workflows/deploy.yml`, which checks, builds, and deploys Workers Static Assets to Cloudflare (requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets).

To deploy manually from `master`, authenticate with the Cloudflare CLI using `pnpm exec cf auth login` if needed, then run `mise run deploy`.
