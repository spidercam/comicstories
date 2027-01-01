import { collectCompounds, fold, foldTitle, rankFields, textMatches, tokenize } from './search.js'

const modal = document.querySelector("#lookup")
const input = modal.querySelector('input')
const results = modal.querySelector('#results')
// Keep quick-search buttons and messages outside the listbox.
const searchHelp = document.createElement('div')
searchHelp.id = 'search-help'
results.before(searchHelp)
const count = modal.querySelector('#search-count')
let activeIndex = -1

const eraLabel = era => era[0].toUpperCase() + era.slice(1) + ' Age'

const tabs = [...modal.querySelectorAll('.search-tabs button')]
const clearSearch = modal.querySelector('#clear-search')
const searchAll = modal.querySelector('#search-all')
const pageSearch = document.querySelector('#page-search')
const pageResults = document.querySelector('#page-results')
const pageHelp = document.querySelector('#page-search-help')
const pageCount = document.querySelector('#page-search-count')
const pageTabs = [...document.querySelectorAll('.page-tabs button')]
const quick = ['Superman', 'Batman', 'Spider-Man', 'Hulk', 'Wolverine', 'Scrooge McDuck', 'Invincible', 'Goku', '1986', 'Image']
const recentKey = 'comicstories.recent'
let entries, loading = false, category = 'all', items = []
let recent = []
try {
  recent = JSON.parse(localStorage.getItem(recentKey)).filter(q => typeof q === 'string').slice(0, 5)
} catch {}

function element(tag, text, className) {
  const node = document.createElement(tag)
  node.textContent = text
  if (className) node.className = className
  return node
}

function saveRecent(values) {
  recent = values
  try { localStorage.setItem(recentKey, JSON.stringify(values)) } catch {}
}
results.addEventListener('click', event => {
  if (!event.target.closest('a')) return
  const q = input.value.trim()
  saveRecent([q, ...recent.filter(value => value.toLowerCase() !== q.toLowerCase())].slice(0, 5))
})

function suggestions(label, values) {
  const title = element('h2', label)
  const chips = element('div', '', 'suggestions')
  if (values === recent) {
    const clear = element('button', 'Clear history')
    clear.onclick = () => {
      saveRecent([])
      input.focus()
      renderSearch()
    }
    title.append(clear)
  }
  for (const value of values) {
    const chip = element('button', value)
    chip.onclick = () => {
      input.value = value
      input.focus()
      renderSearch()
    }
    chips.append(chip)
  }
  searchHelp.append(title, chips)
}

const compounds = new Map()
function indexEntry(link) {
  const {kind, img, pub, era, format} = link.dataset
  const title = link.firstChild.textContent.trim()
  const details = link.querySelector('small').textContent.split(' · ')
  const badges = [pub === 'Dell' ? 'Disney' : pub, era && eraLabel(era), format === 'run' && 'Story run'].filter(Boolean)
  const name = fold(title)
  collectCompounds(title, compounds)
  return {link, kind, img, title, name, details, badges, words: name.split(/ +/),
    metadata: fold([...details, ...badges].join(' '))}
}

function indexHit(hit) {
  const link = document.createElement('a')
  link.href = hit.href
  link.dataset.kind = hit.kind
  link.dataset.img = hit.img
  if (hit.pub) link.dataset.pub = hit.pub
  if (hit.era) link.dataset.era = hit.era
  if (hit.format) link.dataset.format = hit.format
  link.append(hit.title + ' ', Object.assign(document.createElement('small'), {textContent: hit.details}))
  return indexEntry(link)
}

async function loadSearchIndex() {
  try {
    const response = await fetch('/search-index.json')
    if (!response.ok) throw Error()
    const hits = await response.json()
    if (!Array.isArray(hits)) throw Error()
    return hits.map(indexHit)
  } catch {
    const response = await fetch('/search/')
    if (!response.ok) throw Error()
    const template = document.createElement('template')
    template.innerHTML = await response.text()
    return [...template.content.querySelectorAll('a[data-kind]')].map(indexEntry)
  }
}

function rank(entry, tokens) {
  const ranked = rankFields(entry.title, [...entry.details, ...entry.badges].join(' '), tokens)
  return ranked ? {entry, score: ranked.score, terms: ranked.terms} : undefined
}

function highlight(node, text, terms) {
  const normalized = fold(text)
  let end = 0
  for (const match of normalized.matchAll(new RegExp(terms.join('|'), 'gu'))) {
    node.append(text.slice(end, match.index), element('mark', text.slice(match.index, match.index + match[0].length)))
    end = match.index + match[0].length
  }
  node.append(text.slice(end))
}

