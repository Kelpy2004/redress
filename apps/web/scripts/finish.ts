import { createHash } from 'node:crypto'
import { glob, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { brotliCompress } from 'node:zlib'
import { withPolicy } from './policy.ts'

const worker = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8')
process.chdir(fileURLToPath(new URL('../out', import.meta.url)))

// next/link would load the .txt files, and this app has plain links. The wasm in media is a copy
// for a server.
for await (const unused of glob(['**/*.txt', '_next/static/media/*.wasm'])) await rm(unused)

const found = await readdir('.', { recursive: true, withFileTypes: true })
const names = found
  .filter((entry) => entry.isFile())
  .map(({ parentPath, name }) => join(parentPath, name))
  .toSorted()
const content = createHash('sha256')
for (const name of names) {
  if (name.endsWith('.html')) await writeFile(name, withPolicy(await readFile(name, 'utf8')))
  content.update(name).update(await readFile(name))
}

const addresses = names.map((name) => `/${name.replaceAll(sep, '/').replace(/index\.html$/, '')}`)
const version = content.digest('hex').slice(0, 16)
await writeFile(
  'sw.js',
  `const version = '${version}'\nconst files = ${JSON.stringify(addresses)}\n${worker}`,
)

const compress = promisify(brotliCompress)
for (const name of [...names, 'sw.js']) {
  if (!name.endsWith('.woff2')) await writeFile(`${name}.br`, await compress(await readFile(name)))
}
console.info(`${names.length} files, version ${version}`)
