import { readFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const assetPattern = /<script\b[^>]*\bsrc=["'](\/assets\/[^"'\s]+\.js)["']/i
const htmlType = /^text\/html\b/i
const jsType = /^(?:application|text)\/(?:javascript|ecmascript)\b/i
const jsonType = /^application\/json\b/i

export async function checkCrafts(base, expectedHtml, request = fetch) {
  const expectedEntry = expectedHtml.match(assetPattern)?.[1]
  if (!expectedEntry) throw new Error('The built HTML has no JavaScript entry under /assets/')

  async function get(path, contentType) {
    const response = await request(new URL(path, base), {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
    if (response.status !== 200) throw new Error(`${path}: HTTP ${response.status}`)
    if (!contentType.test(response.headers.get('content-type') ?? '')) {
      throw new Error(`${path}: unexpected content type`)
    }
    return response
  }

  for (const path of ['/', '/admin']) {
    const response = await get(path, htmlType)
    if ((await response.text()).match(assetPattern)?.[1] !== expectedEntry) {
      throw new Error(`${path}: not serving the newly built Vue entry`)
    }
  }

  const entry = await get(expectedEntry, jsType)
  if (!(await entry.text()).trim()) throw new Error('Vue entry is empty')

  const path = '/api/contact/status'
  const state = await (await get(path, jsonType)).json()
  if (typeof state?.open !== 'boolean' || typeof state.closedMessage !== 'string') {
    throw new Error(`${path}: invalid contact status response`)
  }
}

async function main() {
  const base = new URL(process.argv[2])
  const expectedHtml = await readFile(process.argv[3] ?? 'apps/crafts/dist/index.html', 'utf8')
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      await checkCrafts(base, expectedHtml)
      console.log('Crafts smoke checks passed: homepage, admin route, Vue entry and contact status.')
      return
    } catch (error) {
      console.error(`Attempt ${attempt}/6: ${error.message}`)
      if (attempt === 6) throw new Error('Crafts deploy smoke checks failed')
      await sleep(5000)
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
