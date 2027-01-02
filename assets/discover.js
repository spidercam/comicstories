import { catalog } from './recommendations.js'
import { editionLink } from './editions.js'

const get = id => document.getElementById(id)
const field = get('favorite')
const emptyPlaceholder = field.placeholder
const list = get('suggestions')
const notice = get('notice')
const outside = get('outside')
const submit = get('find-comics')
const home = get('discover').classList.contains('home-discover')
const url = new URL(home ? '/discover/' : location.href, location.href)
const limit = 5

function node(tag, text = '') {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}

function image(path) {
  const img = node('img')
  img.alt = ''
  img.src = '/' + path + '.webp'
  return img
}

const cover = e => image('issues/' + (e.cover || e.id))
const portrait = p => image('portraits/' + p.key.slice(8))

const suggestedTitles = [
  ['DC:batman', 'Batman'],
  ['Marvel:amazingspiderman', 'The Amazing Spider-Man'],
  ['Image:invincible', 'Invincible'],
  ['Marvel:xmen', 'X-Men'],
  ['DC:actioncomics', 'Action Comics']
]

function start(atlas, queuedKeys = []) {
  const { picks, search, recommendShelves } = catalog(atlas)
  const requested = [...new Set([...url.searchParams.getAll('pick'), ...queuedKeys])]
  const selected = requested.map(k => picks.get(k)).filter(Boolean).slice(0, limit)
  const missing = url.searchParams.getAll('pick').filter(k => !picks.get(k))
  outside.disabled = false
  outside.checked = url.searchParams.has('outside')
  let options = [], active = -1, ranked = [], shown = 0
  let editionByStory = null
  let editionsPromise = null

  function loadEditions() {
    if (editionByStory) return Promise.resolve(editionByStory)
    if (!editionsPromise) {
      editionsPromise = fetch('/editions.json')
        .then(r => { if (!r.ok) throw new Error(r.statusText); return r.json() })
        .then(books => {
          editionByStory = new Map()
          for (const book of books) {
            for (const id of book.stories) {
              if (!editionByStory.has(id)) editionByStory.set(id, book)
            }
          }
          return editionByStory
        })
        .catch(() => { editionsPromise = null; return null })
    }
    return editionsPromise
  }

  function close() {
    list.hidden = true
    field.setAttribute('aria-expanded', 'false')
    field.removeAttribute('aria-activedescendant')
    active = -1
  }

  function choose(p) {
    if (!p || selected.length === limit || selected.includes(p)) return
    selected.push(p)
    field.value = ''
    notice.textContent = ''
    close()
    render()
    if (field.disabled) submit.focus()
    else field.focus()
  }

  function suggest() {
    close()
    if (!field.value.trim()) return
    options = search(field.value, selected)
    list.replaceChildren()
    if (!options.length) {
      const empty = node('p', 'No matches. Try another name or issue.')
      empty.setAttribute('role', 'option')
      empty.setAttribute('aria-disabled', 'true')
      list.append(empty)
    }
    options.forEach((p,i) => {
      const row = node('div')
      row.id = 'choice-' + i
      row.setAttribute('role', 'option')
      if (i === 0) row.setAttribute('aria-selected', 'true')
      const kind = p.key.split(':')[0]
      const label = node('span', p.name)
      const detail = kind === 'story' ? p.works[0].year + ' story · ' + p.detail : kind === 'title' ? 'Series · ' + p.detail : kind === 'character' ? 'Character · ' + p.detail : kind === 'tag' ? 'Genre · ' + p.detail : p.detail
      label.append(node('small', detail))
      const art = kind === 'creator' ? portrait(p) : cover(p.works[0])
      art.loading = 'lazy'
      row.append(art, label, node('em', kind === 'title' ? 'series' : kind === 'tag' ? 'genre' : kind))
      row.onmousedown = event => event.preventDefault()
      row.onclick = () => choose(p)
      list.append(row)
    })
    if (options.length) {
      active = 0
      field.setAttribute('aria-activedescendant', 'choice-0')
    }
    list.hidden = false
    list.scrollTop = 0
    field.setAttribute('aria-expanded', 'true')
  }

  field.onfocus = suggest
  field.oninput = () => {
    submit.disabled = !selected.length || !!field.value.trim()
    suggest()
  }
  field.closest('.d-field').onclick = event => {
    if (!event.target.closest('button')) field.focus()
  }
  field.onblur = close
  field.onkeydown = event => {
    if (event.isComposing) return
    if (event.key === 'Backspace' && !field.value && selected.length) {
      selected.pop()
      render()
    } else if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault()
      close()
    } else if (['ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault()
      if (list.hidden) suggest()
      if (!options.length || list.hidden) return
      list.children[active]?.removeAttribute('aria-selected')
      active = event.key === 'ArrowDown' ? (active + 1) % options.length : active <= 0 ? options.length - 1 : active - 1
      const row = list.children[active]
      row.setAttribute('aria-selected', 'true')
      field.setAttribute('aria-activedescendant', row.id)
      row.scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'Enter' && field.value.trim()) {
      event.preventDefault()
      if (list.hidden) suggest()
      if (options.length) choose(options[Math.max(active, 0)])
    }
  }

  const shownIds = new Set()
  let needsMoreHeading = false
  function showMore() {
    let added = 0
    for (const { e, reasons, publisher } of ranked.slice(shown)) {
      if (added >= 8) break
      shown++
      if (shownIds.has(e.id)) continue
      if (needsMoreHeading) {
        const heading = node('h3', 'More recommendations')
        heading.className = 'shelf-heading'
        get('recommendations').append(heading)
        needsMoreHeading = false
      }
      shownIds.add(e.id)
      added++
      const card = node('div')
      const link = node('a')
      link.href = '/stories/' + e.id + '/'
      const info = node('div')
      info.append(node('small', publisher + ' · ' + e.year), node('h3', e.name), node('strong', e.issue))
      info.append(node('p', e.summary))
      for (const reason of reasons.slice(0, 2)) info.append(node('div', reason))
      link.append(cover(e), info)
      card.append(link)
      const attachEdition = map => {
        const book = map?.get(e.id)
        if (book && !card.querySelector('.edition-link')) {
          const addBtn = card.querySelector('button')
          if (addBtn) addBtn.before(editionLink(book))
          else card.append(editionLink(book))
        }
      }
      if (editionByStory) attachEdition(editionByStory)
      else loadEditions().then(attachEdition)
      if (selected.length < limit) {
        const add = node('button', 'Use as a pick')
        add.type = 'button'
        add.setAttribute('aria-label', 'Use ' + e.name + ' as a pick')
        add.onclick = () => {
          choose(picks.get('story:' + e.id))
          field.scrollIntoView({ block: 'center' })
        }
        card.append(add)
      }
      get('recommendations').append(card)
    }
    get('more').hidden = shown >= ranked.length
  }

  function render(showResults = false) {
    const empty = !selected.length
    if (empty) outside.checked = false
    if (!home) {
      url.search = ''
      for (const p of selected) url.searchParams.append('pick', p.key)
      if (showResults && !empty) url.searchParams.set('results', '1')
      if (outside.checked) url.searchParams.set('outside', '1')
      history.replaceState(null, '', url)
      get('starters').hidden = !empty
      get('reading-paths').hidden = !empty
      get('matches').hidden = empty || !showResults
      get('outside-help').hidden = true
    }
    get('clear-picks').hidden = empty
    submit.disabled = empty || !!field.value.trim()
    field.disabled = selected.length === limit
    field.placeholder = field.disabled ? 'Remove a favorite to add another' : empty ? emptyPlaceholder : 'Add another'
    get('favorites').replaceChildren()
    for (const p of selected) {
      const kind = p.key.split(':')[0]
      const label = kind === 'story' ? p.name + ' (' + p.works[0].year + ')' : kind === 'title' ? p.name + ' · Series' : kind === 'character' ? p.name + ' · Character' : kind === 'tag' ? p.name + ' · Genre' : p.name
      const chip = node('button', label)
      chip.append(node('span', '×'))
      chip.title = kind + ' · ' + p.detail
      chip.setAttribute('aria-label', 'Remove ' + p.name + ' · ' + chip.title)
      chip.type = 'button'
      chip.onclick = () => {
        selected.splice(selected.indexOf(p), 1)
        notice.textContent = ''
        render()
        field.focus()
      }
      const input = node('input')
      input.type = 'hidden'
      input.name = 'pick'
      input.value = p.key
      get('favorites').append(input, chip)
    }
    if (empty || !showResults) return
    const shelves = recommendShelves(selected, outside.checked)
    ranked = shelves.all
    shownIds.clear()
    needsMoreHeading = false
    get('match-heading').textContent = ranked.length + (ranked.length === 1 ? ' recommendation' : ' recommendations')
    get('recommendations').replaceChildren()
    const pubs = [...new Set(selected.flatMap(p => p.works.map(e => e.pub)))]
    get('outside-help').hidden = !outside.checked
    get('outside-help').textContent = outside.checked ? 'Hiding ' + pubs.join(', ') + '.' : ''
    if (!ranked.length) {
      const empty = node('p', outside.checked ? 'No connections outside these publishers.' : 'No connections found. Try adding a different favorite.')
      get('recommendations').append(empty)
      if (outside.checked) {
        const showAll = node('button', 'Show all matches')
        showAll.type = 'button'
        showAll.onclick = () => {
          outside.checked = false
          render(true)
        }
        get('recommendations').append(showAll)
      }
    } else if (!outside.checked && (shelves.more.length || shelves.similar.length || shelves.beyond.length)) {
      const addShelf = (title, items) => {
        if (!items.length) return
        const heading = node('h3', title)
        heading.className = 'shelf-heading'
        get('recommendations').append(heading)
        const hold = ranked
        ranked = items
        shown = 0
        const start = get('recommendations').children.length
        showMore()
        ranked = hold
        return start
      }
      addShelf('More like these', shelves.more.slice(0, 4))
      addShelf('Similar stories', shelves.similar.slice(0, 4))
      addShelf('Beyond these publishers', shelves.beyond.slice(0, 4))
      ranked = shelves.all
      shown = 0
      needsMoreHeading = true
      get('more').hidden = shownIds.size >= ranked.length
      return
    }
    shown = 0
    showMore()
  }

  get('titles').replaceChildren()
  for (const [key] of suggestedTitles) {
    const p = picks.get('title:' + key)
    if (!p) continue
    const button = node('button', p.name)
    button.type = 'button'
    button.onclick = () => choose(p)
    get('titles').append(button)
  }
  get('clear-picks').onclick = () => {
    selected.length = 0
    field.value = ''
    notice.textContent = ''
    close()
    render()
    field.focus()
  }
  // The homepage submits the shared form directly to Discover.
  if (home) {
    notice.textContent = ''
    render()
    if (field.value.trim()) suggest()
    return
  }

  function shelf(stories) {
    get('shelf').replaceChildren()
    for (const e of stories) {
      const button = node('button')
      button.type = 'button'
      button.append(cover(e), node('strong', e.name), node('small', e.issue))
      button.onclick = () => choose(picks.get('story:' + e.id))
      get('shelf').append(button)
    }
  }
  shelf(['spiderman','returns','dragonball','naruto','watch','sailormoon'].map(id => picks.get('story:' + id)?.works?.[0]).filter(Boolean))
  get('shuffle').onclick = () => {
    const pool = atlas.events.slice()
    shelf(Array.from({ length: Math.min(6, pool.length) }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]))
  }
  for (const id of ['kirby','staples','moore','simone','barks','claremont']) {
    const p = picks.get('creator:' + id)
    if (!p) continue
    const button = node('button', p.name)
    button.type = 'button'
    button.prepend(portrait(p))
    button.onclick = () => choose(p)
    get('makers').append(button)
  }
  for (const tag of ['Horror', 'Fantasy', 'Adventure', 'Mystery']) {
    const p = picks.get('tag:' + tag.toLowerCase().replaceAll(' ', ''))
    if (!p) continue
    const button = node('button', p.name)
    button.type = 'button'
    button.onclick = () => choose(p)
    get('genres').append(button)
  }
  get('more').onclick = showMore
  get('discover-form').onsubmit = event => {
    event.preventDefault()
    if (submit.disabled) return
    close()
    render(true)
    get('match-heading').focus({ preventScroll: true })
    get('matches').scrollIntoView({ block: 'start' })
  }
  outside.onchange = () => {
    if (!get('matches').hidden) render(true)
  }
  get('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      notice.textContent = 'Reading list link copied.'
    } catch {
      notice.textContent = 'Copy the address in your browser to share these picks.'
    }
  }
  notice.textContent = missing.length ? 'Some favorites in this link are no longer available.' : ''
  render(url.searchParams.has('results'))
}

let loadStarted = false
const queuedKeys = []

function loadAtlas() {
  if (loadStarted) return
  loadStarted = true
  notice.textContent = 'Loading the collection…'
  fetch('/connections.json').then(response => {
    if (!response.ok) throw new Error(response.statusText)
    return response.json()
  }).then(atlas => start(atlas, queuedKeys)).catch(error => {
    loadStarted = false
    console.error(error)
    notice.textContent = 'Couldn’t load the collection. Refresh to try again.'
    const browse = node('a', 'Browse all stories')
    browse.href = '/stories/'
    notice.append(' ', browse)
  })
}

if (home) {
  field.disabled = false
  outside.disabled = false
  for (const [key, label] of suggestedTitles) {
    const button = node('button', label)
    button.type = 'button'
    button.onclick = () => {
      queuedKeys.push('title:' + key)
      loadAtlas()
    }
    get('titles').append(button)
  }
  const section = get('discover')
  for (const ev of ['focusin', 'pointerdown', 'mouseenter']) {
    section.addEventListener(ev, loadAtlas, { once: true })
  }
} else {
  loadAtlas()
}
