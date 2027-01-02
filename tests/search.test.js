import test from 'node:test'
import assert from 'node:assert/strict'
import {
  collectCompounds,
  compact,
  fold,
  foldTitle,
  prepareFields,
  rankFields,
  similar,
  textMatches,
  titleKey,
  tokenize
} from '../assets/search.js'

test('foldTitle, fold, and compact normalize case, diacritics, multiplication signs, and punctuation', () => {
  assert.equal(foldTitle('Hunter × Hunter'), 'hunter x hunter')
  assert.equal(foldTitle('Kōhei Horikoshi'), 'kohei horikoshi')
  assert.equal(fold('Spider-Man: Blue!'), 'spider man  blue ')
  assert.equal(fold('X-Men #1 (1963)'), 'x men  1  1963 ')
  assert.equal(compact('Spider-Man: Blue!'), 'spidermanblue')
})

test('titleKey strips leading "the " and trims whitespace', () => {
  assert.equal(titleKey('The Amazing Spider-Man'), 'amazing spider man')
  assert.equal(titleKey('The Dark Knight Returns'), 'dark knight returns')
  assert.equal(titleKey('Watchmen'), 'watchmen')
})

test('similar allows single-character edits and adjacent transpositions only', () => {
  assert.equal(similar('batman', 'batmn'), true)
  assert.equal(similar('batman', 'batmann'), true)
  assert.equal(similar('batman', 'batmen'), true)
  assert.equal(similar('batman', 'batamn'), true)
  assert.equal(similar('batman', 'bat'), false)
  assert.equal(similar('batman', 'superm'), false)
  assert.equal(similar('batman', 'btaamn'), false)
})

test('collectCompounds and tokenize expand hyphenated compounds when typed joined', () => {
  const compounds = new Map()
  collectCompounds('Spider-Man & X-Men', compounds)
  assert.equal(compounds.get('spiderman'), 'spider man')
  assert.equal(compounds.get('xmen'), 'x men')
  assert.deepEqual(tokenize('spiderman 1962', compounds), ['spider', 'man', '1962'])
  assert.deepEqual(tokenize('  Hunter × Hunter  ', compounds), ['hunter', 'x', 'hunter'])
  assert.deepEqual(tokenize('   ', compounds), [])
})

test('prepareFields and rankFields produce identical rankings and prioritize exact > prefix > word > metadata > typo', () => {
  const exact = rankFields('Batman', 'DC Comics', ['batman'], prepareFields('Batman', 'DC Comics'))
  const bareExact = rankFields('The Batman', 'DC Comics', ['batman'], prepareFields('The Batman', 'DC Comics'))
  const prefix = rankFields('Batman: Year One', 'DC Comics', ['batman'], prepareFields('Batman: Year One', 'DC Comics'))
  const word = rankFields('All-Star Batman', 'DC Comics', ['batman'], prepareFields('All-Star Batman', 'DC Comics'))
  const meta = rankFields('Detective Comics #27', 'Batman DC Comics', ['batman'], prepareFields('Detective Comics #27', 'Batman DC Comics'))
  const typo = rankFields('Batman', 'DC Comics', ['batmn'], prepareFields('Batman', 'DC Comics'))

  assert.ok(exact && bareExact && prefix && word && meta && typo)
  assert.equal(exact.score, bareExact.score)
  assert.ok(exact.score > prefix.score)
  assert.ok(prefix.score > word.score)
  assert.ok(word.score > meta.score)
  assert.ok(typo.terms.includes('batman'))

  // Prepared and unprepared calls produce identical results.
  const unprepared = rankFields('Batman: Year One', 'DC Comics', ['batman'])
  assert.deepEqual(prefix, unprepared)
})

test('rankFields rejects short or numeric typos and non-matching tokens', () => {
  assert.equal(rankFields('Batman', 'DC Comics', ['bat', 'zzz']), undefined)
  assert.equal(rankFields('Action Comics #1', '1938', ['1939']), undefined)
  assert.equal(rankFields('Batman', 'DC Comics', ['xyz']), undefined)
})

test('textMatches handles empty queries, compounds, and multi-token matching', () => {
  const compounds = new Map()
  collectCompounds('Spider-Man', compounds)
  assert.equal(textMatches('Anything', ''), true)
  assert.equal(textMatches('Amazing Fantasy #15 Spider-Man', 'spiderman 15', compounds), true)
  assert.equal(textMatches('Amazing Fantasy #15 Spider-Man', 'batman', compounds), false)
})
