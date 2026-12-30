import {people,events,publishers,creditRole} from '../content/atlas.mjs'
import {writeFileSync} from 'node:fs'

const pages = []
let search = ''
function add(slug,title,body,terms='') {
  pages.push({slug,title,body})
  if(terms) search += `<a href="/${slug}">${title} <small>${terms}</small></a>`
}
const icon = name => `<svg aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`
const creator = id => `<a href="/creators/${id}/">${people[id][0]}</a>`
const art = e => `<img src="/issues/${({namor:'torch', arrow:'aquaman'})[e.id] || e.id}.webp" alt="">`
const link = e => `/stories/${e.id}/`
const node = (e, { summary = false, tag = 'h3' } = {}) => `<a class="node ${e.pub}" href="${link(e)}" data-pub="${e.pub}">${art(e)}<div><small>${publishers[e.pub]}${summary ? "" : " · "+e.year}</small><${tag}>${e.name}</${tag}><span>${e.issue}</span>${summary ? `<p>${e.summary}</p>` : ""}</div></a>`
const years = [...new Set(events.map(e=>e.year))]
const filters = `<div class="filters" role="group" aria-label="Publisher" hidden><button aria-pressed="true" data-filter="">All</button>${Object.entries(publishers).map(([key,label])=>`<button aria-pressed="false" data-filter="${key}">${label}</button>`).join('')}</div>`
const jump = `<label class="year" hidden>${icon("calendar")}<select aria-label="Jump to year" id="year"><option value="">Jump to year</option>${years.map(y=>`<option>${y}</option>`).join('')}</select>${icon("chevron")}</label>`
const heading = text => `<div id="timeline" class="bar">${text==='Timeline' ? '<h2>Timeline</h2>' : '<h1>Stories</h1>'}${filters}${text==='Timeline'?jump:''}</div>`
const personNode = (id,event) => {
  const [name] = people[id]
  const role = creditRole(event,id)
  const icon = role.startsWith('Writer')
    ? '<path d="m15 4 5 5-8 10-10 3 3-10zM2 22l7-7M14 5l3-3 5 5-3 3"/><circle cx="10" cy="14" r="1.5"/>'
    : '<path d="M3 21l1-6L17 2l5 5L9 20zM14 5l5 5M4 15l5 5"/>'
  return `<a class="person" data-person="${id}" href="/creators/${id}/"><svg aria-hidden="true" viewBox="0 0 24 24">${icon}</svg><span>${role}</span><strong>${name}</strong></a>`
}
const branch = e => `<div class="branch ${e.pub}" data-story="${e.id}" data-pub="${e.pub}">
  ${node(e,{ summary:true })}
  <div class="credits">${e.credits.map(id=>personNode(id,e)).join('')}</div>
</div>`
const timeline = heading('Timeline') + `
<div class="explorer">
<div class="axis">${years.map(y=>`<section id="year-${y}"><h3>${y}</h3>${events.filter(e=>e.year===y).map(branch).join('')}</section>`).join('')}</div>
<aside hidden aria-label="Connection details"><button class="close" aria-label="Close details">${icon("close")}</button><div class="inspector" aria-live="polite"></div></aside>
</div>
<p class="note">Years follow issue cover dates. DC includes its predecessor publishers. Timely was the early home of Marvel Comics. Dell published the Disney stories.</p>`
const fan = ids => `<div class="fan" aria-hidden="true">${ids.map(id=>`<img alt="" src="/issues/${id}.webp">`).join('')}</div>`
const banner = `<div class="banner">
  ${fan(['flash','batman','superman'])}
  <div class="intro">
    <span class="era">${icon('book')}${years[0]} – ${years.at(-1)}</span>
    <h1>The Golden Age</h1>
    <p>Explore the early heroes of DC and Marvel and the Disney adventures of Carl Barks.</p>
  </div>
  ${fan(['bear','torch','cap'])}
</div>`
add('','The Golden Age',banner+timeline)
add('timeline/','Golden Age timeline',banner+timeline)
add('stories/','Stories',heading('Stories')+`<div class="grid">${events.map(e=>node(e,{tag:'h2'})).join('')}</div>`)
const profile = ([id,[name,role]]) => {
 const works=events.filter(e=>e.credits.includes(id))
 return `<a class="profile" href="/creators/${id}/"><div class="stack">${works.slice(0,3).map(art).join('')}</div><div><small>${role}</small><h2>${name}</h2><span>${works.length} ${works.length===1?'story':'stories'} · ${works[0].year}${works.at(-1).year===works[0].year?'':'–'+works.at(-1).year}</span></div></a>`
}
add('creators/','Creators','<div class="bar"><h1>Creators</h1><input class="find" type="search" aria-label="Filter creators" placeholder="Filter by name or role…" hidden></div><p id="empty" hidden>No matching creators.</p><div class="grid">'+Object.entries(people).sort((a,b)=>a[1][0].localeCompare(b[1][0])).map(profile).join('')+'</div>')
for(const [id,[name,role,bio]] of Object.entries(people)){
 const works=events.filter(e=>e.credits.includes(id))
 const partners=[...new Set(works.flatMap(e=>e.credits))].filter(p=>p!==id)
 add('creators/'+id+'/',name,`<article><a href="/creators/">← Creators</a><small>${role}</small><h1>${name}</h1><p>${bio}</p>
 <h2>Stories</h2>${works.map(node).join('')}${id==='kirby'?'<a href="/four/">Later work · Fantastic Four (1961) →</a>':''}
 ${partners.length ? '<h2>Collaborators</h2>'+partners.map(creator).join(' · ') : ''}</article>`,role+' · '+works.map(e=>e.name).join(' · '))
}
for(const e of events){
 const next=events.find(n=>n.id===e.next)
 add('stories/'+e.id+'/',e.name,`<article><a href="/#year-${e.year}">← Timeline</a><div class="detail ${e.pub}">${art(e)}<div><small>${publishers[e.pub]} · ${e.year}</small><h1>${e.name}</h1><strong>${e.issue}</strong><p>${e.summary}</p></div></div>
 <h2>Creators</h2><div class="credits">${e.credits.map(id=>personNode(id,e)).join('')}</div>
 <h2>Inside the story</h2><p>${e.story}</p>
 <a href="${e.source}">Further reading ↗</a> ${e.id==='superman'?' · <a href="/superman/">Look closer at the cover →</a>':''}
 <h2>Follow the connection</h2><p>${e.connection}</p>${node(next)}</article>`,[e.issue,e.year,publishers[e.pub],e.id==='bear'?'Donald Duck Scrooge McDuck':e.id==='scrooge'?'Scrooge McDuck':null,...e.credits.map(i=>people[i][0])].filter(Boolean).join(' · '))
}
add('library/','Library','<h1>Library</h1><p>Further reading across American comics and Japanese manga.</p><div class="shelf">'+[['cover','Two worlds, one page'],['superman','The birth of Superman'],['atom','Astro Boy takes flight'],['four','Drawing the Fantastic Four'],['hagio','Moto Hagio’s quiet revolution']].map(([id,title])=>`<a class="essay" href="/${id}/"><img src="/${id}.webp" alt=""><h2>${title}</h2></a>`).join('')+'</div>')
writeFileSync('dist/atlas.json',JSON.stringify(pages))
writeFileSync('dist/links.html',search)

writeFileSync('dist/connections.json', JSON.stringify({people,events,publishers}))