function resultLink({entry, terms}) {
  const {link, img, title, details, badges} = entry
  const image = link.querySelector('img') || new Image()
  image.alt = ''
  image.loading = 'lazy'
  if (!image.src) image.src = img
  const copy = document.createElement('div')
  const heading = document.createElement('strong')
  highlight(heading, title, terms)
  copy.append(heading)
  const sub = document.createElement('small')
  const matches = details.filter(d => {
    const normalized = fold(d)
    return terms.some(t => normalized.includes(t))
  })
  highlight(sub, [...new Set([details[0], ...matches, ...details])].slice(0, 4).join(' · '), terms)
  copy.append(sub)
  if (badges.length) {
    const row = element('div', '', 'badges')
    for (const label of badges) row.append(element('span', label, label === 'Story run' ? 'run-badge' : ''))
    copy.append(row)
  }
  link.replaceChildren(image, copy)
  link.classList.remove('active')
  link.tabIndex = -1
  link.setAttribute('role', 'option')
  link.setAttribute('aria-selected', 'false')
  return link
}

function setComboboxState() {
  input.setAttribute('aria-expanded', modal.open && !results.hidden)
  const current = items[activeIndex]
  if (modal.open && current?.id) input.setAttribute('aria-activedescendant', current.id)
  else input.removeAttribute('aria-activedescendant')
}

function setActive(index) {
  items[activeIndex]?.classList.remove('active')
  items[activeIndex]?.setAttribute('aria-selected', 'false')
  activeIndex = (index + items.length) % items.length
  const current = items[activeIndex]
  current.classList.add('active')
  current.setAttribute('aria-selected', 'true')
  current.scrollIntoView({block:'nearest', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})
  count.textContent = `${activeIndex + 1} of ${items.length} · ${current.querySelector('strong').textContent}`
  setComboboxState()
}

const kindLabels = {character:'Characters', creator:'Creators', story:'Stories', series:'Series', publisher:'Publishers', tag:'Tags', year:'Years'}
const previewLimit = 3

function searchState(query, kind) {
  const tokens = tokenize(query, compounds)
  const matches = []
  const totals = {all:0, character:0, creator:0, story:0, series:0, publisher:0, tag:0, year:0}
  for (const entry of entries || []) {
    const match = tokens.length ? rank(entry, tokens) : {entry}
    if (!match) continue
    totals.all++
    totals[entry.kind] = (totals[entry.kind] || 0) + 1
    if (tokens.length && (kind === 'all' || kind === entry.kind)) matches.push(match)
  }
  matches.sort((a,b) => b.score - a.score || a.entry.title.length - b.entry.title.length)
  return {tokens, matches, totals}
}

function destinationMatch(matches) {
  return matches.filter(m => ['publisher', 'tag', 'year'].includes(m.entry.kind) && m.score >= 10)
}

function fillResults(target, matches, kind, expanded) {
  const links = []
  const used = new Set()
  const addGroup = (label, group, id) => {
    if (!group.length) return
    const section = element('div', '')
    const title = element('h2', label)
    title.id = id
    section.setAttribute('role', 'group')
    section.setAttribute('aria-labelledby', title.id)
    const preview = label === 'Best matches' ? group.length : previewLimit
    const shown = expanded || kind !== 'all' ? group : group.slice(0, preview)
    const nodes = shown.map(resultLink)
    section.append(title, ...nodes)
    if (!expanded && kind === 'all' && label !== 'Best matches' && label !== 'Destinations' && group.length > previewLimit) {
      const more = element('a', `See all ${group.length} ${label.toLowerCase()} →`, 'search-more')
      more.href = `/search/?q=${encodeURIComponent(input.value.trim() || pageSearch?.value.trim() || '')}&kind=${group[0].entry.kind}`
      section.append(more)
    }
    target.append(section)
    links.push(...nodes)
    for (const item of group) used.add(item.entry.link.href)
  }
  if (kind === 'all') {
    const best = matches.filter(m => m.score >= 14).slice(0, 5)
    addGroup('Best matches', best, 'search-best')
    addGroup('Destinations', destinationMatch(matches).filter(m => !best.includes(m)), 'search-destinations')
    for (const groupKind of ['character', 'creator', 'story', 'series', 'publisher', 'tag', 'year']) {
      addGroup(kindLabels[groupKind], matches.filter(m => m.entry.kind === groupKind && !best.some(b => b.entry.link.href === m.entry.link.href)), 'search-' + groupKind)
    }
  } else {
    addGroup(kindLabels[kind] || 'Results', matches, 'search-' + kind)
  }
  return links
}

function emptyHelp(target, totals, kind, query) {
  if (kind !== 'all' && totals[kind] === 0 && totals.all > 0) {
    const other = Object.entries(kindLabels).find(([key]) => totals[key])
    target.append(element('p', `No ${kindLabels[kind].toLowerCase()} match. ${totals.all} ${totals.all === 1 ? 'result matches' : 'results match'} in other categories.`))
    if (other) {
      const show = element('button', `Show ${totals[other[0]]} ${other[1].toLowerCase()}`)
      show.onclick = () => {
        category = other[0]
        if (pageSearch) renderPageSearch()
        else renderSearch()
      }
      target.append(show)
    }
    const all = element('button', 'Search all categories')
    all.onclick = () => {
      category = 'all'
      if (pageSearch) renderPageSearch()
      else renderSearch()
    }
    target.append(all)
    return
  }
  target.append(element('p', `No matches for “${query}”. Try another name, year, publisher or tag.`))
}

