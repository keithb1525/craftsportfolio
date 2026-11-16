/** In-memory stand-ins for DynamoDB and SES, matching store.js / mailer.js. */

export function fakeStore() {
  let settings = null
  const subs = new Map()
  const counters = new Map()

  return {
    _subs: subs,
    async getSettings() { return settings ? structuredClone(settings) : null },
    async putSettings(s) { settings = structuredClone(s) },
    async hitRateLimit(key, bucket) {
      const k = `${key}|${bucket}`
      counters.set(k, (counters.get(k) ?? 0) + 1)
      return counters.get(k)
    },
    async saveSubmission(sub) {
      if (subs.has(sub.id)) throw Object.assign(new Error('exists'), { name: 'ConditionalCheckFailedException' })
      subs.set(sub.id, structuredClone(sub))
    },
    async setEmailStatus(id, emailStatus) { subs.get(id).emailStatus = emailStatus },
    async listSubmissions({ limit, startKey }) {
      let all = [...subs.values()].sort((a, b) => (a.id < b.id ? 1 : -1))
      if (startKey) all = all.filter(s => s.id < startKey.sk)
      const items = all.slice(0, limit)
      const lastKey = all.length > limit ? { pk: 'SUB', sk: items.at(-1).id } : null
      return { items: structuredClone(items), lastKey }
    },
    async updateSubmission(id, patch) {
      const s = subs.get(id)
      if (!s) return null
      Object.assign(s, patch)
      return structuredClone(s)
    },
    async deleteSubmission(id) { return subs.delete(id) },
  }
}

export function fakeMailer({ fail = false } = {}) {
  const sent = []
  return {
    sent,
    async sendContactEmail(msg) {
      if (fail) throw new Error('SES down')
      sent.push(structuredClone(msg))
    },
  }
}

/** Build a payload-v2 Lambda event. */
export function event(method, path, { body, headers = {}, query, ip = '203.0.113.7' } = {}) {
  return {
    rawPath: path,
    queryStringParameters: query,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      'cloudfront-viewer-address': `${ip}:51234`,
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    isBase64Encoded: false,
    requestContext: { requestId: 'test-req', http: { method, sourceIp: '10.0.0.1' } },
  }
}

export const silentLog = () => {}
