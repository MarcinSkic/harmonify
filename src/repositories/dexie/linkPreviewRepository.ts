import type { LinkPreviewRepository } from '../types'
import type { LinkPreviewStatus } from '@/db/schemas'
import { db } from '@/db'
import { toLiveQuery } from './liveQuery'

/** `primaryKeys()` reads the index alone, so the images stay where they are. */
function urlsWithStatus(status: LinkPreviewStatus) {
  return db.linkPreviews.where('status').equals(status).primaryKeys()
}

export const dexieLinkPreviewRepository: LinkPreviewRepository = {
  async get(url) {
    return db.linkPreviews.get(url)
  },

  async getByStatus(status) {
    return db.linkPreviews.where('status').equals(status).toArray()
  },

  async getUrls() {
    return db.linkPreviews.toCollection().primaryKeys()
  },

  async save(preview) {
    await db.linkPreviews.put(preview)
  },

  async update(url, patch) {
    await db.linkPreviews.update(url, patch)
  },

  async delete(urls) {
    await db.linkPreviews.bulkDelete(urls)
  },

  observe(url) {
    return toLiveQuery(() => db.linkPreviews.get(url))
  },

  observeUrlsByStatus() {
    return toLiveQuery(() => db.transaction('r', db.linkPreviews, async () => ({
      fetched: await urlsWithStatus('fetched'),
      error: await urlsWithStatus('error'),
    })))
  },
}