function syncSearchUrl(query, kind) {
  if (!['/search/', '/search'].includes(location.pathname) && location.pathname !== '/') return
  const url = new URL(location.href)
  if (query) url.searchParams.set('q', query)
  else url.searchParams.delete('q')
  if (kind && kind !== 'all') url.searchParams.set('kind', kind)
  else url.searchParams.delete('kind')
  history.replaceState(null, '', url)
}

function renderSearch() {
  clearSearch.hidden = !input.value
  const query = input.value.trim()
  const {tokens, matches, totals} = searchState(query, category)
  for (const tab of tabs) {
    tab.setAttribute('aria-pressed', tab.dataset.kind === category)
    tab.querySelector('span').textContent = entries ? totals[tab.dataset.kind] : '…'
  }
  searchHelp.replaceChildren()
  results.replaceChildren()
  items = []
  activeIndex = -1
  count.textContent = loading ? 'Loading…' : ''
  if (searchAll) {
    searchAll.hidden = !query
    searchAll.href = `/search/?q=${encodeURIComponent(query)}${category !== 'all' ? '&kind=' + category : ''}`
  }
  if (!entries && !loading) {
    count.textContent = 'Search unavailable'
    searchHelp.append(element('p', 'Search unavailable. Close and reopen to retry.'))
  } else if (!tokens.length) {
    if (recent.length) suggestions('Recent searches', recent)
    suggestions('Quick searches', quick)
  } else if (entries) {
    items = fillResults(results, matches, category, false)
    items.forEach((link, i) => { link.id = `search-option-${i}` })
    if (!items.length) emptyHelp(searchHelp, totals, category, query)
    else {
      activeIndex = 0
      items[0].classList.add('active')
      items[0].setAttribute('aria-selected', 'true')
    }
    count.textContent = `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`
  }
  results.hidden = !items.length
  searchHelp.hidden = !!items.length
  results.scrollTop = 0
  setComboboxState()
  if (modal.open) syncSearchUrl(query, category)
}

function renderPageSearch() {
  if (!pageSearch) return
  const query = pageSearch.value.trim()
  const {tokens, matches, totals} = searchState(query, category)
  for (const tab of pageTabs) {
    tab.setAttribute('aria-pressed', tab.dataset.kind === category)
    tab.querySelector('span').textContent = entries ? totals[tab.dataset.kind] : '…'
  }
  pageHelp.replaceChildren()
  pageResults.replaceChildren()
  if (!entries) {
    pageCount.textContent = loading ? 'Loading…' : 'Search unavailable'
    return
  }
  if (!tokens.length) {
    pageCount.textContent = 'Type a character, creator, series, story, publisher, tag or year.'
    pageResults.hidden = true
    document.querySelector('.page-tabs').hidden = true
    syncSearchUrl('', 'all')
    return
  }
  document.querySelector('.page-tabs').hidden = false
  const links = fillResults(pageResults, matches, category, true)
  if (!links.length) emptyHelp(pageHelp, totals, category, query)
  pageResults.hidden = !links.length
  pageCount.textContent = `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`
  syncSearchUrl(query, category)
}

async function openSearch() {
  if (document.activeElement === document.body) document.querySelector('#search').focus({preventScroll:true})
  modal.showModal()
  input.select()
  setComboboxState()
  if (entries || loading) return renderSearch()
  loading = true
  renderSearch()
  try {
    entries = await loadSearchIndex()
  } catch {
    entries = null
  }
  loading = false
  renderSearch()
}

document.querySelector('#search').onclick = openSearch
const initialParams = new URLSearchParams(location.search)
const initialQuery = initialParams.get('q')
const initialKind = initialParams.get('kind')
if (initialKind && ['all', 'character', 'creator', 'story', 'series'].includes(initialKind)) category = initialKind
if (pageSearch) {
  document.querySelector('.page-tabs').hidden = false
  if (initialQuery) pageSearch.value = initialQuery.slice(0, pageSearch.maxLength)
  loading = true
  renderPageSearch()
  loadSearchIndex().then(hits => {
    entries = hits
    loading = false
    renderPageSearch()
  }).catch(() => {
    entries = null
    loading = false
    renderPageSearch()
  })
  pageSearch.oninput = renderPageSearch
  for (const tab of pageTabs) tab.onclick = () => {
    category = tab.dataset.kind
    renderPageSearch()
    pageSearch.focus()
  }
} else if (initialQuery !== null && location.pathname === '/') {
  input.value = initialQuery.slice(0, input.maxLength)
  openSearch()
}

for (const tab of tabs) tab.onclick = () => {
  category = tab.dataset.kind
  renderSearch()
  input.focus()
}
clearSearch.onclick = () => {
  input.value = ''
  input.focus()
  renderSearch()
}
input.oninput = renderSearch
input.onkeydown = event => {
  if (event.isComposing) return
  if (event.key === 'Enter') {
    event.preventDefault()
    items[activeIndex]?.click()
  } else if (items.length && ['ArrowDown','ArrowUp'].includes(event.key)) {
    event.preventDefault()
    setActive(activeIndex + (event.key === 'ArrowDown' ? 1 : -1))
  }
}

