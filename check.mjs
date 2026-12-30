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
