export const normalize = value => value.toLowerCase().replaceAll('×', 'x').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '')

export function catalog({ events, people, characters, publishers }) {
  // These records attribute the work to a different creator in the story text.
  // Omit the disputed credits until the atlas includes the actual creators.
  const disputed = { shadowhawk: 'larsen', headlopper: 'mignola', ultimates24: 'hickman' }
  events = events.map(e => ({
    ...e,
    credits: e.credits.filter(id => disputed[e.id] !== id),
    characters: e.id === 'capmarvel12' ? [] : e.characters,
    titles: []
  }))
  const picks = new Map()
  const names = new Map([...people, ...characters].map(item => [item.id, item.name]))
  const labels = new Map(publishers.map(p => [p.id, p.label]))
  const titles = new Map()
  // An anthology title can be selected explicitly, but its stories needn't be alike.
  const anthologies = new Set(['Four Color', 'Showcase', 'More Fun Comics', 'Marvel Graphic Novel'])
  const byId = new Map(events.map(e => [e.id, e]))
  const neighbors = new Map(events.map(e => [e, new Set()]))
  function add(key, name, works, detail, extra = '') {
    if (!works.length) return
    picks.set(key, { key, name, works, detail, label: normalize(name.replace(/^The /, '')), search: normalize(name + ' ' + extra) })
  }
  for (const e of events) {
    const next = byId.get(e.next)
    neighbors.get(e).add(next)
    neighbors.get(next).add(e)
    add('story:' + e.id, e.name, [e], e.issue + ' · ' + e.year, e.issue + ' ' + e.year)
    // Group numbered titles across volumes, keeping different publishers separate.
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
  for (const p of people) add('creator:' + p.id, p.name, events.filter(e => e.credits.includes(p.id)), p.role)
  for (const ch of characters) add('character:' + ch.id, ch.name, events.filter(e => e.characters.includes(ch.id)), ch.alias || labels.get(ch.pub), ch.alias)

  function search(value, selected) {
    const q = normalize(value)
    if (!q) return []
    const rank = p => p.label === q ? 0 : p.label.startsWith(q) ? 1 : p.label.includes(q) ? 2 : 3
    return [...picks.values()].filter(p => p.search.includes(q) && !selected.includes(p))
      .sort((a,b) => rank(a) - rank(b) || b.works.length - a.works.length || a.name.localeCompare(b.name))
  }

  // Use only the strongest path per favorite so a long run doesn't drown out a single story.
  function match(pick, candidate) {
    if (pick.works.includes(candidate)) {
      return { score: 18, reason: pick.key.startsWith('creator:') ? 'By ' + pick.name : pick.key.startsWith('character:') ? 'Features ' + pick.name : 'From ' + pick.name }
    }
    let best = { score: 0 }
    for (const e of pick.works) {
      const link = e.next === candidate.id ? e : candidate.next === e.id ? candidate : null
      const credits = e.credits.filter(id => candidate.credits.includes(id))
      const character = e.characters.find(id => candidate.characters.includes(id))
      const title = e.titles.find(key => candidate.titles.includes(key))
      const score = (link ? 10 : 0) + Math.min(credits.length, 2) * 3 + (character ? 4 : title ? 3 : 0)
      if (score <= best.score) continue
      const reason = link === e ? e.connection : credits.length
        ? 'Shares ' + credits.map(id => names.get(id)).join(' and ') + ' with ' + e.name
        : character ? 'Also features ' + names.get(character) : title ? 'Also in ' + titles.get(title).name
        : 'Paired with ' + e.name + ' in the timeline'
      best = { score, reason }
    }
    if (!best.score) {
      for (const e of pick.works) {
        for (const via of neighbors.get(e)) {
          if (neighbors.get(candidate).has(via)) return { score: 1, reason: 'Linked to ' + e.name + ' through ' + via.name }
        }
      }
    }
    return best
  }

  function recommend(selected, outside = false) {
    const excluded = new Set(selected.filter(p => p.key.startsWith('story:')).map(p => p.works[0]))
    const pubs = new Set(selected.flatMap(p => p.works.map(e => e.pub)))
    const results = []
    for (const e of events) {
      if (excluded.has(e) || (outside && pubs.has(e.pub))) continue
      const matches = selected.map(p => match(p, e)).filter(m => m.score).sort((a,b) => b.score - a.score)
      if (!matches.length) continue
      const score = matches.reduce((sum, m) => sum + m.score, 0)
      results.push({ e, score, reasons: [...new Set(matches.map(m => m.reason))], publisher: labels.get(e.pub) })
    }
    return results.sort((a,b) => b.score - a.score || b.e.year - a.e.year)
  }
  return { picks, search, recommend }
}
