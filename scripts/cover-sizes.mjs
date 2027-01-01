import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

function webpSize(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('not a WebP file')
  }
  const chunk = buf.toString('ascii', 12, 16)
  if (chunk === 'VP8X') {
    return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) }
  }
  if (chunk === 'VP8 ') {
    return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff }
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21)
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 }
  }
  throw new Error(`unsupported WebP chunk ${chunk}`)
}

async function collect(dir) {
  const sizes = {}
  for (const name of await readdir(dir)) {
    if (!name.endsWith('.webp')) continue
    const slug = name.slice(0, -5)
    sizes[slug] = webpSize(await readFile(join(dir, name)))
  }
  return sizes
}

const issues = await collect('assets/issues')
await writeFile('content/cover-sizes.json', JSON.stringify(issues) + '\n')
console.log(`Wrote ${Object.keys(issues).length} cover sizes`)
