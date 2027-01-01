import { collectCompounds, fold, rankFields, titleKey, tokenize } from './search.js'

export const normalize = value => value.toLowerCase().replaceAll('×', 'x').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '')

const broadTags = new Set(['Milestone', 'Creator-Owned', 'Manga'])

export function catalog({ events, people, characters, publishers, series = [] }) {
  events = events.map(e => ({
    ...e,
    titles: []
  }))
  const picks = new Map()
  const names = new Map([...people, ...characters].map(item => [item.id, item.name]))
  const labels = new Map(publishers.map(p => [p.id, p.label]))
  const titles = new Map()
  const anthologies = new Set(['Four Color', 'Showcase', 'More Fun Comics', 'Marvel Graphic Novel'])
  const byId = new Map(events.map(e => [e.id, e]))
  const neighbors = new Map(events.map(e => [e, new Set()]))
  const compounds = new Map()
  function add(key, name, works, detail, extra = '') {
    if (!works.length) return
    collectCompounds(name, compounds)
    const terms = [name, detail, extra].filter(Boolean).join(' ')
    const folded = fold(name)
    const metadata = fold(terms)
    picks.set(key, {
      key, name, works, detail,
      label: normalize(name.replace(/^The /, '')),
      terms,
      folded,
      words: folded.split(/ +/).filter(Boolean),
      metadata,
      metaWords: metadata.split(/ +/).filter(Boolean),
      bare: titleKey(name)
    })
  }
  for (const e of events) {
    const next = byId.get(e.next)
    neighbors.get(e).add(next)
    neighbors.get(next).add(e)
    add('story:' + e.id, e.name, [e], e.issue + ' · ' + e.year, e.issue + ' ' + e.year + ' ' + (e.tags || []).join(' '))
  }
  if (series.length) {
    for (const item of series) {
      const works = item.works.map(id => byId.get(id)).filter(Boolean)
      if (works.length < 2) continue
      titles.set(item.key, { name: item.name, works })
      if (!anthologies.has(item.name)) {
        for (const e of works) e.titles.push(item.key)
      }
      add(item.key, item.name, works, labels.get(item.pub) + ' · ' + works.length + ' stories')
    }
  } else {
    for (const e of events) {
      for (const part of e.issue.split(' · ')) {
        if (!part.includes('#') || /^Annual #/.test(part)) continue
        const raw = part.split('#')[0].trim().replace(/ Vol\. \d+$/, '')
        const name = raw === 'ASM' ? 'The Amazing Spider-Man' : raw === 'Spec' ? 'The Spectacular Spider-Man' : raw
        const key = 'title:' + e.pub + ':' + normalize(name.replace(/^The /, ''))
        if (!anthologies.has(name)) e.titles.push(key)
        if (!titles.has(key)) titles.set(key, { name, works: [] })
        titles.get(key).works.push(e)
      }
    }
    for (const [key, { name, works }] of titles) {
      if (works.length > 1) add(key, name, works, labels.get(works[0].pub) + ' · ' + works.length + ' stories')
    }
  }
  for (const p of people) add('creator:' + p.id, p.name, events.filter(e => e.credits.includes(p.id)), p.role)
  for (const ch of characters) add('character:' + ch.id, ch.name, events.filter(e => e.characters.includes(ch.id)), ch.alias || labels.get(ch.pub), ch.alias)
  const tagWorks = new Map()
  for (const e of events) {
    for (const tag of e.tags || []) {
      if (!tagWorks.has(tag)) tagWorks.set(tag, [])
      tagWorks.get(tag).push(e)
    }
  }
  for (const [tag, works] of tagWorks) {
    add('tag:' + normalize(tag), tag, works, works.length + ' stories', tag)
  }

  function search(value, selected) {
    const tokens = tokenize(value, compounds)
    if (!tokens.length) return []
    return [...picks.values()].filter(p => !selected.includes(p)).map(p => {
      const ranked = rankFields(p.name, p.terms, tokens, {
        name: p.folded,
        words: p.words,
        metadata: p.metadata,
        metaWords: p.metaWords,
        bare: p.bare
      })
      return ranked ? { pick: p, score: ranked.score } : null
    }).filter(Boolean)
      .sort((a, b) => b.score - a.score || b.pick.works.length - a.pick.works.length || a.pick.name.localeCompare(b.pick.name))
      .map(item => item.pick)
  }

  function match(pick, candidate) {
    if (pick.works.includes(candidate)) {
      return { score: 18, reason: pick.key.startsWith('creator:') ? 'By ' + pick.name : pick.key.startsWith('character:') ? 'Features ' + pick.name : pick.key.startsWith('tag:') ? 'Tagged ' + pick.name : 'From ' + pick.name }
    }
    let best = { score: 0 }
    for (const e of pick.works) {
      const link = e.next === candidate.id ? e : candidate.next === e.id ? candidate : null
      const credits = e.credits.filter(id => candidate.credits.includes(id))
      const character = e.characters.find(id => candidate.characters.includes(id))
      const title = e.titles.find(key => candidate.titles.includes(key))
      const tag = (e.tags || []).find(name => !broadTags.has(name) && (candidate.tags || []).includes(name))
      const linkScore = link ? (pick.works.length === 1 ? 10 : 3) : 0
      const score = linkScore + Math.min(credits.length, 2) * 3 + (character ? 4 : title ? 3 : 0) + (tag ? 2 : 0)
      if (score <= best.score) continue
      const reason = link === e ? e.connection : credits.length
        ? 'Shares ' + credits.map(id => names.get(id)).join(' and ') + ' with ' + e.name
        : character ? 'Also features ' + names.get(character) : title ? 'Also in ' + titles.get(title).name
        : tag ? 'Also tagged ' + tag
        : 'Paired with ' + e.name + ' in the timeline'
      best = { score, reason }
    }
    if (!best.score) {
      for (const e of pick.works) {
        for (const via of neighbors.get(e)) {
          if (via && neighbors.get(candidate).has(via)) return { score: 1, reason: 'Linked to ' + e.name + ' through ' + via.name }
        }
      }
    }
    return best
  }

  function diversify(results, limit = 8) {
    const picked = []
    const later = []
    const seriesCount = new Map()
    for (const item of results) {
      const seriesKey = item.e.titles[0] || item.e.id
      if (picked.length < limit && (seriesCount.get(seriesKey) || 0) < 2) {
        picked.push(item)
        seriesCount.set(seriesKey, (seriesCount.get(seriesKey) || 0) + 1)
      } else {
        later.push(item)
      }
    }
    return [...picked, ...later]
  }

  function recommend(selected, outside = false) {
    const excluded = new Set(selected.filter(p => p.key.startsWith('story:')).map(p => p.works[0]))
    const pubs = new Set(selected.flatMap(p => p.works.map(e => e.pub)))
    const results = []
    for (const e of events) {
      if (excluded.has(e) || (outside && pubs.has(e.pub))) continue
      const matches = selected.map(p => match(p, e)).filter(m => m.score).sort((a, b) => b.score - a.score)
      if (!matches.length) continue
      const score = matches.reduce((sum, m) => sum + m.score, 0)
      results.push({ e, score, reasons: [...new Set(matches.map(m => m.reason))], publisher: labels.get(e.pub) })
    }
    return diversify(results.sort((a, b) => b.score - a.score || b.e.year - a.e.year))
  }

  function recommendShelves(selected, outside = false) {
    const all = recommend(selected, outside)
    const direct = reason => /^(Features |By |From |Tagged )/.test(reason)
    return {
      all,
      more: diversify(all.filter(item => item.reasons.some(direct))),
      similar: diversify(all.filter(item => !item.reasons.some(direct))),
      beyond: outside ? [] : recommend(selected, true).slice(0, 8)
    }
  }

  return { picks, search, recommend, recommendShelves }
}
