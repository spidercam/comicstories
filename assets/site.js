const modal = document.querySelector("#lookup")
const input = modal.querySelector('input')
const results = modal.querySelector('#results')
const count = modal.querySelector('#search-count')
let activeIndex = -1

const eraLabel = era => era[0].toUpperCase() + era.slice(1) + ' Age'

function groupResults() {
  const links = [...results.querySelectorAll('a')]
  results.replaceChildren()
  results.setAttribute('role', 'region')
  for (const [kind, title] of [['creator', 'Creators'], ['story', 'Stories']]) {
    const heading = document.createElement('h2')
    heading.textContent = title
    results.append(heading)
    for (const link of links) {
      if (link.dataset.kind !== kind) continue
      const {img, pub, era} = link.dataset
      const copy = document.createElement('div')
      copy.append(...link.childNodes)
      if (pub && era) {
        const badges = document.createElement('div')
        badges.className = 'badges'
        for (const label of [pub, eraLabel(era)]) {
          const badge = document.createElement('span')
          badge.textContent = label
          badges.append(badge)
        }
        if (link.dataset.format === 'run') {
          const badge = document.createElement('span')
          badge.className = 'run-badge'
          badge.textContent = 'Story run'
          badges.append(badge)
        }
        copy.append(badges)
      }
      const image = document.createElement('img')
      image.alt = ''
      image.loading = 'lazy'
      image.src = img
      link.append(image, copy)
      results.append(link)
    }
  }
}

function visibleResults() {
  return [...results.querySelectorAll('a:not([hidden])')]
}

function setActive(index) {
  const items = visibleResults()
  for (const el of items) el.classList.remove('active')
  if (!items.length) {
    activeIndex = -1
    return
  }
  activeIndex = ((index % items.length) + items.length) % items.length
  const current = items[activeIndex]
  current.classList.add('active')
  current.scrollIntoView({block:'nearest'})
}

document.querySelector('#search').onclick = async () => {
  modal.showModal()
  input.select()
  if (results.childElementCount) {
    input.oninput()
    return
  }
  try {
    const response = await fetch('/search/')
    if (!response.ok) throw Error()
    results.innerHTML = await response.text()
    groupResults()
    input.oninput()
  } catch {
    results.textContent = 'Search unavailable. Close and reopen to retry.'
  }
}

input.oninput = () => {
  const query = input.value.trim().toLowerCase()
  let shown = 0
  let heading
  for (const link of results.children) {
    if (link.matches('h2')) {
      heading = link
      heading.hidden = true
      continue
    }
    const match = link.textContent.toLowerCase().includes(query)
    link.hidden = !match
    link.classList.remove('active')
    if (match) {
      heading.hidden = false
      shown++
    }
  }
  modal.querySelector('p').hidden = shown > 0
  if (count) count.textContent = `${shown} ${shown === 1 ? 'result' : 'results'}`
  activeIndex = -1
  if (query && shown > 0) setActive(0)
}

input.addEventListener('keydown', event => {
  const items = visibleResults()
  if (!items.length) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    setActive(activeIndex + 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    setActive(activeIndex <= 0 ? items.length - 1 : activeIndex - 1)
  } else if (event.key === 'Enter' && activeIndex >= 0) {
    event.preventDefault()
    items[activeIndex].click()
  }
})

document.addEventListener('keydown', event => {
  const isSlash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey &&
    !event.target.matches('input,textarea,select')
  const isCmdK = event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey) && !event.altKey
  if ((isSlash || isCmdK) && !modal.open) {
    event.preventDefault()
    document.querySelector('#search').click()
  }
})

modal.addEventListener('click', event => {
  if (event.target === modal) modal.close()
})

modal.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    modal.close()
  }
})

const find = document.querySelector('.find')
let activePub = ''
let activeEra = ''
let activeKind = ''
const matchesKind = item => !activeKind || item.dataset.format === activeKind

function syncFilter(key, value) {
  const url = new URL(location.href)
  if (value) url.searchParams.set(key, value)
  else url.searchParams.delete(key)
  history.replaceState(null, '', url)
}

