import test from 'node:test'
import assert from 'node:assert/strict'
import atlas from '../dist/connections.json' with { type: 'json' }
import { catalog } from '../assets/recommendations.js'

const { picks, recommend, search } = catalog(atlas)
const pick = key => picks.get(key)

test('every favorite produces distinct, explained matches and never recommends itself', () => {
  for (const e of atlas.events) assert.ok(pick('story:' + e.id))
  for (const p of atlas.people) assert.ok(pick('creator:' + p.id))
  for (const ch of atlas.characters) assert.ok(pick('character:' + ch.id))
  for (const p of picks.values()) {
    const results = recommend([p])
    assert.ok(results.length, p.key)
    assert.equal(new Set(results.map(r => r.e.id)).size, results.length)
    for (const { e, reasons } of results) {
      assert.notEqual(p.key, 'story:' + e.id)
      assert.ok(reasons.length && reasons.every(r => r && !r.includes('undefined')))
    }
  }
})

test('manga searches accept keyboard spellings and preserve shared credits', () => {
  for (const query of ['Hunter x Hunter', 'Hunter × Hunter']) {
    assert.equal(search(query, [])[0].key, 'story:hunter')
  }
  assert.equal(search('Kohei Horikoshi', [])[0].key, 'creator:horikoshi')
  for (const id of ['urasawa', 'nagasaki']) {
    assert.ok(pick('creator:' + id).works.some(e => e.id === 'billybat'))
  }
})

test('title and issue searches distinguish favorites and group volume variants', () => {
  for (const key of ['title:Marvel:avengers', 'title:DC:batman']) {
    const series = atlas.series.find(item => item.key === key)
    assert.deepEqual(pick(key).works.map(e => e.id), series.works)
  }
  assert.ok(pick('title:Marvel:avengers').works.some(e => e.issue.startsWith('Avengers Vol.')))
  assert.ok(pick('title:DC:batman').works.filter(e => e.issue === 'Batman #1').length > 1)
  assert.ok(pick('title:Marvel:daredevil').works.some(e => e.issue.includes('Vol.')))
  assert.ok(search('Spider Man #50', []).some(p => p.detail.includes('#50')))
  assert.ok(search('batman', []).some(p => p.key === 'title:DC:batman'))
  assert.ok(search('batman', []).some(p => p.key === 'story:batman'))
  assert.ok(search('batman', []).some(p => p.key === 'character:batman'))
})

test('series pages and Discover share manga run picks and tolerate typos', () => {
  for (const key of ['title:Manga:dragonball', 'title:Manga:naruto', 'title:Manga:onepiece', 'title:Manga:sailormoon']) {
    assert.ok(pick(key), key)
    assert.ok(pick(key).works.length > 1, key)
  }
  assert.equal(search('batmn', [])[0].key.startsWith('character:') || search('batmn', []).some(p => p.name === 'Batman'), true)
  assert.ok(search('batmn', []).some(p => p.name === 'Batman'))
  assert.ok(!search('goku', []).some(p => p.key === 'character:ichigo'))
  assert.ok(!search('image', []).some(p => p.key === 'story:nausicaa'))
  assert.equal(search('horror', [])[0].key, 'tag:horror')
  assert.ok(search('clark kent', []).some(p => p.key === 'character:superman'))
})

test('editorial links, blended favorites, corrected credits and publisher filters', () => {
  const watch = pick('story:watch')
  const moore = pick('creator:moore')
  assert.ok(recommend([watch]).some(r => r.reasons.includes(watch.works[0].connection)))
  assert.ok(recommend([watch, moore])[0].reasons.includes('By Alan Moore'))
  const outside = recommend([watch], true)
  assert.ok(outside.length && outside.every(r => r.e.pub !== 'DC'))
  assert.ok(!pick('creator:mignola').works.some(e => e.id === 'headlopper'))
  assert.ok(pick('creator:maclean').works.some(e => e.id === 'headlopper'))
  assert.ok(pick('creator:valentino').works.some(e => e.id === 'shadowhawk'))
  assert.ok(pick('creator:camp').works.some(e => e.id === 'ultimates24'))
  assert.ok(pick('character:captain-marvel').works.some(e => e.id === 'capmarvel12'))
})