document.addEventListener('keydown', event => {
  const isSlash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey &&
    !event.target.isContentEditable && !event.target.matches('input,textarea,select')
  const isCmdK = event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey) && !event.altKey
  if ((isSlash || isCmdK) && !modal.open) {
    event.preventDefault()
    document.querySelector('#search').click()
  }
})

modal.addEventListener('click', event => {
  if (event.target === modal) modal.close()
})

modal.addEventListener('close', setComboboxState)

modal.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    modal.close()
  }
})

const find = document.querySelector('.bar.directory .find')
let activePub = ''
let activeEra = ''
let activeKind = ''
let activeTag = ''
const matchesKind = item => !activeKind || item.dataset.format === activeKind
const matchesTag = card => !activeTag || (card.dataset.tags || '').split('|').includes(activeTag)

function syncFilter(key, value) {
  const url = new URL(location.href)
  if (value) url.searchParams.set(key, value)
  else url.searchParams.delete(key)
  history.replaceState(null, '', url)
}

const eraFilters = document.querySelector('.era-filters')
const filters = document.querySelector('.publishers')
const formats = document.querySelector('.kind-filters')
const gridCards = [...document.querySelectorAll('.directory ~ .grid > a, .directory ~ p + .grid > a, .directory ~ p + p + .grid > a')].map(card => ({
  card,
  text: foldTitle([card.textContent, card.dataset.search || ''].join(' ')),
  credits: card.dataset.credits?.split(' ').map(pair => pair.split(':')) ?? [[card.dataset.era, card.dataset.pub]]
}))

// Count each card once, ignoring the current choice in the group being counted.
function updateCounts(group, key, countMatches) {
  if (!group) return
  for (const button of group.children) {
    const value = button.dataset[key]
    const count = countMatches(value)
    button.querySelector('.count').textContent = count
    button.disabled = !count && !!value && button.getAttribute('aria-pressed') !== 'true'
  }
}

function filterGrid() {
  if (!gridCards.length) return
  const query = find.value.trim()
  const results = []
  function matches({card, credits}, era, pub, kind) {
    return matchesTag(card) && (!kind || card.dataset.format === kind) &&
      credits.some(([age, publisher]) => (!era || age === era) && (!pub || publisher === pub))
  }
  for (const item of gridCards) {
    const matched = !query || textMatches(item.text, query, compounds)
    if (matched) results.push(item)
    item.card.hidden = !matched || !matches(item, activeEra, activePub, activeKind)
  }
  document.querySelector('#empty').hidden = results.some(item => !item.card.hidden)
  const count = (era, pub, kind) => results.filter(item => matches(item, era, pub, kind)).length
  updateCounts(eraFilters, 'era', era => count(era, activePub, activeKind))
  updateCounts(filters, 'filter', pub => count(activeEra, pub, activeKind))
  updateCounts(formats, 'kind', kind => count(activeEra, activePub, kind))
}
if (find) {
  find.hidden = false
  find.oninput = filterGrid
}

if (eraFilters) {
  eraFilters.hidden = false
  const buttons = [...eraFilters.children]
  function applyEra(era) {
    activeEra = era
    for (const button of buttons) button.setAttribute('aria-pressed', button.dataset.era === era)
    filterGrid()
  }
  const initial = new URLSearchParams(location.search).get('era')
  applyEra(buttons.some(b => b.dataset.era === initial) ? initial : '')
  for (const button of buttons) button.onclick = () => {
    applyEra(button.dataset.era)
    syncFilter('era', activeEra)
  }
}

const sort = document.querySelector('#creator-sort, #character-sort, #story-sort')
if (sort) {
  sort.parentElement.hidden = false
  const grid = document.querySelector('.grid')
  const cards = [...grid.querySelectorAll('.profile, .character-card, .directory ~ .grid > a.node')]
  sort.onchange = () => {
    cards.sort(({dataset: a}, {dataset: b}) => {
      const names = (a.name || '').localeCompare(b.name || '', 'en')
      if (sort.value === 'count') return b.count - a.count || names
      if (sort.value === 'year') return (+a.firstYear || +a.year || Infinity) - (+b.firstYear || +b.year || Infinity) || names
      if (sort.value === 'newest') return (+b.year || 0) - (+a.year || 0) || names
      return names
    })
    grid.append(...cards)
  }
  sort.onchange()
}

const tagFilter = document.querySelector('#story-tag')
if (tagFilter) {
  tagFilter.parentElement.hidden = false
  const initialTag = new URLSearchParams(location.search).get('tag')
  if ([...tagFilter.options].some(option => option.value === initialTag)) activeTag = initialTag
  tagFilter.value = activeTag
  tagFilter.onchange = () => {
    activeTag = tagFilter.value
    syncFilter('tag', activeTag)
    filterGrid()
  }
  if (activeTag) filterGrid()
}

function scrollTimeline(target, block) {
  // A long jump needs exact year heights before the browser positions the target.
  target.closest('.axis').classList.add('measured')
  target.scrollIntoView({block, behavior:'instant'})
}

