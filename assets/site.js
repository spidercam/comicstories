const modal = document.querySelector("#lookup")
const input = modal.querySelector('input')
const results = modal.querySelector('#results')
const count = modal.querySelector('#search-count')
let activeIndex = -1

function visibleResults() {
  return [...results.children].filter(a => !a.hidden)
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
    input.oninput()
  } catch {
    results.textContent = 'Search unavailable. Close and reopen to retry.'
  }
}

input.oninput = () => {
  const query = input.value.trim().toLowerCase()
  let shown = 0
  for (const link of results.children) {
    const match = link.textContent.toLowerCase().includes(query)
    link.hidden = !match
    link.classList.remove('active')
    if (match) shown++
  }
  modal.querySelector('p').hidden = shown > 0
  if (count) count.textContent = shown ? `${shown} ${shown === 1 ? 'result' : 'results'}` : ''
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
function filterGrid() {
  const query = find ? find.value.trim().toLowerCase() : ''
  const cards = document.querySelectorAll('.grid .profile, .grid [data-pub]')
  if (!cards.length) return
  let anyVisible = false
  for (const card of cards) {
    const pubOk = !activePub || !card.dataset.pub || card.dataset.pub === activePub
    const textOk = !query || card.textContent.toLowerCase().includes(query)
    const show = pubOk && textOk
    card.hidden = !show
    if (show) anyVisible = true
  }
  const empty = document.querySelector('#empty')
  if (empty) empty.hidden = anyVisible
}
if (find) {
  find.hidden = false
  find.oninput = filterGrid
}

const filters = document.querySelector('.filters')
let selectPublisher
if (filters) {
  filters.hidden = false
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
    for (const item of document.querySelectorAll('.branch')) item.hidden = !!activePub && item.dataset.pub !== activePub
    filterGrid()
    for (const year of document.querySelectorAll('.axis section')) year.hidden = !year.querySelector('.branch:not([hidden])')
    for (const head of document.querySelectorAll('.era-head')) head.hidden = !document.querySelector(`.branch[data-era="${head.dataset.era}"]:not([hidden])`)
    if (jump) {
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
  if ([...filters.children].some(b=>b.dataset.filter===params.get('pub'))) apply(params.get('pub'))
  selectPublisher = pub => {
    apply(pub)
    const next = new URLSearchParams(location.search)
    if (pub) next.set('pub', pub)
    else next.delete('pub')
    const qs = next.toString()
    history.replaceState(null,'',location.pathname + (qs ? '?'+qs : '') + location.hash)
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
    const coverSlug = id => id === 'namor' ? 'torch' : id === 'arrow' ? 'aquaman' : id === 'catwoman' ? 'joker' : id
    const first = () => branches.find(b=>!b.hidden)?.dataset.story
    const storyLink = e => {
      const image = document.querySelector(`[data-story="${e.id}"] img`)
      const imgHtml = image ? image.outerHTML : `<img src="/issues/${coverSlug(e.id)}.webp" alt="" loading="lazy" decoding="async">`
      return `<a class="related" href="/stories/${e.id}/">${imgHtml}<span>${e.name}<small>${e.issue} · ${e.year}</small></span><b>›</b></a>`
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
        `<small>${byPub[e.pub]} · ${e.era[0].toUpperCase() + e.era.slice(1) + ' Age'} · ${e.year}</small><h2>${e.name}</h2><strong>${e.issue}</strong>
        <p>${e.story}</p><a class="full" href="/stories/${id}/">Open story ↗</a>
        <h3>Creators</h3>${connected.map(personLink).join('')}
        <h3>Story connection</h3><p>${e.connection}</p>${storyLink(next)}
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
      if (branch.hidden) selectPublisher('')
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
      if (branch.hidden) selectPublisher('')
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
