# Architectural Patterns

Companion to `CLAUDE.md`. `CLAUDE.md` states the conventions; this file explains the mechanisms behind them.

File paths below are deliberately given without line numbers — grep for the named symbol. If a path here disagrees with the actual tree, the tree wins; fix this file.

## Three Schema Homes — Wire Types, Rule Data, Persisted Entities

Zod is the single source of truth for all three, but they live apart and must not be merged:

| Location          | Holds                                                 | Split                                                      |
| ----------------- | ----------------------------------------------------- | ---------------------------------------------------------- |
| `src/types/`      | **Wire types** — data crossing a network boundary     | `room.ts` (messages of a room, both ways); `game.ts`, `message.ts` and `spotify.ts` belong to the old multiplayer game |
| `src/engine/schemas.ts` | **What the game rules work on** — also when it is stored as part of a contest or a game | Category and its `match`, CategoryDimension, FieldLimitation, FieldMinDistance, CategoryLimit, TrackPoolState, CategoryPoolState, LocalGuessLevel |
| `src/db/schemas.ts` | **Persisted entities** — everything stored in IndexedDB | one file: TrackOverlay, Contest (composed from the engine's dimensions and categories), GameResult, LocalGame, LinkPreview, … |

- `src/types/spotify.ts` is the only place left with Spotify's shape. The app does not talk to Spotify; the shape is left over from the old multiplayer game and goes away with it. Do not use it for anything.
- Navidrome's response schemas are wire types too, but live next to their client, in `src/services/navidrome/schemas.ts`.
- `src/types/index.ts` is a barrel (`export * from './game'` etc.) — import from `@/types`. Deep imports (`@/types/spotify`) are used only inside `src/types/` itself and where a slice extends a specific schema, as in `src/pages/room/types.ts`.
- `src/db/schemas.ts` is imported directly as `@/db/schemas` (it has no barrel of its own). It composes the engine's schemas (e.g. `z.array(categoryDimensionSchema)` in a contest) but does not re-export them: each type has one home, so those are imported from `@/engine`.
- Rule of thumb: **do the game rules work on it → `src/engine/schemas.ts`, even if it is also stored; does it arrive over the network → `src/types/` (Navidrome: `src/services/navidrome/schemas.ts`); does it get stored → `src/db/schemas.ts`.** `src/db/schemas.ts` may import from `@/engine` (e.g. `localGuessLevelSchema`) and `@/types`, never the reverse.

### Schema-first type derivation

- Pattern: `const fooSchema = z.object({...})` then `export type Foo = z.infer<typeof fooSchema>`. Never write a TS type that parallels a schema.
- Schemas compose via `.extend()` (`playerSchema` extends `playerDtoSchema`). `localGuessLevelSchema` (engine) repeats values of the wire `guessLevelSchema` on purpose, because the engine imports nothing from the app; `GuessLevelIcon` takes the wire type, so a local level missing there fails the type check.
- **Accepted exception:** a plain `interface` is fine for an internal shape that never crosses a runtime boundary — e.g. `OverlayCsvRow` in `src/lib/csv.ts`, the intermediate produced by CSV parsing before it is merged into a `TrackOverlay`, or `MusicPlayer` in `src/types/musicPlayer.ts`. Anything actually parsed from outside the app must have a schema.

## Data Layer — Repositories + `LiveQuery`

Persistent state lives in IndexedDB (database `harmonify`), not in Pinia; stores wrap it. Only `src/db/` and `src/repositories/` know that the storage is Dexie, so that another one (SQLite in a Tauri app) can take its place.

| Location                        | Holds                                                                                  |
| ------------------------------- | -------------------------------------------------------------------------------------- |
| `src/repositories/types.ts`     | The interfaces, one repository per table, and `LiveQuery`. Knows nothing of Dexie       |
| `src/repositories/dexie/`       | The Dexie implementations, a file per repository, and `toLiveQuery`                    |
| `src/repositories/index.ts`     | The only place that picks the implementation; exports `contestRepository`, `gameRepository`, … |
| `src/db/index.ts`               | The typed `db` instance and its schema versions                                        |
| `src/db/schemas.ts`             | Zod schemas and types of what is stored — not tied to Dexie, imported everywhere       |

**Who calls what.** Where the data has a service, views, stores and composables call the service: `ContestService`, `GameResultService`, `LibraryOverlayService` (track overlays and the overlay field registry), `LinkPreviewService`. Saved games have no rules of their own on writing, so they have no service, and the `currentGame` and `gameFlow` stores, `HomeView` and the `beforeGameEnter` guard call `gameRepository`. ESLint (`no-restricted-imports`) refuses `@/db`, `dexie` and `@/repositories/dexie` anywhere else in the app, type-only imports included; `@/db/schemas` is allowed, specs are exempt, and `import()` and `vi.mock()` are not checked.

**A repository only stores.** Rules (unique names, defaults, the retry budget of the preview queue) stay in the service, so that a second implementation does not repeat them. Methods are named after what the app needs (`getUnfinished`, `getUrls`) and no query object or transaction leaks out.

- **One method is one unit**: all of it is saved or nothing. There is no transaction spanning several calls.
- **Read and write together go through a synchronous plan.** `contestRepository.change(plan)` hands the plan all stored contests and saves the ones it returns; `trackOverlayRepository.change(key, plan)` does the same for one overlay. No other write gets in between, so two edits made at once both stay. A plan is synchronous, must not call the storage, and runs once; when it throws, nothing is saved and the caller gets that error.
- **A saved record is replaced whole**, so a field that should go has to be left out of it. `linkPreviewRepository.update` is the exception: it changes the given fields and removes those given as `undefined`.
- **Repositories take plain data**, not Vue proxies. `persist()` of the `currentGame` store copies the game before saving it.
- **`each(visit)`** walks a table without loading it whole; `visit` is synchronous too. Preview records carry image blobs, so whatever needs only their URLs asks for URLs (`getUrls`, `observeUrlsByStatus`).

**Live reads.** `LiveQuery<T>` is a subscription to the result of one read: it calls back with the first result and after every change that affects it, and returns the function that stops it. Repositories and services hand them out from `observe…` functions, e.g. `ContestService.observeContest(id)`.

- `src/composables/useLiveQuery.ts` turns one into a Vue `Ref`: it subscribes, re-subscribes when the declared `deps` change, and unsubscribes on `onScopeDispose`. A `null` source means there is nothing to read and gives the default value.
- Stores expose live data by assigning the result of `useLiveQuery` to a store property — see `src/stores/contests.ts` and `src/stores/overlayFields.ts`. A write comes back through the subscription, without a manual refetch.
- In the Dexie implementation `toLiveQuery` makes a `LiveQuery` out of a query; its comment says when the querier has to be an `async` function.

**Schema versions.** `src/db/index.ts` lists only the indexes the code queries. Schema changes are **additive versions**, with an `.upgrade(tx => ...)` callback where rows have to be carried over (version 2 drops `categorySets` for an empty `contests` on purpose) — never edit an existing version block. The database of earlier app versions, `harmonifyLibrary`, is neither read nor deleted.

**Specs.**

- Every repository has a contract in `src/repositories/__tests__/contracts/`: a function taking an implementation, which it fills and reads through the interface alone. `src/repositories/dexie/__tests__/` runs them for Dexie. A second implementation runs the same contracts, adds specs for its own way of failing halfway through a write, and is then chosen in `src/repositories/index.ts`.
- Everything else is tested on the real Dexie over `fake-indexeddb`: specs prepare and check data through `db`, and there is no in-memory repository.
- A failing write is faked on the repository: `vi.spyOn(contestRepository, 'change').mockRejectedValueOnce(new Error('Disk full'))`.
- jsdom's `Blob` does not survive being stored, so a spec that reads an image back runs in the `node` environment, like `linkPreviewRepository.spec.ts`.

## Namespace-Style Service Exports

Services are modules of functions, stateless with the exceptions below, re-exported as namespaces from `src/services/index.ts` and consumed as `ContestService.method()`:

| Service               | Module            | Concern                                                        |
| --------------------- | ----------------- | -------------------------------------------------------------- |
| `ContestService`      | `contest/`        | CRUD and JSON import of contests, with their dimensions and categories |
| `GameResultService`   | `gameResult.ts`   | Results of finished games: storage, JSON import and export     |
| `LibraryOverlayService` | `libraryOverlay.ts` | CRUD of the track overlay and the overlay field registry |
| `LinkPreviewService`  | `link-preview.ts` | Queued fetching of link preview images, with retry             |
| `NavidromeService`    | `navidrome/`      | Client of both Navidrome APIs (Subsonic and native): session, albums, playlists, tags, cover and stream URLs |
| `RoomConnectionService` | `roomConnection.ts` | One stay in a multiplayer room: WebSocket, message validation, reconnecting |
| `NavidromeGameSourceService` | `navidromeGameSource.ts` | Builds a game's track pool from albums and playlists, merging tags with the overlay |

- Pattern in the barrel: `export * as ContestService from './contest'`.
- **Accepted exception:** `export * as` does not re-export *types*, so a type-only deep import is allowed — `import type { FrozenNavidromeTrack } from '@/services/navidromeGameSource'`. Value imports must still go through the barrel.
- **Accepted exception:** `NavidromeService` is **not** stateless — `src/services/navidrome/client.ts` owns the persisted session ref (`getSession` / `setSession` / `clearSession`, `useStorage` on `LOCAL_STORAGE.NAVIDROME_SESSION`) and rewrites the JWT from the `x-nd-authorization` header on every native response. The store (`src/stores/navidrome.ts`) reads it through `computed(() => NavidromeService.getSession())` instead of holding its own copy, for two reasons that are visible in the code: putting the ref in the store would close an import cycle (`stores/navidrome` → `@/services` → `navidrome/client` → `@/stores`), and components call the service directly (`getCoverArtUrl`, `getStreamUrl`, `getSongTags`), so the service has to see the refreshed token without going through Pinia.

## Pinia Store Organization

Shared stores live in `src/stores/`, re-exported via `src/stores/index.ts` — always import from `@/stores`. Slice-local stores live in `src/pages/<slice>/stores/` with their own barrel.

**Shared** (`src/stores/`):

| Store            | Concern                                                        |
| ---------------- | -------------------------------------------------------------- |
| `room`           | The room this tab is in: its state, who the player is, actions, tokens |
| `connection`, `gameData` | Of the old multiplayer game, unused                     |
| `musicPlayer`    | Playback through the mounted `MusicPlayer`, volume             |
| `result`         | Of the old multiplayer game, unused                            |
| `settings`       | User preferences (autoplay, animations, visualizer, hide scores)|
| `contests`       | Contests: dimensions holding their ordered categories, `basePoints`, game settings |
| `contestOverrides` | What the player changed before a game in each contest's settings (`localStorage`) |
| `overlayFields`  | Registry of custom overlay field names + their declared type   |
| `navidrome`      | Navidrome connection status, reading its session off the service |

**Slice-local:** `src/pages/game/stores/` (`currentGame`, `teams`, `categoryPicker`, `gameFlow`), `src/pages/cover/stores/` (`covers`).

Note that `settings` and `musicPlayer` used to be stores of the multiplayer slice (`src/pages/room/`) and were **promoted** to `src/stores/` once the `game` slice needed them. That promotion — not duplication, not a cross-slice import — is the prescribed response to shared slice code.

### Store definition style

Both styles exist. **Setup style (`defineStore('name', () => {...})`) is the direction of travel** and what new stores use — it is required when the store holds `useLiveQuery` refs or computed values (`contests`, `navidrome`). Options style (`{ state, getters, actions }`) remains in the older multiplayer stores (`connection`, `gameData`, `result`, `settings`); leave them as they are unless you are rewriting one anyway.

## The Game Engine — Pure Functions + Store Orchestration

The single-device game (`src/pages/game/`) is architecturally distinct from the multiplayer game: there is no server, so round logic lives in the client as **pure, state-in/state-out functions** in `src/engine/`.

**Import rule:** code outside the engine imports from `@/engine` only, never from a file inside it; `src/engine/index.ts` exports just what that code uses, by name. A file inside the engine imports only `zod` and its neighbours by relative path, never the index; specs have their own lists (see the two layers below). When a rule needs a part of an app type (`RoundResult`, `FrozenNavidromeTrack`), it declares a small interface with just those fields (`PickedRound`, `SearchableTrack`). ESLint (`no-restricted-imports` in `eslint.config.js`) enforces both for static imports, the inside one as an allowlist; `import()` and `vi.mock()` are not checked.

- `src/engine/trackPool.ts` — `createPool(trackIds, random)`, `pickRandom(state)` returning `{ trackId, newState }`, `isExhausted(state)`.
- `src/engine/categoryPool.ts` — the same shape for category mode. A pool is built by evaluating each category's `match` predicate (`src/engine/categoryPredicate.ts`) against a track's field bag. `markTrackPlayed(state, trackId)` is the only place that takes a track out of the pools and adds it to the history: `pickFromCategories` ends with it, and `gameFlow.playSpecificTrack` calls it for a track the host forces, which bypasses the minimum distances and the limits.
- `src/engine/combination.ts` — a round's choice on its own, without the pools: `SKIP`, the key the limits compare (`combinationKey`) and what the round is worth (`combinationPoints`).
- `src/engine/categoryGame.ts` — a category game on top of those pools: `startCategoryGame(tracks, dimensions, random)` and `playCombination(game, selection, tracksById, random)`, which checks the selection (every dimension picked, tracks left, limit), draws the track and returns what the round changes, or `null` when there is nothing to play. `gameFlow.pickCombination` applies that result to the `LocalGame` and persists it. The picker (`src/pages/game/stores/categoryPicker.ts`) asks the same rules through `pickBlockReason` and `isLimitBlocked`, with `blockedKeysOfCurrentTeam` kept in a computed because it is costly under a limit.
- **Dimensions.** A contest owns its categories, split into peer dimensions (`Contest.dimensions[].categories`; array order is display order, `displayName` is unique in the whole contest), and its `basePoints`; a category owns its `multiplier`. The same name in two contests is two independent categories. A round is one category per dimension: its pool is the **intersection** of the picked categories' pools (`combinationCandidates`, `pickFromCategories`), its worth is `combinationPoints` = `round(basePoints × Π multiplier)`, and the game is over when no track sits in a pool of every dimension (`isCategoryPoolExhausted`). `startCategoryGame` (`src/engine/categoryGame.ts`) gives a new game a deep copy of the dimensions (whole categories, so the running game never reads the `contests` store) with its pools and initial counts, and throws when nothing is playable; `createNavidromeGame` stores them in the `LocalGame` next to `basePoints` and `minDistances`. The `no-streak` / `once` limits work per combination key — `src/engine/categoryLimits.ts`; `once` resets when no unused combination with tracks is left (`playableCombinations`), and `no-streak` does not block the last combination when it is the only one left with tracks; a round with every dimension left to chance is exempt from both. In a contest with a single dimension one click on a tile deals the track.
- `src/engine/scoring.ts` — `classifyScore(points, stake, given?)` names a team's answer (`LocalGuessLevel`): what the host marked with a button of `ScoringForm.vue`, or, for points typed in by hand, what they stand for. And `takeoverPoints(roundPoints, percent)` is the only place that counts what a takeover is worth, half unless a percent is given; the "Half" button, or "25%" in a room, is filled from it, and the threshold in `classifyScore` uses it too.
- **Randomness is a parameter.** Engine functions that draw take a required `random: RandomSource` (`src/engine/shuffle.ts`) and the app passes `Math.random`; ESLint forbids `Math.random` inside `src/engine/`, where specs use `seededRandom(seed)`.
- Engine functions never touch the storage, Pinia, Vue, or any other part of the app. Resolving a track into what the round plays is not a rule, because it asks `NavidromeService` for the stream URL; it sits next to the store in `src/pages/game/stores/navidromeTrack.ts`.
- **Two layers of specs** in `src/engine/__tests__/`. `api/` is the specification of the module and the one a later port of the engine has to pass: it imports only `../../index`, compares plain data, and covers every rule of the game that shows through a public function — including every rule of the normative docstrings that does. `unit/` tests internal functions, for what does not show from outside or is easier to pin down there. A new rule gets its spec in `api/` first. ESLint keeps the imports apart, `publicApi.spec.ts` fails when an exported function is called in no `api/` spec, and helpers for both layers (`seededRandom.ts`, `fixtures.ts`) sit next to it.
- The stores in `src/pages/game/stores/` depend on each other in one direction: `currentGame` ← `teams`, `categoryPicker` ← `gameFlow`. `currentGame` holds the current `LocalGame` and persists it through `gameRepository` with its pool state (`TrackPoolState` / `CategoryPoolState` are themselves schemas in `src/engine/schemas.ts`), so a game survives a reload; it has no rules. `teams` has whose turn it is, disabling, adding and takeovers. `categoryPicker` has the pick in progress and the picker's tiles, and never saves. `gameFlow` is the only orchestrator: creating, resuming and clearing a game, dealing tracks, the phases of a round, scores and the end of the game. Every change of `roundPhase` goes through its `_enterPhase`, which also saves the game. What it only computes sits next to it in plain functions without Pinia or Vue: `newGame.ts`, `gameResults.ts` (the saved round and game results), `roundCategories.ts`, `trackLookup.ts`. The round and result views load the game of their route through `useRouteGame` (`src/pages/game/composables/`): it clears a different game held by the stores, and `resumeGame` answers `'superseded'`, leaving them alone, when the game was cleared or replaced by another before the read ended. It reads the id once, so the layout keys its `RouterView` by the game id and every game gets views of its own. `useGameStart` (`src/pages/game/setup/`) clears the current game when the setup view opens, and deletes a game that fails to start or that the player walks away from before its round opens.
- `src/engine/valuesLimitations.ts` — deduplication rules (`FieldLimitation`, carried by a contest's `valueLimitations`) that trim a pool before it becomes categories or rounds. Its docstring is the normative specification v6 re-implements. The app reaches it through `prepareGamePool` (`src/engine/gamePool.ts`), which shuffles the pool first, because the cut depends on the order. `useGamePool` (`src/pages/game/setup/`) calls that once per source/limit change (`ref` + `watch`, not `computed`, since every call draws a new cut; the number of rounds only feeds the coverage report), and `LocalSetupView.vue` hands the result to `createNavidromeGame` instead of letting the store materialize a second, independently-cut pool.
- `src/engine/minDistance.ts` — spacing rules (`FieldMinDistance`, carried by a contest's `minDistances`) that decide **which** track of a category pool plays next, so tracks sharing a field value do not cluster. Its docstring is a normative specification too. The caller chain differs — `categoryPool.pickFromCategories` calls it once per round with a context assembled in `playCombination` from the game's frozen `minDistances` plus `navidromeTracks[].fields`; it never calls `Math.random()` (the pool is shuffled once at creation, and the function takes the first candidate the rules allow). Random mode has no contest, so it has no spacing rules and `trackPool.ts` does not use this.
- `finishGame` saves the result of a finished game through `GameResultService`, and the `results` slice (`src/pages/results/`) reads it back the same way. Only imported results are validated with `gameResultSchema`.

**When adding local-game rules, put the decision logic in `src/engine/` with a spec in `__tests__/api/`, and keep the stores as wiring.**

## MusicPlayer Interface Abstraction

Audio playback is abstracted behind the `MusicPlayer` interface (`src/types/musicPlayer.ts`) — `_turnOn`, `_preload`, `_play`, `_seek`, `_resume`, `_pause`, `_setVolume`. Its only implementation is `src/components/playback/PreviewPlayer.vue`: a plain `<audio>` element that plays whatever URL it is given.

It assigns itself to `useMusicPlayerStore().player`, and the store (`src/stores/musicPlayer.ts`) delegates each method to it. The rest of the app is player-agnostic.

## Multiplayer Room

The host runs the game, the server (`harmonify-api`) runs the room: it knows the players, the teams and the answers. Messages are `{ type, data }`, defined in both directions in `src/types/room.ts`; the server's `/create` and `/game/<id>?token=` are WebSocket addresses of its own, not pages.

- **`RoomConnectionService.open(target, handlers)`** (`src/services/roomConnection.ts`) is one stay in a room over as many WebSockets as it takes. It knows nothing of Pinia or the router. A message it cannot read is logged without its content (it may hold the token) and ignored. Close codes 4000, 4001 and 4004 end it; any other one means a lost connection, restored with growing delays, and at once when the tab comes to the front or the network is back. Before the first `joined` a lost connection is an error (`unreachable`) instead. A dropped socket has its listeners removed, so it can neither deliver a message nor cause a reconnect.
- **The `room` store** holds the last `room` snapshot and replaces it whole. There are no optimistic updates: an action sends a message, and the screen changes with the next snapshot. The `token` and the role are in `sessionStorage` by room id, so every tab is a player of its own and survives a reload; a `joined` with another identity replaces them. `nameTaken` does not say which name it is about, so the store remembers the last one it asked for. The saved nickname, sent by the store itself on entry, is refused in silence.
- **One page per role.** A player has `/room/:id` (`src/pages/room/`), whose content follows the state of the room, not the address. The host has `/room/:id/setup`, `/room/:id/game/:gameId/round` and `/room/:id/game/:gameId/result`: the views and the layout of the `game` slice with the `inRoom` prop given by the route. A local game never looks at the room, even with one connected.
- **`useGamePages(inRoom)`** is the one place that knows the addresses of both kinds of game and where the id of the game is in them.
- **`toGameState()`** (`src/pages/game/stores/gameState.ts`) is all the players get to know of a game. It is `null` before the first round, and the track is in it only from `scoring` on. **`useRoomGame()`**, used by the round and result views in a room, watches it and sends each change, and everything again after a reconnect. The result of a game is not sent when the room has already announced a different one. The stores of the game know nothing of the room.
- **Teams keep the ids they have in the room.** During a game a new team is created in the room, and `useRoomGame()` adds it to the game from the next snapshot. The game remembers its room in `roomId`, so that the home screen can resume it there.
- **Answers.** The first answer of a team in a round counts, and the server decides which that is: the field of a player locks when the snapshot has the team in `answeredTeamIds`. The texts go only to the host, in `answers` of the `room` store, which a snapshot with another round clears. `useRoomGame()` gives them to the round view only when the room is in the same round as the host. While playing, the host sees the texts only with `hostSeesAnswer`, because players may be looking at that screen.
- **Two ways of answering.** `settings.answersOnDevices` of a game started in a room, announced as `acceptsAnswers`. When it is on, the players have the field and the host has no "Take over" wheel, and in category mode `outOfTurnPercent` says what an answer out of turn is worth. Without these settings (a local game, a game from before them, or answers aloud) the wheel and the half stay. A game of the room continued without it has the wheel back and keeps its percent.
- **The cover for the players** comes from `NavidromeService.getPublicCoverUrl()`, because the usual cover address carries the host's credentials. It is held in memory only, and any failure means no cover.
- **Pages of a room are never reused**: `App.vue` keys its `RouterView` by the room and the role on them (`roomPageKey()` in `src/lib/room.ts`), so going from one room to another, or between a local game and a room, starts with fresh views and layout. Within one room, as in a local game, the layout stays from the setup to the result. `App.vue` also shows "Connecting to the room…" while the first navigation waits for the server.
- **`useRoomPage(role)`**, called by both layouts, leads home when the room is gone and to the other page when the role changes, and shows the server's refusals.
- What both slices show is in `src/components/room/`.

## Routing and Route Guards

`src/router/index.ts` holds every route (all components lazily imported) and the guards, except `beforeRoomEnter`, which is in `src/router/roomGuard.ts`:

- `beforeRoomEnter` — on every page of a room, called from `beforeEach`, because a guard of a route does not run when only the id changes. Enters the room unless the tab is already in it, and redirects to the page of the player's role; a host also has to pass `requireNavidrome()`. A host whose room has a game under way is taken to its round, or to its result when the database says it is over; when this browser does not have the game, it is called off with `publishGame` `null`. Otherwise a round opens only for a game of this room in progress, a result only for a finished one, and anything else leads to the setup. When the room cannot be entered, a round in progress opens as a local game. A tab whose room was opened in another one goes between the pages of the room without reconnecting; a reload or a new entry takes the room back. On any other failure shows a toast and redirects to `home`.
- `beforeNavidromeEnter` — on `/navidrome` and `/game/setup`. Lets a verified Navidrome session through; otherwise shows a toast, opens the connect dialog and redirects to `home`. The check is `requireNavidrome()` in `src/lib/navidrome.ts`, which creating a room uses too, before the room exists.
- `beforeGameEnter` — on `/game/:id/round` and `/game/:id/result`. Redirects to `gameSetup` when the requested local game is not in the database.
- `afterEach` disconnects from the room on every page that is not one of its own. This does not leave the room: the player stays on the list as absent and can come back.

Top-level routes: `/` (home), `/room/*`, `/game/*`, `/results`, `/results/:id`, `/contests`, `/contests/:id`, `/navidrome`, `/cover`.

## Annotation and Contest Import

Tracks are never imported: they come live from Navidrome. What the user brings in are local annotations and contests:

- **Track overlay — CSV.** `parseOverlayCSV()` / `serializeOverlayCSV()` in `src/lib/csv.ts`; rows are written through `LibraryOverlayService`, which queues the preview images of the URLs it saves (`LinkPreviewService.triggerForUrls()`). Flat tables stay CSV.
- **Contests — JSON** (`src/lib/contestJson.ts`), written through `ContestService`: a file is an array of whole contests with their dimensions, categories and rules, which a flat table does not express without inventing a grammar. Importing replaces a contest of the same name whole; a broken contest is reported and skipped whole.

## Contest Editor

`src/pages/contests/` is a list (`ContestsView.vue`) and a page per contest (`ContestView.vue` → `components/ContestEditor.vue`, one `ContestDimensionSection.vue` per dimension, one `CategoryTile.vue` per category).

- **The page reads its contest by id**, not from the `contests` store: right after a contest is created or duplicated the store has not heard of it yet, and that would read as "Contest not found". The answer carries the id it is for, which tells loading, missing and present apart. The list uses the store's `isLoaded` for the same reason.
- **Every move is `ContestService.moveCategory(contestId, categoryId, dimensionId, index)`**, from the tile menu and from a drag alike. `index` is counted once the category has left its old place, so the caller has to subtract one when moving forward within a dimension.
- **Dragging is native HTML5 drag and drop** (`components/useCategoryDrag.ts`), without a library. The drop place is computed from the rectangles of all tiles in the dimension, so gaps and empty cells count too; a drag the page did not start is ignored. Touch screens cannot rely on it, so everything a drag does is in the tile menu as well.
- **Focus after a menu action is put back by hand** (`menuFocus.ts`): the menu item that opened a dialog is gone when the dialog closes, and a tile moved to another dimension is a new element.
- **Copies are independent**: `copyCategories` and `duplicateContest` hand out new ids, and `copyCategories` copies all or nothing.

## Game Settings in Layers

The settings of a local game come from up to three layers, each naming only what it changes (`ContestSettingsOverrides`). `src/lib/gameSettings.ts` holds the first one and puts them together (`resolveContestSettings`):

1. **The app's defaults** — `defaultLocalGameSettings()`, the only place they are written down.
2. **The contest** — `Contest.settings`, nine settings, stored only where they differ from the defaults and absent when none does. They are edited through `ContestService.updateContestSettings`, which validates and drops the defaults, not through `updateContest`. An import brings them in from the file, checked and stripped of defaults the same way, and a duplicate copies them. The contest JSON carries the same sparse shape. `localGameSettingsSchema` stays looser than `contestSettingsSchema`, because it describes games already stored.
3. **The player** — the `contestOverrides` store, by contest id. A broken entry is left out on read; an override the contest has caught up with no longer counts as changed, but stays stored and counts again if the contest moves on — a contest edited with +/- may only pass through that value (the player's next change to that contest drops it); deleting a contest through the `contests` store takes its entry along.

- `src/pages/game/setup/useSetupSettings.ts` decides which layers apply. Only category mode with a contest picked uses 2 and 3; otherwise the form's own values do, and no contest changes those. `gameMode`, `standardPoints`, `hostSeesAnswer` and `saveGame` are always the form's own, and so are `answersOnDevices` and `outOfTurnPercent`, which exist only in the setup of a room (`DEFAULT_ROOM_GAME_SETTINGS`) and never get into a contest.
- The fields are shared: `src/components/gameSettings/` (`GameSettingsFields`) serves the contest page (`ContestGameSettings.vue`) and the setup form. It renders bare fields for the parent's grid and emits a patch naming only the setting that changed.
- `ContestGameSettings.vue` shows a change before the database confirms it, because the next click on +/- counts from what the field shows.
- A started game holds its own copy of the resolved settings.

## Shared Composables

`src/composables/` holds cross-slice composables only:

- `useLiveQuery` — `LiveQuery` → Vue reactivity (see above)
- `useCoverArt` — cover URL built from a Navidrome cover id, with a fallback when the image does not load
- `useLinkPreview` — resolves a preview image for a URL, live from the `linkPreviews` table
- `useLoadNavidromeLibrary` — an `onMounted` loader of the Navidrome albums and playlists with their paging; shared by the `navidrome` slice and the local game source picker
- `useNavidromeTagIndex` — Navidrome's tag names and values, fetched once per scope on demand; suggests fields and operands in the `contests` slice (`CategoryMatchEditor.vue`, and field names in the value limit and minimum distance dialogs) and the `navidrome` one (`NavidromeOverlayFieldsDialog.vue`)
- `usePreviewCoverage` — live counts of ready, pending and failed preview images for a list of URLs; the local setup shows them for the selected pool
- `useRoomPage` — what both pages of a room have in common (see Multiplayer Room)

## shadcn-vue UI Components

UI primitives in `src/components/ui/` follow the shadcn-vue pattern and are **generated** — they are added with `pnpm dlx shadcn-vue@latest add <component>`, not hand-written, and they follow shadcn's conventions rather than this project's.

- Built on `reka-ui` headless primitives
- Styled with TailwindCSS + `class-variance-authority` (CVA) for variants
- Each component folder has an `index.ts` barrel exporting the component and its variant definitions
- `cn()` (`src/lib/utils.ts`) merges Tailwind classes via `clsx` + `tailwind-merge`

Toasts are `vue-sonner` (`toast.success` / `.warning` / `.error`), icons are `@lucide/vue`.

## Persisted User Preferences

Preferences use `useStorage()` from `@vueuse/core` with keys from the `LOCAL_STORAGE` const object in `src/consts.ts` — never a raw `localStorage` call or an inline key string. Used by the `room` store (nickname; its tokens are in `sessionStorage`, under `SESSION_STORAGE`), the `settings` store (autoplay, animations, visualizer, hide scores, default save game), `contestOverrides` (changed contest settings, by contest id), `musicPlayer` (volume), and `covers` (saved covers). The Navidrome session uses the same mechanism, but in `NavidromeService` (see above). `src/consts.ts` also holds `DEFAULT_COVER`, the `AnimationDuration` enum, and the `Breakpoint` enum.

## Responsive Layout Strategy

Responsive behavior is decided in script, not only in CSS: `useWindowSize()` from VueUse compared against the `Breakpoint` enum from `src/consts.ts`.

```ts
const isDesktop = computed(() => screenWidth.value >= Breakpoint.LG)
```

Desktop and mobile variants are then conditionally rendered as separate components (e.g. `DesktopResultView` / `MobileResultView` in `src/pages/room/result/components/`).

## Environment Variables

Client-side (`import.meta.env`, all optional — features degrade when unset):

| Variable                      | Used by                                            |
| ----------------------------- | -------------------------------------------------- |
| `VITE_WEB_SOCKET_URL`         | `src/services/roomConnection.ts`; also gates the multiplayer entry in `HomeView.vue` |

`env.d.ts` is only `/// <reference types="vite/client" />` — there is no typed `ImportMetaEnv`, so nothing checks these at compile time. `HomeView.vue` hides the multiplayer entry when the variable is empty; `roomConnection.ts` uses it as is.

## Serverless API (Vercel Functions)

`api/linkPreview/index.ts` is the only endpoint: it proxies cover images from arbitrary hosts, so they load without CORS trouble. The standalone distribution answers the same route in its mini server — the two implementations are one contract, change them together.

Request/response types come from the hand-written `api/_vercel.ts`, not `@vercel/node`; the `_` prefix keeps Vercel from deploying it as a function.