let revealBranch, selectYearStory
const timelineFind = document.querySelector('#timeline-find')
if (timelineFind) {
  timelineFind.hidden = false
  timelineFind.oninput = () => {
    const query = timelineFind.value.trim()
    const branches = [...document.querySelectorAll('.branch')]
    let visible = 0
    for (const branch of branches) {
      const text = [branch.textContent, branch.dataset.search || ''].join(' ')
      const matched = !query || textMatches(text, query, compounds)
      const allowed = matchesKind(branch) && (!activePub || branch.dataset.pub === activePub)
      branch.hidden = !matched || !allowed
      if (!branch.hidden) visible++
    }
    const empty = document.querySelector('#empty')
    if (empty) empty.hidden = visible > 0
    for (const section of document.querySelectorAll('.axis section')) {
      section.hidden = !section.querySelector('.branch:not([hidden])')
    }
    for (const head of document.querySelectorAll('.era-head')) {
      head.hidden = !document.querySelector(`.branch[data-era="${head.dataset.era}"]:not([hidden])`)
    }
  }
}

if (filters) {
  filters.hidden = false
  const branches = [...document.querySelectorAll('.branch')]
  const jump = document.querySelector('#year')
  if (jump) {
    jump.parentElement.hidden = false
    jump.onchange = () => {
      if (!jump.value) return
      const section = document.getElementById('year-'+jump.value)
      const first = section.querySelector('.branch:not([hidden])')
      first.querySelector('.node').focus({preventScroll:true})
      selectYearStory?.(first.dataset.story)
      scrollTimeline(section, 'start')
      jump.value = ''
    }
  }
  function apply(pub) {
    activePub = pub || ''
    for (const button of filters.children) button.setAttribute('aria-pressed', button.dataset.filter === activePub)
    for (const button of formats?.children || []) button.setAttribute('aria-pressed', button.dataset.kind === activeKind)
    for (const item of branches) item.hidden = !matchesKind(item) || (!!activePub && item.dataset.pub !== activePub)
    if (branches.length) document.querySelector('#empty').hidden = branches.some(item => !item.hidden)
    filterGrid()
    if (timelineFind?.value.trim()) timelineFind.oninput()
    for (const head of document.querySelectorAll('.era-head')) head.hidden = !document.querySelector(`.branch[data-era="${head.dataset.era}"]:not([hidden])`)
    if (jump) {
      jump.disabled = !branches.some(item => !item.hidden)
      if (formats) {
        updateCounts(filters, 'filter', pub => branches.filter(item => matchesKind(item) && (!pub || item.dataset.pub === pub)).length)
        updateCounts(formats, 'kind', kind => branches.filter(item => (!kind || item.dataset.format === kind) && (!activePub || item.dataset.pub === activePub)).length)
      }
      for (const option of jump.options) {
        if (!option.value) continue
        const year = document.getElementById('year-'+option.value)
        const total = year.querySelectorAll('.branch:not([hidden])').length
        year.hidden = option.hidden = option.disabled = !total
        year.style.setProperty('--stories', total)
        option.label = `${option.value} · ${total} ${total === 1 ? 'story' : 'stories'}`
      }
      for (const group of jump.querySelectorAll('optgroup')) {
        group.hidden = ![...group.children].some(o => !o.hidden)
      }
    }
    document.dispatchEvent(new Event("filterchange"))
  }
  const params = new URLSearchParams(location.search)
  if (formats) {
    formats.hidden = false
    if ([...formats.children].some(b => b.dataset.kind === params.get('kind'))) activeKind = params.get('kind')
    formats.onclick = ({target}) => {
      const button = target.closest('button')
      if (!button) return
      activeKind = button.dataset.kind
      syncFilter('kind', activeKind)
      apply(activePub)
    }
  }
  apply([...filters.children].some(b => b.dataset.filter === params.get('pub')) ? params.get('pub') : '')
  function selectPublisher(pub) {
    syncFilter('pub', pub)
    apply(pub)
  }
  revealBranch = branch => {
    if (!matchesKind(branch)) {
      activeKind = ''
      syncFilter('kind', '')
    }
    selectPublisher(activePub === branch.dataset.pub ? activePub : '')
  }
  filters.onclick = ({target}) => {
    const btn = target.closest('button')
    if (btn && filters.contains(btn)) selectPublisher(btn.dataset.filter)
  }
}

