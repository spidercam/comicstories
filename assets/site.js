const modal = document.querySelector("#lookup")
const input = modal.querySelector('input')
const results = modal.querySelector('#results')
document.querySelector('#search').onclick = async () => {
  modal.showModal()
  if (results.childElementCount) return
  try {
    const response = await fetch('/search/')
    if (!response.ok) throw Error()
    results.innerHTML = '<a href="/cover/">Two worlds, one page<small>Superheroes · Manga</small></a>' + await response.text()
    input.oninput()
  } catch {
    results.textContent = 'Search unavailable. Close and reopen to retry.'
  }
}
input.oninput = () => {
  for (const link of results.children) {
    link.hidden = !link.textContent.toLowerCase().includes(input.value.trim().toLowerCase())
  }
  modal.querySelector('p').hidden = !!results.querySelector('a:not([hidden])')
}
document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !event.target.matches('input,textarea,select') && !modal.open) {
    event.preventDefault()
    document.querySelector('#search').click()
  }
})
modal.addEventListener('click', event => {
  if (event.target === modal) modal.close()
})
const find = document.querySelector('.find')
if (find) {
  find.hidden = false
  const profiles = document.querySelectorAll('.profile')
  find.oninput = () => {
    for (const card of profiles) card.hidden = !card.textContent.toLowerCase().includes(find.value.trim().toLowerCase())
    document.querySelector('#empty').hidden = !!document.querySelector('.profile:not([hidden])')
  }
}
const current = location.pathname === '/' ? '/timeline/' : location.pathname
for (const item of document.querySelectorAll('nav a')) {
  if (current.startsWith(item.pathname) || (item.pathname === '/library/' && document.querySelector('article .tag'))) item.setAttribute('aria-current','page')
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
    for (const button of filters.children) button.setAttribute('aria-pressed', button.dataset.filter === pub)
    for (const item of document.querySelectorAll('.branch, .grid [data-pub]')) item.hidden = !!pub && item.dataset.pub !== pub
    for (const year of document.querySelectorAll('.axis section')) year.hidden = !year.querySelector('.branch:not([hidden])')
    if (jump) for (const option of jump.options) {
      if (option.value) option.hidden = option.disabled = document.getElementById('year-'+option.value).hidden
    }
    document.dispatchEvent(new Event("filterchange"))
  }
  const params = new URLSearchParams(location.search)
  if ([...filters.children].some(b=>b.dataset.filter===params.get('pub'))) apply(params.get('pub'))
  selectPublisher = pub => {
    apply(pub)
    history.replaceState(null,'',location.pathname + (pub ? '?pub='+pub : '') + location.hash)
  }
  filters.onclick = ({target}) => {
    if (target.matches('button')) selectPublisher(target.dataset.filter)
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
    const first = () => branches.find(b=>!b.hidden).dataset.story
    const storyLink = e => {
      const image = document.querySelector(`[data-story="${e.id}"] img`)
      return `<a class="related" href="/stories/${e.id}/">${image.outerHTML}<span>${e.name}<small>${e.issue} · ${e.year}</small></span><b>›</b></a>`
    }
    const personLink = id => `<a href="/creators/${id}/">${people[id][0]} <b>›</b></a>`
    let origin
    function show(id) {
      const e = byId[id]
      const connected = e ? e.credits : events.filter(t=>t.credits.includes(id))
      for(const branch of branches) {
        const story = branch.dataset.story
        branch.querySelector('.node').classList.toggle('selected',story===id)
        branch.querySelector('.node').classList.toggle('linked',!e && byId[story].credits.includes(id))
        for(const person of branch.querySelectorAll('.person')){
          person.classList.toggle('selected',person.dataset.person===id)
          person.classList.toggle('linked',story===id)
        }
      }
      aside.hidden=false
      aside.className = (e || connected[0]).pub
      const [name,role,bio] = people[id] || []
      const next = e && byId[e.next]
      const partners = e ? [] : [...new Set(connected.flatMap(t=>t.credits))].filter(p=>p!==id)
      info.innerHTML = `<div class="panel-title"><svg aria-hidden="true"><use href="/icons.svg#${e?'book':'people'}"/></svg>${e?'Story details':'Creator details'}</div>` + (e ?
        `<small>${publishers[e.pub]} · ${e.year}</small><h2>${e.name}</h2><strong>${e.issue}</strong>
        <p>${e.story}</p><a class="full" href="/stories/${id}/">Open story ↗</a>
        <h3>Creators</h3>${connected.map(personLink).join('')}
        <h3>Story connection</h3><p>${e.connection}</p>${storyLink(next)}` :
        `<small>${role}</small><h2>${name}</h2><p>${bio}</p><a class="full" href="/creators/${id}/">View profile ↗</a>
        <h3>Stories</h3>${connected.map(storyLink).join('')}
        ${partners.length ? '<h3>Collaborators</h3>'+partners.map(personLink).join('') : ''}`)
      aside.scrollTop=0
    }
    function close() {
      aside.hidden=true
      explorer.querySelectorAll('.selected,.linked').forEach(n=>n.classList.remove('selected','linked'))
      origin?.focus({preventScroll:true})
    }
    aside.querySelector('button').onclick=close
    document.addEventListener('click', ev=>{
      if(!modal.open && mobile.matches && !aside.hidden && !ev.composedPath().includes(aside)){
        ev.preventDefault()
        ev.stopPropagation()
        close()
      }
    },true)
    document.addEventListener('keydown',ev=>{
      if(modal.open || aside.hidden || ev.defaultPrevented) return
      if(ev.key==='Escape') close()
      if(mobile.matches && ev.key==='Tab'){
        const first=aside.querySelector('button'), last=info.lastElementChild
        if(ev.shiftKey && document.activeElement===first){ev.preventDefault();last.focus()}
        else if(!ev.shiftKey && document.activeElement===last){ev.preventDefault();first.focus()}
      }
    })
    explorer.addEventListener('click',ev=>{
      const a=ev.target.closest('a')
      if (!a || a.matches('.full') || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return
      const id=a.pathname.split('/')[2]
      if (!people[id] && !byId[id]) return
      ev.preventDefault()
      const fromPanel = aside.contains(a)
      if (!fromPanel) origin=a
      const matches=branches.filter(b=>b.dataset.story===id || byId[b.dataset.story].credits.includes(id))
      const branch=matches.find(b=>!b.hidden) || matches[0]
      if (branch.hidden) selectPublisher('')
      show(id)
      if (mobile.matches || fromPanel) {
        aside.querySelector('button').focus({preventScroll:true})
        if (fromPanel) {
          origin = branch.querySelector('.selected')
          origin.scrollIntoView({block:mobile.matches ? 'start' : 'center'})
        }
      }
    })
    document.addEventListener('filterchange',()=>{
      if(!mobile.matches) show(first())
    })
    mobile.onchange=()=>mobile.matches ? close() : show(first())
    if(!mobile.matches) show(first())
  }
}
modal.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    modal.close()
  }
})
