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

Edit `content/atlas.json` to add creators and milestones. Include a cover year, selected collaborators, a source, a related story ID and a note explaining the connection. For each new creator, add a square portrait at `assets/portraits/<creator-id>.webp` with room for a circular crop. Add the matching issue thumbnail in `assets/issues` and credit its source on the About page. These are trusted repository inputs.

Blood (`src/main.blood` and `src/atlas.blood`) copies assets and fonts into `dist/`, validates `content/atlas.json`, renders every route into the shared layout (including the timeline, story and creator pages, library essays, 404 page, search index, `connections.json`, and `sitemap.xml`). Run `mise run check` to run `blood check`, `blood lint`, `blood test`, build the site, and verify links and reciprocal credits.

pnpm manages the Cloudflare CLI and self-hosted fonts. The reader needs JavaScript only for filtering, inspection, and search.

## Deployment

Pushes to `master` automatically run `.github/workflows/deploy.yml`, which checks, builds, and deploys Workers Static Assets to Cloudflare (requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets).

To deploy manually from `master`, authenticate with the Cloudflare CLI using `pnpm exec cf auth login` if needed, then run `mise run deploy`.