const explorer = document.querySelector('.explorer')
if (explorer) {
  const branches = [...explorer.querySelectorAll('.branch')]
  fetch('/connections.json').then(r=>r.json()).then(inspect).catch(()=> {
    // The static links still open full pages offline.
    explorer.querySelector('aside').hidden = true
  })

  function inspect({people,events,publishers,characters = []}) {
    const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
    const aside = explorer.querySelector('aside')
    const info = aside.querySelector('.inspector')
    const mobile = matchMedia('(max-width: 900px)')
    function syncInspectorDialog() {
      if (!aside.hidden && mobile.matches) {
        aside.setAttribute('role', 'dialog')
        aside.setAttribute('aria-modal', 'true')
      } else {
        aside.removeAttribute('role')
        aside.removeAttribute('aria-modal')
      }
    }
    const byId = Object.fromEntries(events.map(e=>[e.id,e]))
    const byPerson = Object.fromEntries(people.map(p=>[p.id,p]))
    const byCharacter = new Map(characters.map(c => [c.id, c]))
    function characterLinks(event) {
      const cast = (event.characters || []).map(id => byCharacter.get(id)).filter(Boolean)
      if (!cast.length) return ''
      const chips = cast.map(c => `<a href="/characters/${esc(c.id)}/">${esc(c.name)}</a>`)
      return `<h3>Characters</h3><div class="character-links">${chips.join('')}</div>`
    }
    const byPub = Object.fromEntries(publishers.map(p=>[p.id,p.label]))
    const coverSlug = e => e.cover || e.id
    function storyChain(event) {
      const seen = new Set([event.id])
      const hops = []
      let hop = byId[event.next]
      while (hop && hops.length < 5 && !seen.has(hop.id)) {
        seen.add(hop.id)
        hops.push(`<li><a href="/stories/${esc(hop.id)}/">${esc(hop.name)}</a></li>`)
        hop = byId[hop.next]
      }
      return hops.length >= 2 ? `<h3>Story chain</h3><ol class="chain">${hops.join('')}</ol>` : ''
    }
    const first = () => branches.find(b=>!b.hidden)?.dataset.story
    function storyMeta(e) {
      if (e.kind !== 'run') return esc(e.year)
      return `${esc(e.span || e.year)} <span class="run-badge">Story run</span>`
    }
    const storyLink = e => {
      const image = document.querySelector(`[data-story="${CSS.escape(e.id)}"] img`)
      const imgHtml = image ? image.outerHTML : `<img src="/issues/${esc(coverSlug(e))}.webp" alt="" loading="lazy" decoding="async">`
      return `<a class="related" href="/stories/${esc(e.id)}/">${imgHtml}<span>${esc(e.name)}<small>${esc(e.issue)} · ${storyMeta(e)}</small></span><b>›</b></a>`
    }
    const personLink = id => `<a class="creator-link" href="/creators/${esc(id)}/"><img class="portrait" src="/portraits/${esc(id)}.webp" alt="" width="34" height="34" loading="lazy" decoding="async"><span>${esc(byPerson[id].name)}</span><b>›</b></a>`
    let origin
    let activeId = null
    let trail = []

    function syncUrl(id) {
      const next = new URLSearchParams(location.search)
      next.delete('story')
      next.delete('creator')
      if (id) next.set(byId[id] ? 'story' : 'creator', id)
      const qs = next.toString()
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash)
    }

    function itemLabel(id) {
      return byId[id] ? byId[id].name : byPerson[id].name
    }

    function show(id, {record = true, updateUrl = true} = {}) {
      if (!id) return close()
      const e = byId[id]
      const connected = e ? e.credits : events.filter(t=>t.credits.includes(id))
      activeId = id
      if (record) {
        if (trail.at(-1) !== id) trail.push(id)
        if (trail.length > 12) trail = trail.slice(-12)
      }
      if (updateUrl) syncUrl(id)
      explorer.querySelectorAll('.selected,.linked').forEach(n=>n.classList.remove('selected','linked'))
      if (e) {
        explorer.querySelector(`.branch[data-story="${CSS.escape(id)}"] .node`)?.classList.add('selected')
      } else {
        for (const person of explorer.querySelectorAll(`.person[data-person="${CSS.escape(id)}"]`)) {
          person.classList.add('selected')
          person.closest('.branch').querySelector('.node').classList.add('linked')
        }
      }
      aside.hidden=false
      aside.className = (e || connected[0]).pub
      syncInspectorDialog()
      const person = byPerson[id]
      const next = e && byId[e.next]
      const incoming = e ? events.filter(t => t.next === id && t.id !== id) : []
      const partners = e ? [] : [...new Set(connected.flatMap(t=>t.credits))].filter(p=>p!==id)
      const prevId = trail.length > 1 ? trail[trail.length - 2] : null
      const prevLabel = prevId ? esc(itemLabel(prevId)) : ''
      const backBtn = prevId ? `<button class="back" type="button" data-trail-back aria-label="Back to ${prevLabel}" title="Back to ${prevLabel}">←</button>` : ''
      const recent = trail.slice(-4)
      const trailHtml = recent.length > 1
        ? `<nav class="trail" aria-label="Exploration trail">${recent.map((tid, i) => {
            const label = esc(itemLabel(tid))
            if (i === recent.length - 1) return `<span aria-current="page">${label}</span>`
            const trailIdx = trail.length - recent.length + i
            return `<button type="button" data-trail-idx="${trailIdx}">${label}</button><b aria-hidden="true">›</b>`
          }).join('')}</nav>`
        : ''
      info.innerHTML = `<div class="panel-title">${backBtn}<svg aria-hidden="true"><use href="/icons.svg#${e?'book':'people'}"/></svg>${e?'Story details':'Creator details'}</div>` + trailHtml + (e ?
        `<small>${esc(byPub[e.pub])} · ${esc(eraLabel(e.era))} · ${storyMeta(e)}</small><h2>${esc(e.name)}</h2><strong>${esc(e.issue)}</strong>
        <p>${esc(e.story)}</p><a class="full" href="/stories/${esc(id)}/">Open story ↗</a>
        ${characterLinks(e)}
        <h3>Creators</h3>${connected.map(personLink).join('')}
        <h3>Story connection</h3><p>${esc(e.connection)}</p>${next ? storyLink(next) : ''}${storyChain(e)}
        ${incoming.length ? '<h3>Leads here</h3>'+incoming.map(storyLink).join('') : ''}` :
        `<small>${esc(person.role)}</small><h2>${esc(person.name)}</h2><p>${esc(person.bio)}</p><a class="full" href="/creators/${esc(id)}/">View profile ↗</a>
        <h3>Stories</h3>${connected.map(storyLink).join('')}
        ${partners.length ? '<h3>Collaborators</h3>'+partners.map(personLink).join('') : ''}`)
      aside.scrollTop=0
    }

    selectYearStory = id => {
      if (!mobile.matches) show(id)
    }

    function navigateTo(id, {record = true, scroll = true} = {}) {
      const matches = branches.filter(b => b.dataset.story === id || byId[b.dataset.story].credits.includes(id))
      const branch = matches.find(b => !b.hidden) || matches[0]
      if (!branch) return
      if (branch.hidden) revealBranch(branch)
      show(id, {record})
      if (scroll) {
        const target = branch.querySelector('.selected') || branch.querySelector('.node')
        scrollTimeline(target, mobile.matches ? 'start' : 'center')
      }
    }

    function close() {
      aside.hidden=true
      syncInspectorDialog()
      activeId = null
      trail = []
      syncUrl(null)
      explorer.querySelectorAll('.selected,.linked').forEach(n=>n.classList.remove('selected','linked'))
      origin?.focus({preventScroll:true})
    }

    aside.querySelector('.close').onclick=close

    info.addEventListener('click', ev => {
      const back = ev.target.closest('[data-trail-back]')
      if (back && trail.length > 1) {
        trail.pop()
        navigateTo(trail[trail.length - 1], {record: false})
        return
      }
      const crumb = ev.target.closest('[data-trail-idx]')
      if (crumb) {
        const idx = Number(crumb.dataset.trailIdx)
        if (idx >= 0 && idx < trail.length) {
          trail = trail.slice(0, idx + 1)
          navigateTo(trail[idx], {record: false})
        }
      }
    })

    document.addEventListener('click', ev=>{
      if(!modal.open && mobile.matches && !aside.hidden && !ev.composedPath().includes(aside)){
        ev.preventDefault()
        ev.stopPropagation()
        close()
      }
    },true)

    document.addEventListener('keydown',ev=>{
      if(modal.open || ev.defaultPrevented) return
      if(!aside.hidden && ev.key==='Escape') { close(); return }
      if(!aside.hidden && mobile.matches && ev.key==='Tab'){
        const focusables = [...aside.querySelectorAll('button,a[href]')]
        const firstEl = focusables[0], lastEl = focusables.at(-1)
        if(ev.shiftKey && document.activeElement===firstEl){ev.preventDefault();lastEl.focus()}
        else if(!ev.shiftKey && document.activeElement===lastEl){ev.preventDefault();firstEl.focus()}
        return
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.matches('input,textarea,select')) return
      const step = (ev.key === 'j' || ev.key === 'ArrowRight') ? 1 : (ev.key === 'k' || ev.key === 'ArrowLeft') ? -1 : 0
      if (step) {
        const visible = branches.filter(b => !b.hidden)
        if (!visible.length) return
        ev.preventDefault()
        let idx = visible.findIndex(b => b.dataset.story === activeId || (activeId && byId[b.dataset.story].credits.includes(activeId)))
        idx = idx < 0 ? (step > 0 ? 0 : visible.length - 1) : (idx + step + visible.length) % visible.length
        const nextId = visible[idx].dataset.story
        trail = [nextId]
        show(nextId, {record: false})
        scrollTimeline(visible[idx], 'nearest')
      }
    })

    explorer.addEventListener('click',ev=>{
      const a=ev.target.closest('a')
      if (!a || a.matches('.full, [href^="/characters/"]') || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return
      const id=a.pathname.split('/')[2]
      if (!byPerson[id] && !byId[id]) return
      const matches=branches.filter(b=>b.dataset.story===id || byId[b.dataset.story].credits.includes(id))
      const branch=matches.find(b=>!b.hidden) || matches[0]
      if (!branch) return
      ev.preventDefault()
      const fromPanel = aside.contains(a)
      if (!fromPanel) {
        origin = a
        if (aside.hidden) trail = []
      }
      if (branch.hidden) revealBranch(branch)
      show(id)
      if (mobile.matches || fromPanel) {
        aside.querySelector('.close').focus({preventScroll:true})
        if (fromPanel) {
          origin = branch.querySelector('.selected')
          scrollTimeline(origin, mobile.matches ? 'start' : 'center')
        }
      }
    })

    document.addEventListener('filterchange',()=>{
      if(mobile.matches) return
      const stillVisible = activeId && branches.some(b => !b.hidden && (b.dataset.story === activeId || byId[b.dataset.story].credits.includes(activeId)))
      if (!stillVisible) {
        trail = []
        const nextFirst = first()
        if (nextFirst) show(nextFirst)
        else close()
      }
    })

    mobile.onchange=()=>{
      if (mobile.matches) close()
      else show(first(), {record: true, updateUrl: false})
      syncInspectorDialog()
    }

    const initialParams = new URLSearchParams(location.search)
    const initialId = initialParams.get('story') || initialParams.get('creator')
    if (initialId && (byId[initialId] || byPerson[initialId])) {
      navigateTo(initialId, {record: true, scroll: true})
    } else if (!mobile.matches) {
      show(first(), {record: true, updateUrl: false})
    }
  }
}

