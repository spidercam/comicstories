import { catalog } from './recommendations.js'

const get = id => document.getElementById(id)
const field = get('favorite')
const list = get('suggestions')
const notice = get('notice')
const outside = get('outside')
const submit = get('find-comics')
const url = new URL(location.href)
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

function start(atlas) {
  const { picks, search, recommend } = catalog(atlas)
  const selected = [...new Set(url.searchParams.getAll('pick'))].map(k => picks.get(k)).filter(Boolean).slice(0, limit)
  outside.checked = url.searchParams.has('outside')
  let options = [], active = -1, ranked = [], shown = 0

  function close() {
    list.hidden = true
    field.setAttribute('aria-expanded', 'false')
    field.removeAttribute('aria-activedescendant')
    active = -1
  }

  function choose(p) {
    if (selected.length === limit || selected.includes(p)) return
    selected.push(p)
    field.value = ''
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
      const kind = p.key.split(':')[0]
      const label = node('span', p.name)
      label.append(node('small', p.detail))
      const art = kind === 'creator' ? portrait(p) : cover(p.works[0])
      art.loading = 'lazy'
      row.append(art, label, node('em', kind))
      row.onmousedown = event => event.preventDefault()
      row.onclick = () => choose(p)
      list.append(row)
    })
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

  function showMore() {
    for (const { e, reasons, publisher } of ranked.slice(shown, shown + 8)) {
      const card = node('div')
      const link = node('a')
      link.href = '/stories/' + e.id + '/'
      const info = node('div')
      info.append(node('small', publisher + ' · ' + e.year), node('h3', e.name), node('strong', e.issue))
      info.append(node('p', e.summary))
      for (const reason of reasons.slice(0, 2)) info.append(node('div', reason))
      link.append(cover(e), info)
      card.append(link)
      if (selected.length < limit) {
        const add = node('button', '+ Add to favorites')
        add.setAttribute('aria-label', 'Add ' + e.name + ' to favorites')
        add.onclick = () => {
          choose(picks.get('story:' + e.id))
          field.scrollIntoView({ block: 'center' })
        }
        card.append(add)
      }
      get('recommendations').append(card)
    }
    shown += 8
    get('more').hidden = shown >= ranked.length
  }

  function render(showResults = false) {
    const empty = !selected.length
    if (empty) outside.checked = false
    url.search = ''
    for (const p of selected) url.searchParams.append('pick', p.key)
    if (showResults && !empty) url.searchParams.set('results', '1')
    if (outside.checked) url.searchParams.set('outside', '1')
    history.replaceState(null, '', url)
    get('starters').hidden = !empty
    get('matches').hidden = empty || !showResults
    get('clear-picks').hidden = empty
    submit.disabled = empty || !!field.value.trim()
    field.disabled = selected.length === limit
    field.placeholder = field.disabled ? 'Remove a favorite to add another' : empty ? 'Try Watchmen, Jack Kirby or Batman…' : 'Add another'
    get('favorites').replaceChildren()
    for (const p of selected) {
      const kind = p.key.split(':')[0]
      const label = kind === 'story' ? p.name + ' (' + p.works[0].year + ')' : kind === 'title' ? p.name + ' · Title' : kind === 'character' ? p.name + ' · Character' : p.name
      const chip = node('button', label)
      chip.append(node('span', '×'))
      chip.title = kind + ' · ' + p.detail
      chip.setAttribute('aria-label', 'Remove ' + p.name + ' · ' + chip.title)
      chip.type = 'button'
      chip.onclick = () => {
        selected.splice(selected.indexOf(p), 1)
        render()
        field.focus()
      }
      get('favorites').append(chip)
    }
    notice.textContent = ''
    if (empty || !showResults) return
    ranked = recommend(selected, outside.checked)
    get('match-heading').textContent = ranked.length + (ranked.length === 1 ? ' recommendation' : ' recommendations')
    get('recommendations').replaceChildren()
    if (!ranked.length) get('recommendations').append(node('p', outside.checked ? 'No connections outside these publishers. Turn off the filter to see all matches.' : 'No connections found. Try adding a different favorite.'))
    shown = 0
    showMore()
  }

  function shelf(stories) {
    get('shelf').replaceChildren()
    for (const e of stories) {
      const button = node('button')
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
  for (const key of ['DC:batman','Marvel:amazingspiderman','Image:invincible','Marvel:xmen','DC:actioncomics']) {
    const p = picks.get('title:' + key)
    if (!p) continue
    const button = node('button', p.name)
    button.onclick = () => choose(p)
    get('titles').append(button)
  }
  for (const id of ['kirby','staples','moore','simone','barks','claremont']) {
    const p = picks.get('creator:' + id)
    if (!p) continue
    const button = node('button', p.name)
    button.prepend(portrait(p))
    button.onclick = () => choose(p)
    get('makers').append(button)
  }
  get('more').onclick = showMore
  get('clear-picks').onclick = () => {
    selected.length = 0
    field.value = ''
    close()
    render()
    field.focus()
  }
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
  render(url.searchParams.has('results'))
}

notice.textContent = 'Loading the collection…'
fetch('/connections.json').then(response => {
  if (!response.ok) throw new Error(response.statusText)
  return response.json()
}).then(start).catch(error => {
  console.error(error)
  notice.textContent = 'Couldn’t load the collection. Refresh to try again.'
  const browse = node('a', 'Browse all stories')
  browse.href = '/stories/'
  notice.append(' ', browse)
})
