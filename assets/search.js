export const foldTitle = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('×', 'x')
export const fold = text => foldTitle(text).replace(/[^\p{L}\p{N}]/gu, ' ')
export const compact = text => fold(text).replaceAll(' ', '')

export function similar(word, token) {
  if (Math.abs(word.length - token.length) > 1) return false
  let i = 0
  while (i < word.length && word[i] === token[i]) i++
  if (word.length > token.length) return word.slice(i + 1) === token.slice(i)
  if (word.length < token.length) return word.slice(i) === token.slice(i + 1)
  return word.slice(i + 1) === token.slice(i + 1) ||
    (word[i] === token[i + 1] && word[i + 1] === token[i] && word.slice(i + 2) === token.slice(i + 2))
}

export function collectCompounds(title, compounds) {
  for (const part of title.match(/[\p{L}]+(?:-[\p{L}]+)+/gu) || []) {
    const phrase = fold(part)
    compounds.set(phrase.replaceAll(' ', ''), phrase)
  }
}

export function tokenize(value, compounds = new Map()) {
  return fold(value).trim().split(/ +/).filter(Boolean)
    .flatMap(token => compounds.get(token)?.split(' ') || token)
}

export function titleKey(name) {
  return fold(name).replace(/^the /, '').trim()
}

export function prepareFields(title, metadata = '') {
  const name = fold(title)
  const meta = metadata ? fold(metadata) : ''
  return {
    name,
    words: name.split(/ +/).filter(Boolean),
    metadata: meta,
    metaWords: meta ? meta.split(/ +/).filter(Boolean) : [],
    bare: titleKey(title)
  }
}

export function rankFields(title, metadata, tokens, prepared) {
  const name = prepared?.name ?? fold(title)
  const words = prepared?.words ?? name.split(/ +/).filter(Boolean)
  const meta = prepared?.metadata ?? fold(metadata)
  const metaWords = prepared?.metaWords ?? meta.split(/ +/).filter(Boolean)
  const terms = [...tokens]
  let score = 0
  for (const token of tokens) {
    if (words.includes(token)) score += 4
    else if (words.some(w => w.startsWith(token))) score += 3
    else if (name.includes(token) && token.length > 2) score += 2
    else if (metaWords.includes(token)) score += 1
    else {
      if (token.length < 4 || /\d/.test(token)) return
      const typo = words.find(w => similar(w, token)) || metaWords.find(w => similar(w, token))
      if (!typo) return
      terms.push(typo)
    }
  }
  const phrase = tokens.join(' ')
  const bare = prepared?.bare ?? titleKey(title)
  if (name.trim() === phrase || bare === phrase) score += 20
  else if (name.startsWith(phrase) || bare.startsWith(phrase)) score += 10
  return { score, terms }
}

export function textMatches(text, query, compounds = new Map()) {
  const tokens = tokenize(query, compounds)
  if (!tokens.length) return true
  return !!rankFields(text, '', tokens)
}