const savedKey = 'comicstories.saved'
const viewedKey = 'comicstories.viewed'

function readList(key) {
  try {
    const values = JSON.parse(localStorage.getItem(key))
    return Array.isArray(values) ? values.filter(id => typeof id === 'string') : []
  } catch {
    return []
  }
}

function writeList(key, values) {
  try { localStorage.setItem(key, JSON.stringify(values)) } catch {}
}

function storyCard(hit) {
  const link = document.createElement('a')
  link.className = `node ${hit.pub}`
  link.dataset.format = hit.format
  link.href = hit.href
  const img = document.createElement('img')
  img.src = hit.img
  img.alt = ''
  img.loading = 'lazy'
  const copy = document.createElement('div')
  copy.append(Object.assign(document.createElement('small'), {textContent: hit.details.split(' · ').slice(0, 2).join(' · ')}))
  copy.append(Object.assign(document.createElement('h2'), {textContent: hit.title}))
  link.append(img, copy)
  return link
}

async function loadHits() {
  const response = await fetch('/search-index.json')
  if (!response.ok) throw Error()
  return response.json()
}

function renderSavedPage(hits) {
  const byId = new Map(hits.filter(hit => hit.kind === 'story').map(hit => [hit.href.split('/')[2], hit]))
  const fill = (id, emptyId, values) => {
    const grid = document.querySelector(id)
    const empty = document.querySelector(emptyId)
    if (!grid) return
    grid.replaceChildren()
    const cards = values.map(storyId => byId.get(storyId)).filter(Boolean).map(storyCard)
    grid.append(...cards)
    if (empty) empty.hidden = cards.length > 0
  }
  fill('#saved-grid', '#saved-empty', readList(savedKey))
  fill('#viewed-grid', '#viewed-empty', readList(viewedKey))
}

