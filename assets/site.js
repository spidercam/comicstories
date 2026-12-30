const modal = document.querySelector('dialog')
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
const current = location.pathname === '/' ? '/timeline/' : location.pathname
for (const item of document.querySelectorAll('nav a')) {
  if (current.startsWith(item.pathname)) item.setAttribute('aria-current','page')
}
const filters = document.querySelector('.filters')
if (filters) {
  filters.hidden = false
  function apply(pub) {
    for (const button of filters.children) button.setAttribute('aria-pressed', button.dataset.filter === pub)
    for (const item of document.querySelectorAll('.branch, .grid [data-pub]')) item.hidden = !!pub && item.dataset.pub !== pub
    for (const year of document.querySelectorAll('.axis section')) year.hidden = !year.querySelector('.branch:not([hidden])')
    document.dispatchEvent(new Event("filterchange"))
  }
  const params = new URLSearchParams(location.search)
  if (['DC','Timely'].includes(params.get('pub'))) apply(params.get('pub'))
  filters.onclick = ({target}) => {
    if (!target.matches('button')) return
    const pub = target.dataset.filter
    apply(pub)
    history.replaceState(null,'',location.pathname + (pub ? '?pub='+pub : '') + location.hash)
  }
}

const explorer = document.querySelector('.explorer')
if (explorer) {
  const branches = [...explorer.querySelectorAll('.branch')]
  function draw(branch) {
    if (branch.hidden) return
    const svg = branch.querySelector('svg')
    const box = svg.getBoundingClientRect()
    const mid = el => {
      const rect = el.getBoundingClientRect()
      return rect.top + rect.height / 2 - box.top
    }
    const y = mid(branch.querySelector('.node'))
    const x = box.width
    svg.innerHTML = [...branch.querySelectorAll('.person')].map(person => {
      const end = mid(person)
      return `<g data-edge="${person.dataset.person}"><path d="M0 ${y} C${x*.48} ${y} ${x*.52} ${end} ${x} ${end}"/><circle cx="${x}" cy="${end}" r="3"/></g>`
    }).join('') + `<circle cy="${y}" r="4"/>`
  }
  const observer = new ResizeObserver(entries => entries.forEach(entry=>draw(entry.target)))
  for (const branch of branches) observer.observe(branch)
  fetch('/connections.json').then(r=>r.json()).then(inspect).catch(()=> {
    // The static links still open full pages offline.
    explorer.querySelector('aside').hidden = true
  })

  function inspect({people,events}) {
    const aside = explorer.querySelector('aside')
    const info = aside.querySelector('.inspector')
    const mobile = matchMedia('(max-width: 900px)')
    const byId = Object.fromEntries(events.map(e=>[e.id,e]))
    const first = () => branches.find(b=>!b.hidden).dataset.story
    const storyLink = e => `<a href="/stories/${e.id}/">${e.name} · ${e.year} <b>→</b></a>`
    const personLink = id => `<a href="/creators/${id}/">${people[id][0]} <b>→</b></a>`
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
        branch.dataset.focus = story===id ? 'all' : id
      }
      aside.hidden=false
      aside.className = (e || connected[0]).pub
      const [name,role,bio] = people[id] || []
      const next = e && byId[e.next]
      info.innerHTML = e ?
        `<small>${e.pub==='DC'?'DC Comics':'Timely / Marvel'} · ${e.year}</small><h2>${e.name}</h2><strong>${e.issue}</strong>
        <p>${e.summary}</p><a class="full" href="/stories/${id}/">Explore story ↗</a>
        <h4>Creators</h4>${connected.map(personLink).join('')}
        <h4>Story connection</h4><p>${e.connection}</p>${storyLink(next)}` :
        `<small>${role}</small><h2>${name}</h2><p>${bio}</p><a class="full" href="/creators/${id}/">View profile ↗</a>
        <h4>Stories</h4>${connected.map(storyLink).join('')}
        <h4>Collaborators</h4>${[...new Set(connected.flatMap(t=>t.credits))].filter(p=>p!==id).map(personLink).join('')}`
      aside.scrollTop=0
    }
    function close() {
      aside.hidden=true
      explorer.querySelectorAll('.selected,.linked').forEach(n=>n.classList.remove('selected','linked'))
      branches.forEach(b=>delete b.dataset.focus)
      origin?.focus({preventScroll:true})
    }
    aside.querySelector('button').onclick=close
    document.addEventListener('click', ev=>{
      if(mobile.matches && !aside.hidden && !ev.composedPath().includes(aside)){
        ev.preventDefault()
        ev.stopPropagation()
        close()
      }
    },true)
    document.addEventListener('keydown',ev=>{
      if(modal.open || aside.hidden) return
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
      const branch=branches.find(b=>b.dataset.story===id || byId[b.dataset.story].credits.includes(id))
      if (branch.hidden) filters.querySelector('[data-filter=""]').click()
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
