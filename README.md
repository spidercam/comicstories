# Comic Stories

An illustrated history of comics at [comicstories.org](https://comicstories.org). The first issue pairs American superhero comics and Japanese manga, from Superman to Moto Hagio. [Read on Cloudflare](https://comicstories.spidercamxneo.workers.dev/).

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

## Publishing a story

1. Add a trusted HTML fragment under content/ with citations and a matching WebP in assets/. Illustrations in this issue are AI-generated, not archival reproductions.
2. Add a Story in chronological order in src/main.blood. Blood renders the article and the home, timeline, creator and search entries. The templates accept trusted repository content only.
3. Run `mise run check` for Blood checks, lint, the release build and internal link checks. Review the article, sources and artwork before publishing.

pnpm manages the Cloudflare CLI and self-hosted fonts. prepare.mjs copies the assets, fonts and licenses into dist/ before Blood renders the pages. The reader needs JavaScript only for filtering and search.

## Deployment

Pushes to `master` automatically run `.github/workflows/deploy.yml`, which checks, builds, and deploys Workers Static Assets to Cloudflare (requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets).

To deploy manually from `master`, authenticate with the Cloudflare CLI using `pnpm exec cf auth login` if needed, then run `mise run deploy`.
