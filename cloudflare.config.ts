import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "comicstories",
    compatibilityDate: "2026-12-01",
    workersDev: true,
    domains: ["comicstories.org", "www.comicstories.org"],
    assets: { notFoundHandling: "404-page" },
  },
});