const eraFilters = document.querySelector('.era-filters')
const filters = document.querySelector('.publishers')
const formats = document.querySelector('.kind-filters')
const gridCards = [...document.querySelectorAll('.directory ~ .grid > a')].map(card => ({
  card,
  text: card.textContent.toLowerCase(),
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
  const query = find.value.trim().toLowerCase()
  const results = []
  function matches({card, credits}, era, pub, kind) {
    return (!kind || card.dataset.format === kind) &&
      credits.some(([age, publisher]) => (!era || age === era) && (!pub || publisher === pub))
  }
  for (const item of gridCards) {
    const textMatches = item.text.includes(query)
    if (textMatches) results.push(item)
    item.card.hidden = !textMatches || !matches(item, activeEra, activePub, activeKind)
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

const sort = document.querySelector('#creator-sort')
if (sort) {
  sort.parentElement.hidden = false
  const grid = document.querySelector('.grid')
  const cards = [...grid.querySelectorAll('.profile')]
  sort.onchange = () => {
    cards.sort(({dataset: a}, {dataset: b}) => {
      const names = a.name.localeCompare(b.name, 'en')
      if (sort.value === 'count') return b.count - a.count || names
      if (sort.value === 'year') return (+a.firstYear || Infinity) - (+b.firstYear || Infinity) || names
      return names
    })
    grid.append(...cards)
  }
  sort.onchange()
}

let revealBranch
if (filters) {
  filters.hidden = false
  const branches = [...document.querySelectorAll('.branch')]
  const jump = document.querySelector('#year')
  if (jump) {
    jump.parentElement.hidden = false
    jump.onchange = () => {
      if (!jump.value) return
      const section = document.getElementById('year-'+jump.value)
      section.querySelector('.branch:not([hidden]) .node').focus({preventScroll:true})
      section.scrollIntoView({block:'start'})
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
    for (const year of document.querySelectorAll('.axis section')) year.hidden = !year.querySelector('.branch:not([hidden])')
    for (const head of document.querySelectorAll('.era-head')) head.hidden = !document.querySelector(`.branch[data-era="${head.dataset.era}"]:not([hidden])`)
    if (jump) {
      jump.disabled = !branches.some(item => !item.hidden)
      if (formats) {
        updateCounts(filters, 'filter', pub => branches.filter(item => matchesKind(item) && (!pub || item.dataset.pub === pub)).length)
        updateCounts(formats, 'kind', kind => branches.filter(item => (!kind || item.dataset.format === kind) && (!activePub || item.dataset.pub === activePub)).length)
      }
      for (const option of jump.options) {
        if (option.value) option.hidden = option.disabled = document.getElementById('year-'+option.value).hidden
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

  function inspect({people,events,publishers}) {
    const aside = explorer.querySelector('aside')
    const info = aside.querySelector('.inspector')
    const mobile = matchMedia('(max-width: 900px)')
    const byId = Object.fromEntries(events.map(e=>[e.id,e]))
    const byPerson = Object.fromEntries(people.map(p=>[p.id,p]))
    const byPub = Object.fromEntries(publishers.map(p=>[p.id,p.label]))
    const coverSlug = e => e.cover || e.id
    function storyChain(event) {
      const seen = new Set([event.id])
      const hops = []
      let hop = byId[event.next]
      while (hop && hops.length < 5 && !seen.has(hop.id)) {
        seen.add(hop.id)
        hops.push(`<li><a href="/stories/${hop.id}/">${hop.name}</a></li>`)
        hop = byId[hop.next]
      }
      return hops.length >= 2 ? `<h3>Story chain</h3><ol class="chain">${hops.join('')}</ol>` : ''
    }
    const first = () => branches.find(b=>!b.hidden)?.dataset.story
    function storyMeta(e) {
      if (e.kind !== 'run') return e.year
      const date = document.createElement('span')
      date.textContent = e.span || e.year
      return `${date.innerHTML} <span class="run-badge">Story run</span>`
    }
    const storyLink = e => {
      const image = document.querySelector(`[data-story="${e.id}"] img`)
      const imgHtml = image ? image.outerHTML : `<img src="/issues/${coverSlug(e)}.webp" alt="" loading="lazy" decoding="async">`
      return `<a class="related" href="/stories/${e.id}/">${imgHtml}<span>${e.name}<small>${e.issue} · ${storyMeta(e)}</small></span><b>›</b></a>`
    }
    const personLink = id => `<a class="creator-link" href="/creators/${id}/"><img class="portrait" src="/portraits/${id}.webp" alt="" width="34" height="34" loading="lazy" decoding="async"><span>${byPerson[id].name}</span><b>›</b></a>`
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
      for(const branch of branches) {
        const story = branch.dataset.story
        branch.querySelector('.node').classList.toggle('selected',story===id)
        branch.querySelector('.node').classList.toggle('linked',!e && byId[story].credits.includes(id))
        for(const person of branch.querySelectorAll('.person')){
          person.classList.toggle('selected',person.dataset.person===id)
        }
      }
      aside.hidden=false
      aside.className = (e || connected[0]).pub
      const person = byPerson[id]
      const next = e && byId[e.next]
      const incoming = e ? events.filter(t => t.next === id && t.id !== id) : []
      const partners = e ? [] : [...new Set(connected.flatMap(t=>t.credits))].filter(p=>p!==id)
      const prevId = trail.length > 1 ? trail[trail.length - 2] : null
      const backBtn = prevId ? `<button class="back" type="button" data-trail-back aria-label="Back to ${itemLabel(prevId)}" title="Back to ${itemLabel(prevId)}">←</button>` : ''
      const recent = trail.slice(-4)
      const trailHtml = recent.length > 1
        ? `<nav class="trail" aria-label="Exploration trail">${recent.map((tid, i) => {
            const label = itemLabel(tid)
            if (i === recent.length - 1) return `<span aria-current="page">${label}</span>`
            const trailIdx = trail.length - recent.length + i
            return `<button type="button" data-trail-idx="${trailIdx}">${label}</button><b aria-hidden="true">›</b>`
          }).join('')}</nav>`
        : ''
      info.innerHTML = `<div class="panel-title">${backBtn}<svg aria-hidden="true"><use href="/icons.svg#${e?'book':'people'}"/></svg>${e?'Story details':'Creator details'}</div>` + trailHtml + (e ?
        `<small>${byPub[e.pub]} · ${eraLabel(e.era)} · ${storyMeta(e)}</small><h2>${e.name}</h2><strong>${e.issue}</strong>
        <p>${e.story}</p><a class="full" href="/stories/${id}/">Open story ↗</a>
        <h3>Creators</h3>${connected.map(personLink).join('')}
        <h3>Story connection</h3><p>${e.connection}</p>${next ? storyLink(next) : ''}${storyChain(e)}
        ${incoming.length ? '<h3>Leads here</h3>'+incoming.map(storyLink).join('') : ''}` :
        `<small>${person.role}</small><h2>${person.name}</h2><p>${person.bio}</p><a class="full" href="/creators/${id}/">View profile ↗</a>
        <h3>Stories</h3>${connected.map(storyLink).join('')}
        ${partners.length ? '<h3>Collaborators</h3>'+partners.map(personLink).join('') : ''}`)
      aside.scrollTop=0
    }

    function navigateTo(id, {record = true, scroll = true} = {}) {
      const matches = branches.filter(b => b.dataset.story === id || byId[b.dataset.story].credits.includes(id))
      const branch = matches.find(b => !b.hidden) || matches[0]
      if (!branch) return
      if (branch.hidden) revealBranch(branch)
      show(id, {record})
      if (scroll) {
        const target = branch.querySelector('.selected') || branch.querySelector('.node')
        target?.scrollIntoView({block: mobile.matches ? 'start' : 'center'})
      }
    }

    function close() {
      aside.hidden=true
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
        visible[idx].scrollIntoView({block: 'nearest'})
      }
    })

    explorer.addEventListener('click',ev=>{
      const a=ev.target.closest('a')
      if (!a || a.matches('.full') || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return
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
          origin.scrollIntoView({block:mobile.matches ? 'start' : 'center'})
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

    mobile.onchange=()=>mobile.matches ? close() : show(first(), {record: true, updateUrl: false})

    const initialParams = new URLSearchParams(location.search)
    const initialId = initialParams.get('story') || initialParams.get('creator')
    if (initialId && (byId[initialId] || byPerson[initialId])) {
      navigateTo(initialId, {record: true, scroll: true})
    } else if (!mobile.matches) {
      show(first(), {record: true, updateUrl: false})
    }
  }
}
