/**
 * DynamoDB storage (single table, provisioned capacity to stay in the free tier).
 *
 *   pk          sk                 item
 *   SETTINGS    SETTINGS           { open, closedMessage, recipients[], updatedAt, updatedBy }
 *   SUB         <id>               contact submission (id = ISO time + random, so sk sorts by time)
 *   RATE#<key>  <hour bucket>      { c: count }  rate-limit counter
 *
 * TTL attribute: expiresAt (epoch seconds) on SUB and RATE# items.
 */
import {
  GetCommand, PutCommand, UpdateCommand, QueryCommand, DeleteCommand,
} from '@aws-sdk/lib-dynamodb'

const CONTENT_KEY = { pk: 'CONTENT', sk: 'SITE' }
const SETTINGS_KEY = { pk: 'SETTINGS', sk: 'SETTINGS' }
const isMissing = err => err?.name === 'ConditionalCheckFailedException'

export function createDynamoStore({ doc, tableName }) {
  const TableName = tableName

  return {
    async getSiteContent() {
      const { Item } = await doc.send(new GetCommand({ TableName, Key: CONTENT_KEY, ConsistentRead: true }))
      return Item?.content ?? null
    },

    async putSiteContent(content, expected) {
      try {
        await doc.send(new PutCommand({
          TableName, Item: { ...CONTENT_KEY, revision: content.revision, content },
          ConditionExpression: expected === 0 ? 'attribute_not_exists(pk)' : 'revision = :expected',
          ...(expected === 0 ? {} : { ExpressionAttributeValues: { ':expected': expected } }),
        }))
        return true
      } catch (err) {
        if (isMissing(err)) return false
        throw err
      }
    },

    async getSettings() {
      const { Item } = await doc.send(new GetCommand({ TableName, Key: SETTINGS_KEY }))
      if (!Item) return null
      const { pk, sk, ...settings } = Item
      return settings
    },

    async putSettings(settings) {
      await doc.send(new PutCommand({ TableName, Item: { ...SETTINGS_KEY, ...settings } }))
    },

    /** Atomically increment a counter for this window and return the new count. */
    async hitRateLimit(key, bucket, expiresAt) {
      const { Attributes } = await doc.send(new UpdateCommand({
        TableName,
        Key: { pk: key, sk: String(bucket) },
        UpdateExpression: 'ADD c :one SET expiresAt = if_not_exists(expiresAt, :exp)',
        ExpressionAttributeValues: { ':one': 1, ':exp': expiresAt },
        ReturnValues: 'UPDATED_NEW',
      }))
      return Attributes.c
    },

    async saveSubmission(sub) {
      await doc.send(new PutCommand({
        TableName,
        Item: { pk: 'SUB', sk: sub.id, ...sub },
        ConditionExpression: 'attribute_not_exists(pk)',
      }))
    },

    async setEmailStatus(id, emailStatus) {
      await doc.send(new UpdateCommand({
        TableName,
        Key: { pk: 'SUB', sk: id },
        UpdateExpression: 'SET emailStatus = :s',
        ConditionExpression: 'attribute_exists(pk)',
        ExpressionAttributeValues: { ':s': emailStatus },
      }))
    },

    /** Newest first. startKey/lastKey are DynamoDB keys ({ pk, sk }). */
    async listSubmissions({ limit, startKey }) {
      const res = await doc.send(new QueryCommand({
        TableName,
        KeyConditionExpression: 'pk = :p',
        ExpressionAttributeValues: { ':p': 'SUB' },
        ScanIndexForward: false,
        Limit: limit,
        ExclusiveStartKey: startKey,
      }))
      return { items: res.Items ?? [], lastKey: res.LastEvaluatedKey ?? null }
    },

    /** Returns the updated item, or null if it doesn't exist. */
    async updateSubmission(id, { handled, handledAt, handledBy }) {
      try {
        const { Attributes } = await doc.send(new UpdateCommand({
          TableName,
          Key: { pk: 'SUB', sk: id },
          UpdateExpression: 'SET handled = :h, handledAt = :at, handledBy = :by',
          ConditionExpression: 'attribute_exists(pk)',
          ExpressionAttributeValues: { ':h': handled, ':at': handledAt, ':by': handledBy },
          ReturnValues: 'ALL_NEW',
        }))
        return Attributes
      } catch (err) {
        if (isMissing(err)) return null
        throw err
      }
    },

    /** Returns false if it didn't exist. */
    async deleteSubmission(id) {
      try {
        await doc.send(new DeleteCommand({
          TableName,
          Key: { pk: 'SUB', sk: id },
          ConditionExpression: 'attribute_exists(pk)',
        }))
        return true
      } catch (err) {
        if (isMissing(err)) return false
        throw err
      }
    },
  }
}
