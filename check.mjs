import {existsSync, readFileSync, readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const pages = readdirSync('dist',{recursive:true}).filter(file=>file.endsWith('.html'))
assert(pages.length >= 11)
for(const file of pages) {
  const html = readFileSync('dist/'+file,'utf8')
  assert(!/@[a-z]+/.test(html),file)
  for(const [,link] of html.matchAll(/(?:href|src)=["'](\/[^"'#]*)/g)){
    assert(existsSync('dist'+link+(link.endsWith('/')?'index.html':'')),file+' → '+link)
  }
}
console.log('Verified local links and templates in',pages.length,'HTML files')

import {events,people} from './content/atlas.mjs'
const home = readFileSync('dist/index.html','utf8')
assert.equal(new Set(events.map(e=>e.id)).size,events.length)
for(const event of events){
  const url = '/stories/'+event.id+'/'
  assert(home.includes(url))
  const page=readFileSync('dist'+url+'index.html','utf8')
  assert(page.includes('/stories/'+event.next+'/'))
  for(const id of event.credits){
    assert(page.includes('/creators/'+id+'/'))
    assert(readFileSync('dist/creators/'+id+'/index.html','utf8').includes(url))
  }
}
assert.equal(new Set(events.flatMap(e=>e.credits)).size,Object.keys(people).length)
