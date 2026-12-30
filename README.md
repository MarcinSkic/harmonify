![Harmonify](./public/baner.png)

![Vercel](https://vercelbadge.vercel.app/api/marcinskic/harmonify)
![License](https://img.shields.io/github/license/kaczkadevteam/harmonify.svg)
[![wakatime](https://wakatime.com/badge/user/018b0ba7-22f9-4c17-bb49-ab8b3549faaf/project/018e86db-5637-47bf-9e7a-348e13a3a311.svg)](https://wakatime.com/badge/user/018b0ba7-22f9-4c17-bb49-ab8b3549faaf/project/018e86db-5637-47bf-9e7a-348e13a3a311)
![Release](https://img.shields.io/github/release/kaczkadevteam/harmonify.svg)

## Description

Web app for playing the "Name that tune" game with music from your own
[Navidrome](https://www.navidrome.org/) server. One person hosts the game on a single screen, plays
the tracks and gives points to the teams.

There is also a [standalone version](https://github.com/MarcinSkic/harmonify-standalone): one
executable to run on your own computer.

## Features

- **Local game on one device.** Pick albums and playlists, name the teams and play. In random mode
  the app draws the tracks. In category mode teams take turns choosing what the next track will be.
- **Teams.** Add a team during the game, disable one, or let another team take over the answer.
- **Contests.** A contest holds categories split into dimensions, such as decade and source. A team
  picks one category from each, and their multipliers decide how many points the round is worth.
  A contest also carries its own game settings and rules against repeats, and can be exported and
  imported as JSON.
- **Categories from track metadata.** A category is a condition on Navidrome tags or on your own
  fields, for example `workYear 1990–1999`.
- **Track annotations.** Set which part of a track is played, a preview image and custom fields, one
  track at a time or in bulk with CSV. They stay in your browser and never change your music files.
- **Game history.** Unfinished games can be resumed. Finished ones are kept with a round by round
  breakdown and can be exported and imported.
- **Cover Creator.** Make covers for your playlists at `/cover`.

### Multiplayer

The host creates a room and leads the game on their device. Players join from their own devices, form
teams, follow the game and send their answers there, or answer aloud if the host prefers. The host
gives the points either way. The room options are shown only when a multiplayer server is configured with `VITE_WEB_SOCKET_URL`.

## Showcase

![A contest with two dimensions of categories and its game settings](./docs/showcase/contest.png)

![A team picking a category in each dimension](./docs/showcase/category-pick.png)

![A round while the track is playing](./docs/showcase/round.png)

![The final result of a game](./docs/showcase/result.png)

<img width="250" alt="Picking a category on a phone" src="./docs/showcase/category-pick-phone.png"/>
<img width="250" alt="The final result on a phone" src="./docs/showcase/result-phone.png"/>

## Navidrome

The app needs a running Navidrome server that your browser can reach. See
[docs/navidrome-setup.md](./docs/navidrome-setup.md) for connecting, custom tags, connection errors
and what is stored in the browser (never the password).

## Development

You need [Node.js](https://nodejs.org) in the version from [.node-version](./.node-version) and
[pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev              # http://localhost:37449
```

| Command                | What it does                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| `pnpm build`           | Type check and production build                                                           |
| `pnpm lint`            | ESLint, `pnpm lint:fix` also fixes                                                        |
| `pnpm type-check`      | Type check only                                                                           |
| `pnpm vitest run`      | Unit tests                                                                                |
| `pnpm test:e2e`        | Build and end-to-end tests in Chromium, with a fake Navidrome                             |
| `pnpm test:e2e:docker` | The same in Docker                                                                        |
| `pnpm dev:api`         | Dev server with the `api/` functions, needs the [Vercel CLI](https://vercel.com/docs/cli) |

`pnpm dev` does not run the `api/` functions, so preview images set by URL do not load there.

To show the room options, put the address of a multiplayer server in a `.env` file:

```bash
VITE_WEB_SOCKET_URL=wss://your-server.example
```

---

### Used technologies

[<img align="left" width="26" height="26" alt="Vue.js" src="https://api.iconify.design/devicon:vuejs.svg" style="padding: 0 20px 16px 0"/>](https://vuejs.org 'Vue.js')
[<img align="left" width="26" height="26" alt="VueUse" src="https://api.iconify.design/logos:vueuse.svg" style="padding: 0 20px 16px 0"/>](https://vueuse.org 'VueUse')
[<img align="left" width="26" height="26" alt="Pinia" src="https://api.iconify.design/logos:pinia.svg" style="padding: 0 20px 16px 0"/>](https://pinia.vuejs.org 'Pinia')
[<img align="left" width="26" height="26" alt="Typescript" src="https://api.iconify.design/devicon:typescript.svg" style="padding: 0 20px 16px 0"/>](https://www.typescriptlang.org 'Typescript')
[<img align="left" width="26" height="26" alt="shadcn-vue" src="https://api.iconify.design/simple-icons:shadcnui.svg?color=%2341b883" style="padding: 0 20px 16px 0"/>](https://www.shadcn-vue.com 'shadcn-vue')
[<img align="left" width="26" height="26" alt="TailwindCSS" src="https://api.iconify.design/devicon:tailwindcss.svg" style="padding: 0 20px 16px 0"/>](https://tailwindcss.com 'TailwindCSS')
[<img align="left" width="26" height="26" alt="Vite" src="https://api.iconify.design/devicon:vitejs.svg" style="padding: 0 20px 16px 0"/>](https://vitejs.dev/ 'Vite')
[<img align="left" width="26" height="26" alt="Vitest" src="https://api.iconify.design/devicon:vitest.svg" style="padding: 0 20px 16px 0"/>](https://vitest.dev 'Vitest')
