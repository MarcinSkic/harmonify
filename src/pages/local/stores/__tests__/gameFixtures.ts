import type { LocalGameSettings } from '@/db/schemas'
import type { Category, CategoryDimension } from '@/engine'
import type { FrozenNavidromeTrack, NavidromeGameSourceRef } from '@/services/navidromeGameSource'
import { defaultLocalGameSettings } from '@/lib/gameSettings'
import { useCategoryPickerStore } from '../categoryPicker'
import { useCurrentGameStore } from '../currentGame'
import { useLocalGameStore } from '../localGame'
import { useTeamsStore } from '../teams'

export const SESSION = {
  baseUrl: 'http://192.168.1.10:4533',
  username: 'admin',
  subsonicSalt: 'c19b2d',
  subsonicToken: 'token',
  jwt: 'jwt',
  serverVersion: '0.63.2',
}

/** Named differently from its id, so a test notices an id shown in place of a name. */
function category(id: string, field: string, value: string): Category {
  return {
    id,
    displayName: `The ${id}`,
    description: `About ${id}`,
    match: {
      all: [
        {
          is: { [field]: value },
        },
      ],
    },
    multiplier: 1,
  }
}

function track(id: string, decade: string, genre: string): FrozenNavidromeTrack {
  return {
    id,
    overlayKey: id,
    title: id,
    coverArt: `cover-${id}`,
    playbackRange: null,
    fields: {
      decade: [decade],
      genre: [genre],
    },
  }
}

// a, d: 80s drama; b, e: 80s comedy; c: 90s drama. Two of each 80s genre, so a pick of one 80s
// track never empties a whole 80s combination.
export const pool = [
  track('a', '80s', 'drama'),
  track('b', '80s', 'comedy'),
  track('c', '90s', 'drama'),
  track('d', '80s', 'drama'),
  track('e', '80s', 'comedy'),
]

export function decade(optional = false): CategoryDimension {
  return {
    id: 'decade',
    name: 'Decade',
    optional,
    skipMultiplier: 1,
    categories: [
      category('80s', 'decade', '80s'),
      category('90s', 'decade', '90s'),
    ],
  }
}

export function genre(): CategoryDimension {
  return {
    id: 'genre',
    name: 'Genre',
    optional: true,
    skipMultiplier: 1.5,
    categories: [
      category('drama', 'genre', 'drama'),
      category('comedy', 'genre', 'comedy'),
    ],
  }
}

/** The stores of one game, from the active Pinia. */
export function useGameStores() {
  return {
    store: useLocalGameStore(),
    currentGame: useCurrentGameStore(),
    teams: useTeamsStore(),
    picker: useCategoryPickerStore(),
  }
}

export async function startGame(
  dimensions: CategoryDimension[],
  categoryLimit: 'none' | 'no-streak' | 'once' = 'none',
  sources: NavidromeGameSourceRef[] = [],
) {
  const stores = useGameStores()
  await stores.store.createNavidromeGame([
    { name: 'Red' },
  ], {
    ...defaultLocalGameSettings(),
    gameMode: 'category',
    categoryLimit,
    saveGame: true,
  }, sources, dimensions, 10, pool, [])
  await stores.store.startRound()
  return stores
}

/** A game of a few teams, the round of the first one. */
export async function startTeamGame(settings: Partial<LocalGameSettings>, names = ['Red', 'Blue']) {
  const stores = useGameStores()
  await stores.store.createNavidromeGame(names.map(name => ({ name })), {
    ...defaultLocalGameSettings(),
    saveGame: false,
    ...settings,
  }, [], [
    decade(),
    genre(),
  ], 10, pool, [])
  await stores.store.startRound()
  return stores
}
