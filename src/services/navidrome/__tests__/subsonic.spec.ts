import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { clearSession, setSession } from '../client'
import { getPublicCoverUrl } from '../subsonic'

function stubAlbumInfo(albumInfo: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    status: 200,
    json: async () => ({
      'subsonic-response': { status: 'ok', version: '1.16.1', albumInfo },
    }),
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  setSession({
    baseUrl: 'http://localhost:4533',
    username: 'admin',
    subsonicSalt: 'c19b2d',
    subsonicToken: 'token',
    jwt: 'jwt',
    serverVersion: '0.54.0',
  })
})

afterEach(() => {
  clearSession()
  vi.unstubAllGlobals()
})

it('gives the medium image of the album', async () => {
  const fetchMock = stubAlbumInfo({
    smallImageUrl: 'http://localhost:4533/share/img/small',
    mediumImageUrl: 'http://localhost:4533/share/img/medium',
  })
  expect(await getPublicCoverUrl('album-1')).toBe('http://localhost:4533/share/img/medium')
  const url = new URL(fetchMock.mock.calls[0][0])
  expect(url.pathname).toBe('/rest/getAlbumInfo2.view')
  expect(url.searchParams.get('id')).toBe('album-1')
})

it.each([
  {},
  { mediumImageUrl: '' },
  { mediumImageUrl: '/share/img/x' },
  { mediumImageUrl: 'javascript:alert(1)' },
])('gives no link for %j', async (albumInfo) => {
  stubAlbumInfo(albumInfo)
  expect(await getPublicCoverUrl('album-1')).toBeNull()
})

it('refuses an answer of another shape', async () => {
  stubAlbumInfo({ mediumImageUrl: 5 })
  await expect(getPublicCoverUrl('album-1')).rejects.toThrow()
})
