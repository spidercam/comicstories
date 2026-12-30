import {existsSync, readFileSync, readdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const pages = readdirSync('dist', {recursive: true}).filter(file => file.endsWith('.html'))
assert(pages.length >= 11)
for (const file of pages) {
  const html = readFileSync('dist/' + file, 'utf8')
  assert(!/@[a-z]+/.test(html), file)
  if (file !== 'search/index.html') {
    assert(html.includes('id="theme"'), file)
    assert(html.includes('/theme.js') && html.indexOf('/theme.js') < html.indexOf('/style.css'), file)
    assert(html.includes('name="description"'), file)
    const ogImg = html.match(/property="og:image"\s+content="https:\/\/www\.comicstories\.org\/([^"]+)"/)
    assert(ogImg && existsSync('dist/' + ogImg[1]), file + ' → og:image')
  }
  for (const [, link] of html.matchAll(/(?:href|src)=["'](\/[^"'#]*)/g)) {
    assert(existsSync('dist' + link + (link.endsWith('/') ? 'index.html' : '')), file + ' → ' + link)
  }
}
console.log('Verified local links and templates in', pages.length, 'HTML files')

const atlas = JSON.parse(readFileSync('content/atlas.json', 'utf8'))
const {publishers, people, events} = atlas
const pubIds = new Set(publishers.map(p => p.id))
const personIds = new Set(people.map(p => p.id))
const home = readFileSync('dist/index.html', 'utf8')
assert.equal(new Set(events.map(e => e.id)).size, events.length)
for (const event of events) {
  const url = '/stories/' + event.id + '/'
  assert(home.includes(url))
  const page = readFileSync('dist' + url + 'index.html', 'utf8')
  assert(page.includes('/stories/' + event.next + '/'))
  for (const id of event.credits) {
    assert(page.includes('/creators/' + id + '/'))
    assert(readFileSync('dist/creators/' + id + '/index.html', 'utf8').includes(url))
  }
}
assert.equal(new Set(events.flatMap(e => e.credits)).size, people.length)
for (const person of people) {
  const creatorPage = readFileSync('dist/creators/' + person.id + '/index.html', 'utf8')
  assert(creatorPage.includes('/portraits/' + person.id + '.webp'), person.id + ' portrait')
}
const map = JSON.parse(readFileSync('dist/connections.json', 'utf8'))
assert.deepEqual(map, {publishers, people, events})
assert.deepEqual(events.map(e => e.year), events.map(e => e.year).sort((a, b) => a - b))
for (const event of events) {
  assert(pubIds.has(event.pub))
  assert(home.includes('data-filter="' + event.pub + '"'))
  assert(home.includes('id="year-' + event.year + '"'))
  assert(event.credits.every(id => personIds.has(id)))
}
for (const file of ['dist/index.html', 'dist/timeline/index.html']) {
  const html = readFileSync(file, 'utf8')
  const branches = html.split('data-story="').slice(1)
  assert.equal(branches.length, events.length)
  for (const branch of branches) {
    const event = events.find(e => branch.startsWith(e.id + '"'))
    assert.deepEqual([...branch.matchAll(/data-person="([^"]+)"/g)].map(m => m[1]), event.credits)
  }
}

const sitemap = readFileSync('dist/sitemap.xml', 'utf8')
const robots = readFileSync('dist/robots.txt', 'utf8')
assert(robots.includes('Sitemap: https://www.comicstories.org/sitemap.xml'))
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
const expectedUrls = pages
  .filter(f => f !== '404.html' && f !== 'search/index.html')
  .map(f => 'https://www.comicstories.org/' + (f === 'index.html' ? '' : f.replace(/index\.html$/, '')))
assert.deepEqual(new Set(sitemapUrls), new Set(expectedUrls))
assert.equal(sitemapUrls.length, expectedUrls.length)
