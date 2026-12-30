const filters = document.querySelector('.filters')
if (filters) {
  filters.hidden = false
  filters.onclick = ({target}) => {
    if (!target.matches('button')) return
    for (const button of filters.children) button.setAttribute('aria-pressed', button === target)
    for (const card of document.querySelectorAll('.card')) {
      card.hidden = target.textContent !== 'All' && card.dataset.group !== target.textContent
    }
  }
}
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