const storyArticle = document.querySelector('article[data-story-id]')
if (storyArticle) {
  const storyId = storyArticle.dataset.storyId
  writeList(viewedKey, [storyId, ...readList(viewedKey).filter(id => id !== storyId)].slice(0, 12))
  const save = storyArticle.querySelector('.save-story')
  if (save) {
    const sync = () => {
      const saved = readList(savedKey).includes(storyId)
      save.hidden = false
      save.textContent = saved ? 'Saved' : 'Save story'
      save.setAttribute('aria-pressed', saved)
    }
    save.onclick = () => {
      const current = readList(savedKey)
      writeList(savedKey, current.includes(storyId) ? current.filter(id => id !== storyId) : [storyId, ...current])
      sync()
    }
    sync()
  }
}

if (document.querySelector('#saved-grid') && (readList(savedKey).length || readList(viewedKey).length)) {
  const saved = document.querySelector('#saved-empty')
  const viewed = document.querySelector('#viewed-empty')
  const message = saved.textContent
  saved.setAttribute('role', 'status')
  saved.textContent = 'Loading saved and recently viewed stories…'
  viewed.hidden = true
  loadHits().then(hits => {
    saved.textContent = message
    renderSavedPage(hits)
    const discoverSaved = document.querySelector('#saved-discover')
    const savedIds = readList(savedKey).slice(0, 5)
    if (discoverSaved && savedIds.length) {
      discoverSaved.hidden = false
      discoverSaved.onclick = () => {
        location.href = '/discover/?' + savedIds.map(id => 'pick=story:' + encodeURIComponent(id)).join('&') + '&results=1'
      }
    }
  }).catch(() => {
    saved.hidden = false
    saved.textContent = 'Saved stories could not be loaded. Refresh to try again.'
    viewed.hidden = false
    viewed.textContent = 'Recently viewed stories are unavailable.'
  })
}

const choices = document.querySelector('.shelf-choices')
if (choices) {
  const shelves = document.querySelectorAll('[data-shelf]')
  for (const shelf of shelves) {
    const button = element('button', shelf.dataset.shelf)
    button.setAttribute('aria-pressed', !shelf.hidden)
    button.addEventListener('click', () => {
      for (const item of shelves) item.hidden = item !== shelf
      for (const choice of choices.children) choice.setAttribute('aria-pressed', choice === button)
      const more = document.querySelector('.shelf-more')
      if (more) {
        more.href = shelf.dataset.more || '/stories/'
        more.textContent = shelf.dataset.moreLabel || more.textContent
      }
    })
    choices.append(button)
  }
  choices.hidden = false
}
