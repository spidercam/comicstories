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
    for (const item of document.querySelectorAll('[data-pub]')) item.hidden = !!pub && item.dataset.pub !== pub
    for (const year of document.querySelectorAll('.axis section')) year.hidden = !year.querySelector('.node:not([hidden])')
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
