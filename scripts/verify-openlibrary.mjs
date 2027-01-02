#!/usr/bin/env node
// Verifies Open Library work IDs for stories in content/atlas.json.
// Usage:
//   node scripts/verify-openlibrary.mjs          # verify all stories and update atlas.json
//   node scripts/verify-openlibrary.mjs --missing # only verify stories without openlibrary set
//   node scripts/verify-openlibrary.mjs --dry-run # report matches without modifying atlas.json

import fs from "node:fs";
import path from "node:path";

const ATLAS_PATH = path.resolve("content/atlas.json");
const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");
const ONLY_MISSING = args.has("--missing");
const CONCURRENCY = 6;

const STOP_WORDS = new Set([
  "the", "a", "an", "of", "and", "in", "on", "at", "to", "for", "by", "from",
  "with", "vol", "volume", "book", "edition", "omnibus", "deluxe", "hardcover",
  "paperback", "tpb", "hc", "compendium", "complete", "collection", "collected",
  "classic", "archives", "chronicles", "masterworks", "epic", "new", "printing",
  "part", "issue", "issues", "comics", "comic", "presents", "special", "annual",
  "giant", "size", "walt", "disneys", "disney", "marvel", "dc", "presents"
]);

function stripDiacritics(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function norm(s) {
  return stripDiacritics(String(s || ""))
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function significantTokens(s) {
  return norm(s)
    .split(" ")
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));
}

function cleanEditionTitle(title) {
  return title
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(vol\.?|volume|book|tpb|hc)\s*\d+\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function seriesFromIssue(issue) {
  return String(issue || "")
    .replace(/#.*$/, "")
    .replace(/\bvol\.?\s*\d+.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseCreator(name) {
  const n = norm(name);
  const parts = n.split(" ").filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) {
    return { full: n, single: true, first: parts[0], last: parts[0] };
  }
  const suffixes = new Set(["jr", "sr", "ii", "iii", "iv"]);
  const filtered = parts.filter((p) => !suffixes.has(p));
  const last = filtered[filtered.length - 1] || parts[parts.length - 1];
  const first = filtered[0] || parts[0];
  return { full: n, single: false, first, last };
}

function authorMatchesCreator(docAuthor, creator) {
  if (!creator) return false;
  const a = norm(docAuthor);
  if (!a) return false;
  const tokens = a.split(" ").filter(Boolean);
  if (creator.single) {
    return tokens.includes(creator.first) || a === creator.full;
  }
  if (!tokens.includes(creator.last)) return false;
  // Require first name or first initial match in another token
  const otherTokens = tokens.filter((t) => t !== creator.last);
  if (otherTokens.length === 0) return false;
  return otherTokens.some(
    (t) =>
      t === creator.first ||
      (t.length === 1 && t === creator.first[0]) ||
      (creator.first.length === 1 && t[0] === creator.first) ||
      (creator.first.length >= 3 && t.startsWith(creator.first.slice(0, 3)))
  );
}

function hasCreatorMatch(doc, creators) {
  const authors = doc.author_name || [];
  if (authors.length === 0) return false;
  for (const author of authors) {
    for (const c of creators) {
      if (authorMatchesCreator(author, c)) return true;
    }
  }
  return false;
}

function isMostlyLatin(s) {
  const letters = String(s || "").replace(/[^A-Za-z\u00C0-\u024F\u0400-\uFFFF]/g, "");
  if (!letters) return false;
  const latin = letters.replace(/[^A-Za-z\u00C0-\u024F]/g, "");
  return latin.length / letters.length >= 0.7;
}

function tokenOverlapScore(target, docTitle) {
  const tNorm = norm(target);
  const dNorm = norm(docTitle);
  if (!tNorm || !dNorm) return 0;
  if (dNorm === tNorm) return 100;

  const tTokens = significantTokens(target);
  const dTokens = new Set(significantTokens(docTitle));
  if (tTokens.length === 0) {
    // Fallback for titles made entirely of short/stop words (e.g. "V", "X", "Saga")
    const rawT = tNorm.split(" ").filter(Boolean);
    const rawD = new Set(dNorm.split(" ").filter(Boolean));
    const hits = rawT.filter((w) => rawD.has(w)).length;
    return hits === rawT.length ? 70 : 0;
  }

  let matched = 0;
  for (const tok of tTokens) {
    if (dTokens.has(tok)) {
      matched++;
    } else if (tok.length >= 4 && [...dTokens].some((dt) => dt.startsWith(tok) || tok.startsWith(dt))) {
      matched += 0.8;
    }
  }
  const ratio = matched / tTokens.length;
  if (tTokens.length === 1) {
    if (ratio < 1) return 0;
    // Exact single-token title or substring match
    if (dNorm.startsWith(tNorm) || dNorm.includes(tNorm)) return 85;
    return 60;
  }
  if (ratio < 0.75) return 0;
  let score = Math.round(ratio * 80);
  if (dNorm.includes(tNorm)) score += 15;
  return score;
}

function scoreDoc(doc, event, creators, editions) {
  if (!doc.key || !/^\/works\/OL\d+W$/.test(doc.key)) return -1;
  if (!doc.title || !isMostlyLatin(doc.title)) return -1;
  if (!hasCreatorMatch(doc, creators)) return -1;

  // Reject works published long before the story existed (prevents matching unrelated earlier books)
  if (doc.first_publish_year && doc.first_publish_year < event.year - 2) {
    return -1;
  }

  let bestTitleScore = tokenOverlapScore(event.name, doc.title);

  for (const ed of editions) {
    const edScore = Math.max(
      tokenOverlapScore(ed.title, doc.title),
      tokenOverlapScore(cleanEditionTitle(ed.title), doc.title)
    );
    if (edScore > bestTitleScore) bestTitleScore = edScore;
  }

  // Also check "series + name" when issue has a distinct series name
  const series = seriesFromIssue(event.issue);
  if (series && norm(series) !== norm(event.name)) {
    const comboScore = tokenOverlapScore(`${series} ${event.name}`, doc.title);
    if (comboScore > bestTitleScore) bestTitleScore = comboScore;
  }

  if (bestTitleScore < 60) return -1;

  // Penalize overly long / anthology-sounding titles unless they match an edition title closely
  const edBonus = Math.min(20, Math.log2((doc.edition_count || 1) + 1) * 4);
  return bestTitleScore + edBonus;
}

async function searchOL(query, attempt = 0) {
  const url =
    "https://openlibrary.org/search.json?limit=10&fields=key,title,author_name,first_publish_year,edition_count&q=" +
    encodeURIComponent(query);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "comicstories.org/1.0 (https://www.comicstories.org)" },
      signal: AbortSignal.timeout(15000),
    });
    if (res.status === 429 || res.status >= 500) {
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        return searchOL(query, attempt + 1);
      }
      return [];
    }
    if (!res.ok) return [];
    const data = await res.json();
    return data.docs || [];
  } catch {
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      return searchOL(query, attempt + 1);
    }
    return [];
  }
}

