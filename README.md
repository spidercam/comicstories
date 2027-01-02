# Comic Stories

An interactive Golden, Silver, Bronze and Modern Age timeline of DC, Marvel, Timely, Dell’s Disney, Image, Dark Horse, Top Cow, CrossGen, independent comics, and Japanese manga, 1938 to the present, at [www.comicstories.org](https://www.comicstories.org). Start with [The Golden Age](https://www.comicstories.org/golden-age/), [Superman](https://www.comicstories.org/stories/superman/), or [Jerry Siegel](https://www.comicstories.org/creators/siegel/). Explore connected stories and creators. [Read on Cloudflare](https://comicstories.spidercamxneo.workers.dev/).

## Local development

Install [mise](https://mise.jdx.dev/) and [Blood](https://blood-lang.org/) 0.0.30. The mise configuration adds ~/.blood/bin to PATH. In this directory, review mise.toml and run:

```sh
mise trust
mise install
mise run setup
mise run check
mise run dev
```

Open http://127.0.0.1:4306/ (served directly by Blood; set `PORT` to override). Run `mise run build` in another terminal after editing and refresh. The build replaces dist/.

## Extending the timeline

Edit `content/atlas.json` to add creators and milestones. Include a cover year (the original Japanese serialization start for manga), selected collaborators, tags, a source, a related story ID and a note explaining the connection (plus optional `cover` and `role_overrides` fields when an issue shares a cover or needs per-issue role labels). For each new creator, add a square portrait at `assets/portraits/<creator-id>.webp` with room for a circular crop. Add the matching issue thumbnail in `assets/issues` and credit its source on the About page. These are trusted repository inputs.

Blood (`src/main.blood` and `src/atlas.blood`) copies assets and fonts into `dist/`, validates `content/atlas.json`, renders every route into the shared layout (including the timeline, story, series, publisher, tag, character and creator pages, saved stories, support, about, and search pages, 404 page, search index, `connections.json`, and `sitemap.xml`). `mise run covers` records each issue thumbnail’s intrinsic size. Run `mise run check` to confirm Blood 0.0.30, then run `blood check`, `blood lint`, `blood test`, build the site, and verify links and reciprocal credits.

pnpm manages the Cloudflare CLI and self-hosted fonts. The reader needs JavaScript only for filtering, inspection, search, Discover, and the saved-story list.

## Reading links

Under “Where to read”, story pages show the source, a direct Open Library work link when a verified `openlibrary` work ID (`OL...W`) is recorded on the story, and any matching Amazon editions. Run `node scripts/verify-openlibrary.mjs --missing` after adding stories to check Open Library for verified title-and-creator matches; unmatched stories omit the Open Library link. Add each edition once to `editions` in `content/atlas.json`. List the applicable story IDs in `stories`, then supply `title`, `author`, `publisher`, `format` and `amazon_asin`. Verify the US product identifier against the publisher’s Amazon link or vendor record for that format. Leave unmatched stories out. The build generates direct product URLs using the tracking ID in `render_editions` in `src/atlas.blood`, and writes the same edition records into `connections.json` for Discover and Saved. `dist/feed.xml` lists the 40 most recent catalog stories.

## Discover

Readers can combine up to five favorites at `/discover/`. Story, character, creator, and series pages prefill the editable list. Selecting **Find comics like these** generates recommendations. Shared results links restore the submitted list and publisher filter. Rankings run in the browser against the generated `connections.json`.

`assets/recommendations.js` groups numbered titles by publisher and name across volumes. Only titles with multiple entries have a separate title choice. A selected creator, character, or title favors its own works, while selected stories are excluded. Each favorite contributes its strongest match through editorial links, credits, characters, or titles. A connection through one intermediate story is a fallback. General atlas tags are excluded from ranking because several are inconsistent, but readers can still browse those tags from story pages.

Series pages collect numbered titles and continuing runs that already have more than one catalog story. Publisher pages gather each collection’s stories, characters, and creators. Saved stories and recently viewed pages stay in the browser.

ShadowHawk, Head Lopper, and The Ultimates (2024) credit Jim Valentino, Andrew MacLean, and Deniz Camp in the atlas. Run `mise run check` to rebuild the site and check every favorite against the generated data.

## Deployment

Pushes to `master` automatically run `.github/workflows/deploy.yml`, which checks, builds, and deploys Workers Static Assets to Cloudflare (requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets).

To deploy manually from `master`, authenticate with the Cloudflare CLI using `pnpm exec cf auth login` if needed, then run `mise run deploy`.
