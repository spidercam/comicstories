export function editionLink(book) {
  const link = document.createElement('a')
  link.className = 'edition-link'
  link.href = `https://www.amazon.com/dp/${book.amazon_asin}/ref=nosim?tag=comicstories-20`
  link.target = '_blank'
  link.rel = 'sponsored noopener noreferrer'
  const details = document.createElement('small')
  details.textContent = book.format + ' · Amazon ↗'
  link.append(book.title, ' ', details)
  return link
}
