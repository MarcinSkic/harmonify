import type { Page, Route } from '@playwright/test'
import { Buffer } from 'node:buffer'

/** Never resolved: every request to it is answered by `installFakeNavidrome`. */
export const FAKE_NAVIDROME_URL = 'http://navidrome.test'
/** Not hexadecimal, so searching an export for it never hits a random id. */
export const FAKE_NAVIDROME_USER = 'listener'

export interface FakeSong {
  id: string
  title: string
  artist: string
  tags?: Record<string, string[]>
}

export interface FakeAlbum {
  id: string
  name: string
  songs: FakeSong[]
}

const TRACK_SECONDS = 2
const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-expose-headers': '*',
}
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
const SILENCE = createSilentWav(TRACK_SECONDS)

/** 8-bit mono PCM — the one format every Chromium build plays, whatever codecs it ships with. */
function createSilentWav(seconds: number): Buffer {
  const sampleRate = 8000
  const samples = Buffer.alloc(sampleRate * seconds, 128)
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + samples.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate, 28)
  header.writeUInt16LE(1, 32)
  header.writeUInt16LE(8, 34)
  header.write('data', 36)
  header.writeUInt32LE(samples.length, 40)
  return Buffer.concat([header, samples])
}

function fulfillJson(route: Route, body: unknown, headers: Record<string, string> = {}) {
  return route.fulfill({
    json: body,
    headers: {
      ...CORS_HEADERS,
      ...headers,
    },
  })
}

function fulfillSubsonic(route: Route, payload: Record<string, unknown> = {}) {
  return fulfillJson(route, {
    'subsonic-response': {
      status: 'ok',
      version: '1.16.1',
      type: 'navidrome',
      serverVersion: '0.58.0',
      ...payload,
    },
  })
}

/**
 * Answers the endpoints a local game touches: signing in, browsing albums, the pool with its tags,
 * the tag index of the category editor, covers and audio. Returns the list of requests it had no
 * answer for — a test asserts it is empty, so a new endpoint shows up as a named failure rather than
 * as a mysteriously empty screen.
 */
export async function installFakeNavidrome(page: Page, albums: FakeAlbum[]): Promise<string[]> {
  const unhandled: string[] = []

  await page.route(`${FAKE_NAVIDROME_URL}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())

    if (request.method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers: CORS_HEADERS })

    switch (url.pathname) {
      case '/auth/login':
        return fulfillJson(route, { token: 'e2e-jwt', username: FAKE_NAVIDROME_USER })
      case '/api/keepalive/keepalive':
        return fulfillJson(route, { response: 'ok' })
      case '/rest/ping.view':
        return fulfillSubsonic(route)
      case '/rest/getPlaylists.view':
        return fulfillSubsonic(route, { playlists: {} })
      case '/rest/getAlbumList2.view':
        return fulfillSubsonic(route, {
          albumList2: {
            album: albums.map(({ id, name, songs }) => ({
              id,
              name,
              songCount: songs.length,
              coverArt: id,
            })),
          },
        })
      case '/rest/getAlbum.view': {
        const album = albums.find(({ id }) => id === url.searchParams.get('id'))
        if (!album)
          break
        return fulfillSubsonic(route, {
          album: {
            id: album.id,
            name: album.name,
            song: album.songs.map(({ id, title, artist }, index) => ({
              id,
              title,
              artist,
              album: album.name,
              albumId: album.id,
              track: index + 1,
              duration: TRACK_SECONDS,
              coverArt: album.id,
            })),
          },
        })
      }
      case '/api/song': {
        const album = albums.find(({ id }) => id === url.searchParams.get('album_id'))
        if (!album)
          break
        return fulfillJson(
          route,
          album.songs.map(({ id, tags }) => ({ id, tags })),
          {
            'x-total-count': String(album.songs.length),
          },
        )
      }
      case '/api/tag': {
        const tags = albums
          .flatMap(({ songs }) => songs)
          .flatMap(song => Object.entries(song.tags ?? {}))
          .flatMap(([tagName, values]) => values.map(tagValue => ({ id: `${tagName}-${tagValue}`, tagName, tagValue })))
        return fulfillJson(route, tags, {
          'x-total-count': String(tags.length),
        })
      }
      case '/rest/getCoverArt.view':
        return route.fulfill({ contentType: 'image/png', body: PIXEL, headers: CORS_HEADERS })
      case '/rest/stream.view':
        return route.fulfill({ contentType: 'audio/wav', body: SILENCE, headers: CORS_HEADERS })
    }

    unhandled.push(`${request.method()} ${url.pathname}`)
    return route.fulfill({ status: 404, headers: CORS_HEADERS })
  })

  return unhandled
}
