# CLAUDE.md

## Project Overview

Harmonify is a "Name that tune" game with music from the user's own Navidrome server. A host runs a local game on one device: teams guess the tracks, and the host gives the points. Rounds are drawn at random or picked by category from a contest. Also includes a standalone Cover Creator for generating playlist cover art.

In a multiplayer room the host leads the game on the same screens as a local one, and players join from their own devices, form teams, see the game there and send one answer per team in each round, unless the host has chosen answers aloud. The host still enters the points. The old multiplayer game (`connection`, `gameData` and `result` stores, `src/types/message.ts`, and `round/`, `roundResult/` and `result/` in `src/pages/room/`) is unused and is no pattern to follow.

## Tech Stack

Vue 3 (Composition API, `<script setup>`) + TypeScript + Pinia + Vue Router + TailwindCSS + Zod
UI: shadcn-vue (built on reka-ui) + class-variance-authority + @lucide/vue
Build: Vite + Vercel (hosting + serverless functions)
Testing: Vitest (unit) + Playwright (e2e, on the system Chromium or in Docker)
Linting: @antfu/eslint-config + eslint-plugin-better-tailwindcss

## Commands

```bash
pnpm dev                # Dev server
pnpm build              # Type-check + production build
pnpm lint               # ESLint
pnpm lint:fix           # ESLint with auto-fix
pnpm type-check         # vue-tsc type checking

pnpm test:unit          # Unit tests (Vitest, watch mode)
pnpm vitest run         # Unit tests (single run)
pnpm vitest src/lib/__tests__/csv.spec.ts  # Single test file

pnpm test:e2e           # Build + E2E tests (system Chromium if installed; Navidrome is faked in e2e/fakeNavidrome.ts)
pnpm test:e2e:docker    # The same in Docker — docker-compose.e2e.yml
pnpm exec playwright test e2e/[file].spec.ts  # Single e2e spec (tests the last build)
```

## Architecture — Vertical Slices

The codebase is organized by **vertical slices** under `src/pages/`. Each slice owns its components, stores, types, and services. Shared code lives at `src/` level.

- **Slice-local code** (used only within one slice) → `src/pages/<slice>/` (components, stores, types)
- **Shared code** (used across slices) → `src/` level (stores, types, lib, services, components/ui)
- When a slice-local module starts being used by another slice, **promote it** to `src/`