async function findBestWork(event, peopleMap, editionsByStory) {
  const editions = editionsByStory.get(event.id) || [];
  const creatorNames = [];
  for (const cid of event.credits || []) {
    const p = peopleMap.get(cid);
    if (p) creatorNames.push(p.name);
  }
  for (const ed of editions) {
    for (const part of String(ed.author || "").split(/[,;&]/)) {
      const trimmed = part.trim();
      if (trimmed) creatorNames.push(trimmed);
    }
  }
  const creators = creatorNames.map(parseCreator).filter(Boolean);
  if (creators.length === 0) return null;

  const primaryAuthor = peopleMap.get((event.credits || [])[0])?.name || creatorNames[0];
  const queries = [];
  const seenQ = new Set();
  const addQ = (q) => {
    const clean = q.replace(/\s+/g, " ").trim();
    if (clean && !seenQ.has(clean.toLowerCase())) {
      seenQ.add(clean.toLowerCase());
      queries.push(clean);
    }
  };

  if (editions.length > 0) {
    addQ(`${cleanEditionTitle(editions[0].title)} ${creators[0].last}`);
  }
  addQ(`${event.name} ${primaryAuthor}`);
  const series = seriesFromIssue(event.issue);
  if (series && norm(series) !== norm(event.name)) {
    addQ(`${series} ${event.name} ${creators[0].last}`);
  }

  let best = null;
  for (const q of queries) {
    const docs = await searchOL(q);
    for (const doc of docs) {
      const score = scoreDoc(doc, event, creators, editions);
      if (score > 0 && (!best || score > best.score)) {
        best = {
          workId: doc.key.replace(/^\/works\//, ""),
          title: doc.title,
          author: (doc.author_name || [])[0] || "",
          year: doc.first_publish_year || null,
          score,
        };
      }
    }
    // Early exit on a strong match
    if (best && best.score >= 85) break;
  }
  return best;
}

async function main() {
  const raw = fs.readFileSync(ATLAS_PATH, "utf8");
  const atlas = JSON.parse(raw);
  const peopleMap = new Map(atlas.people.map((p) => [p.id, p]));
  const editionsByStory = new Map();
  for (const ed of atlas.editions || []) {
    for (const sid of ed.stories || []) {
      if (!editionsByStory.has(sid)) editionsByStory.set(sid, []);
      editionsByStory.get(sid).push(ed);
    }
  }

  const targets = ONLY_MISSING
    ? atlas.events.filter((e) => !e.openlibrary)
    : atlas.events;

  let done = 0;
  let matched = 0;
  const results = new Map();
  const queue = [...targets];

  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length > 0) {
      const event = queue.shift();
      const hit = await findBestWork(event, peopleMap, editionsByStory);
      if (hit) {
        matched++;
        results.set(event.id, hit);
      } else {
        results.set(event.id, null);
      }
      done++;
      if (done % 50 === 0 || done === targets.length) {
        process.stderr.write(`Verified ${done}/${targets.length} (${matched} matched)\n`);
      }
    }
  });

  await Promise.all(workers);

  // Sample output for spot-checking
  const sampleMatched = [...results.entries()].filter(([, v]) => v).slice(0, 20);
  const sampleMissed = [...results.entries()].filter(([, v]) => !v).slice(0, 20);
  console.log(`\nSummary: ${matched}/${targets.length} stories matched on Open Library.`);
  console.log("\nSample matches:");
  for (const [id, hit] of sampleMatched) {
    const e = atlas.events.find((x) => x.id === id);
    console.log(`  [OK] ${id} ("${e.name}") -> ${hit.workId} "${hit.title}" (${hit.author}, ${hit.year || "?"}) score=${hit.score.toFixed(1)}`);
  }
  console.log("\nSample omitted (no strict match):");
  for (const [id] of sampleMissed) {
    const e = atlas.events.find((x) => x.id === id);
    console.log(`  [--] ${id} ("${e.name}" / "${e.issue}")`);
  }

  if (!DRY_RUN) {
    for (const event of atlas.events) {
      if (!results.has(event.id)) continue;
      const hit = results.get(event.id);
      if (hit) {
        event.openlibrary = hit.workId;
      } else {
        delete event.openlibrary;
      }
    }
    fs.writeFileSync(ATLAS_PATH, JSON.stringify(atlas, null, 2) + "\n");
    console.log(`\nUpdated ${ATLAS_PATH}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