```
src/
├── engine/               # Game rules: pure, unit-tested functions (track and category pools, category predicate
│                         #   and coverage, pick limits, value limitations, minimum distance, scoring).
│                         #   index.ts is the only entrance; schemas.ts = Zod schemas of what the rules work on.
│                         #   Imports nothing but zod.
│                         #   __tests__/api = specs of the public functions, __tests__/unit = of the internal ones
├── types/                # Shared Zod wire schemas + inferred types (room = the messages of a room; game, message,
│                         #   spotify = those of the old multiplayer game) + the MusicPlayer interface
├── db/                   # Dexie/IndexedDB: db instance + table indexes (index.ts), persisted schemas (schemas.ts,
│                         #   composed from the engine's)
├── repositories/         # Storage behind interfaces: types.ts (the interfaces and LiveQuery, the change
│                         #   subscription; no Dexie), dexie/ (implementations), index.ts picks the one in use.
│                         #   __tests__/contracts = what every implementation has to pass
├── consts.ts             # LocalStorage keys, animation durations, responsive breakpoints
├── stores/               # Shared Pinia stores (room, connection, gameData, musicPlayer, result, settings,
│                         #   contests, contestOverrides, navidrome, overlayFields)
├── services/             # Shared services (contest, gameResult, libraryOverlay, link-preview,
│                         #   navidrome/, navidromeGameSource, roomConnection)
├── lib/                  # Shared utilities (csv, cn(), contestJson,
│                         #   gameSettings = app defaults and the layers over them, room = its close messages
│                         #   and the page of each role)
├── composables/          # Shared composables (useCoverArt, useLiveQuery, useLinkPreview, useNavidromeTagIndex,
│                         #   useLoadNavidromeLibrary, usePreviewCoverage, useRoomPage)
├── router/               # index = routes + beforeNavidromeEnter / beforeGameEnter guards, roomGuard = beforeRoomEnter
├── components/           # Shared components; components/ui = shadcn-vue primitives (generated),
│                         #   components/gameSettings = setting fields of the contest page and the local setup,
│                         #   playback = PreviewPlayer (the MusicPlayer implementation), visualizer, volume,
│                         #   trackDisplay = title and artists, with or without a cover,
│                         #   gameResult = saved game row and the result tabs with their parts,
│                         #   navidromeCoverGrid = selectable grid of album and playlist covers,
│                         #   room = teams of a room, team form, room code, connection banner
├── pages/
│   ├── room/             # The page of a player in a room; the host uses the game slice
│   │   ├── RoomView.vue  # The one page: the lobby or the game, as the state of the room says
│   │   ├── layout/       # Header, way out, connection banner
│   │   ├── components/   # RoomLobby, RoomGame, AnswerForm, GameTrack, GameStandings, NicknameForm; trackDisplay and
│   │   │                 #   playerResult of the old game
│   │   └── round/, roundResult/, result/, types.ts   # The old game, unused
│   ├── game/             # Game slice, from the setup to the result; also for the host of a room
│   │   ├── stores/       # currentGame, teams, categoryPicker and gameFlow, which leads the game
│   │   │                 #   and runs the rules of src/engine; gameState.ts = what players in a room see of it
│   │   ├── composables/  # useGamePages: addresses, local or in a room; useRouteGame: the game of the address;
│   │   │                 #   useRoomGame: shows the game to the room, takes in its teams and answers
│   │   ├── setup/        # Setup view: teams, music, settings, starting the game
│   │   ├── round/        # Round view: category picker, playback, scoring, leaderboard
│   │   ├── result/       # Final result view
│   │   └── layout/       # Header and ways out of the game
│   ├── results/          # Saved game results slice
│   ├── cover/            # Cover Creator slice (own stores, types, components)
│   ├── home/             # Home slice (with the Navidrome status badge)
│   ├── contests/         # Contests slice: the grid of contests + a page per contest (dimensions with
│   │                     #   category tiles, drag and drop, copying from another contest, game settings)
│   └── navidrome/        # Navidrome connection + library browsing, local overlay editing
e2e/                      # Playwright specs
api/
└── linkPreview/          # Vercel serverless function proxying cover images
```

## Environment Variables

- `VITE_WEB_SOCKET_URL` — WebSocket server URL (client-side); without it the multiplayer entry is hidden

## Key Conventions

- **Schema-first types**: define Zod schema, infer TS type with `z.infer<>` — never define types separately from their runtime validation
- **Store access**: import from `@/stores` barrel, not individual store files
- **Service access**: use `ContestService.method()` namespace pattern via `@/services` barrel
- **Storage access**: through the service of that data, or a repository from `@/repositories` when it has none. `@/db`, `dexie` and `@/repositories/dexie` are only for `src/db/`, `src/repositories/` and specs (checked by ESLint); types come from `@/db/schemas`
- **Engine access**: import from `@/engine` only, never from a file inside it; files inside `src/engine/` import only `zod` and each other, by relative path (ESLint checks both for static imports). Rules that draw take a `random: RandomSource` parameter — never `Math.random` inside the engine
- **Path alias**: `@/` maps to `src/`
- **WebSocket messages**: `{ type, data }`, validated with the `roomServerMessageSchema` discriminated union on `type` (`src/types/room.ts`)
- **Audio playback**: abstracted via `MusicPlayer` interface — one implementation, `PreviewPlayer` (HTML audio)
- **UI components**: always prefer existing shadcn-vue components from `src/components/ui/` — check what's available there before building custom elements; install missing shadcn components with `pnpm dlx shadcn-vue@latest add <component>` rather than writing from scratch

## Additional Documentation

Check these files for deeper context when working in related areas:

| File                                                                             | When to check                                                                                                                            |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [.claude/docs/architectural_patterns.md](.claude/docs/architectural_patterns.md) | Modifying stores, services, stored data and repositories, WebSocket handling, UI components, or adding new features                      |
| [.claude/docs/code_review.md](.claude/docs/code_review.md)                       | Reviewing code: lint/type-check commands, size calibration, extraction targets, error-handling and naming conventions, review exclusions |
| [.claude/docs/issues.md](.claude/docs/issues.md)                                 | Anything to be done later: proposing, creating, editing or closing a GitHub issue (only with the user's explicit permission)             |
