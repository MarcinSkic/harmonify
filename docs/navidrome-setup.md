# Connecting Harmonify to Navidrome

Harmonify plays music from your own [Navidrome](https://www.navidrome.org/) server. This document
describes what has to be configured on the Navidrome side and what Harmonify stores in your browser.

## 1. Connecting

On the first visit the home page opens the **Connect Navidrome** dialog on its own. Later you can
open it with the connection badge in the top-right corner or with the **Navidrome** tile. Provide:

- the **server address** — complete, with scheme and port, e.g. `http://192.168.1.10:4533`
  or `https://music.example.com`,
- your Navidrome **username and password**.

Harmonify signs in and checks the connection immediately. When it works, the badge shows the address
and version of the server.

### Common errors and what to do about them

| Message                                                                | Cause                                                                      | What to fix                                                                                                                                              |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Harmonify is served over HTTPS while the Navidrome address uses HTTP   | The browser blocks such a request before it leaves the page                | Run the standalone Harmonify build (over HTTP), put HTTPS in front of Navidrome (reverse proxy), or allow insecure content for this site in your browser |
| Could not reach the server                                             | Wrong address, missing port, server is down                                | Check the address including the `http://`/`https://` scheme and the port (`4533` by default)                                                             |
| The server answers, but blocks requests coming from the browser (CORS) | Navidrome does not allow requests from the Harmonify origin                | See section [4. CORS](#4-cors)                                                                                                                           |
| Wrong username or password                                             | Bad credentials                                                            | Sign in to the Navidrome web UI with the same credentials to confirm them                                                                                |
| The session has expired                                                | Navidrome no longer accepts the stored session                             | Enter your password again                                                                                                                                |
| Too many attempts in a short time                                      | Navidrome limits how often you can sign in                                 | Wait a moment and try again                                                                                                                              |
| The server answering at this address is not Navidrome                  | Something else answers at that address (a router, another Subsonic server) | Fix the address                                                                                                                                          |
| This Navidrome version returns data in an unknown format               | The native API changed its response shape                                  | See section [3. Tested versions](#3-tested-versions)                                                                                                     |

## 2. Custom tags (`grouping` and `work`)

Categories, value limits and minimum distances in Harmonify can use any tag Navidrome returns for a
track. Two custom tags are worth setting up for a quiz:

| Tag        | What it is good for                               |
| ---------- | ------------------------------------------------- |
| `grouping` | kind of track (e.g. `op`, `ed`, `insert`)         |
| `work`     | the work a track comes from (e.g. a series title) |

Navidrome does not map arbitrary file tags by default — they have to be described in the `Tags.*`
section of the configuration (`navidrome.toml`) or through the matching environment variables
(`ND_TAGS_<NAME>_<FIELD>`). Example:

```toml
[Tags.grouping]
Aliases = [
  "grouping",
  "contentgroup"
]
Split = [
  ";",
  "/"
]
MaxLength = 100

[Tags.work]
Aliases = [ "work" ]
Split = [ ";" ]
MaxLength = 200
```

- **`Aliases`** — the tag names inside your files (FLAC/MP3) that Navidrome should read the value
  from.
- **`Split`** — separators the value is split on. Tags in Harmonify are **multi-valued**:
  `grouping = "op;insert"` with `Split = [";"]` yields two values.
- **`Type`** — the value type (e.g. `int`); omitted means text.
- **`MaxLength`** — truncation of overly long values.

> **Not everything has to be a tag.** `popularity`, for example, is a subjective rating made for the
> quiz, not a property of the music. Such values belong in Harmonify's own local overlay
> (section [6](#6-track-overlay-annotating-tracks-without-touching-your-files)). Harmonify never
> writes to Navidrome or to your music files.

> Field names do change between Navidrome versions — if the server refuses to start after a
> configuration change, check the custom tags section in the documentation of **your** version.

### Why a full scan is required after changing the tag configuration

Navidrome maps tags **at scan time** and stores the resulting values in its own database. A regular
(quick) scan only looks at files changed since the last scan — your files did not change, so the new
configuration is never applied to them and the tracks stay untagged.

After every change to the `Tags.*` section run a **full scan** of the library (in the Navidrome web
UI: _Settings → full scan_, or `navidrome scan --full` from the command line).

You can check the result straight away in Harmonify: **Navidrome** → an album or a playlist → the tag
icon next to a track. If you see "This track has no custom tags", either the mapping or the scan is
still missing.

## 3. Tested versions

Harmonify talks to Navidrome through **two** APIs:

- **Subsonic** (`/rest/*`) — stable and versioned; albums, playlists, tracks, cover art and the
  audio stream come from here.
- **the native Navidrome API** (`/auth/login`, `/api/...`) — **undocumented and unstable**; used for
  signing in, checking the session and reading tags, because Subsonic does not expose custom tags.

That is why Harmonify checks the server version. Outside the tested range you get a **warning**
(never a block). The app keeps working, but if the native API changed its response shape you will
see the "returns data in an unknown format" message.

The current range is **0.54.0 (inclusive) – 0.64.0 (exclusive)**; it lives in the code as
`NAVIDROME_TESTED_RANGE` (`src/services/navidrome/subsonic.ts`) and is raised after a new version is
checked by hand.

## 4. CORS

If Harmonify is hosted on a different address than Navidrome, the browser requires Navidrome to
allow requests from that address. Symptom: the message about the server blocking requests coming
from the browser.

What to do:

- add the Harmonify origin to the allowed origins in the Navidrome configuration
  (the `AllowedOrigins` / `ND_ALLOWEDORIGINS` option — the exact name depends on the version), or
- put both behind the same reverse proxy so they share an origin, or
- use the standalone Harmonify build, running locally.

If you use a reverse proxy, make sure it does **not** strip the `x-nd-authorization` response header
and does not block it for cross-origin requests — Navidrome uses it to refresh the session token.

## 5. What Harmonify stores in your browser

In `localStorage`, under the `navidrome_session` key:

- the server address, its version and the username,
- the Navidrome session token (JWT),
- the `subsonicSalt` + `subsonicToken` pair used to authenticate Subsonic requests.

**The password is not stored anywhere** — neither in `localStorage`, nor in IndexedDB, nor in the
app's memory after signing in. It only goes to your server when signing in and is used to compute
the `salt` + `token` pair, after which it is dropped. When the session expires Harmonify asks for it
again.

An honest note: **`subsonicToken` is equivalent to the password in terms of replay** — anyone who
has it can issue any Subsonic request on your account. The Navidrome web client stores it exactly
the same way. The gain over storing the password is a different one: your password, which you may
have reused elsewhere, does not leak.

Harmonify does **not** copy your library. Browsing and playing go straight to the server. In
IndexedDB it keeps only its own data:

- the track overlay described below, with the preview images it points at,
- your contests,
- local games, each with the titles, artists, tags and cover ids of the tracks in its pool,
- the history of finished games.

None of these holds the server address or your credentials.

## 6. Track overlay: annotating tracks without touching your files

Harmonify never writes to Navidrome or to your music files. Instead, **Navidrome** → an album or
playlist → the pencil icon on a track opens an editor for a local **overlay**: playback range,
preview image, enabled/disabled, and any number of custom fields (name + value, e.g.
`popularity` → `8`). A custom field wins over a Navidrome tag of the same name. The overlay is
stored in your browser, in IndexedDB.

**Manage fields**, above the list of albums, names custom fields and sets their type (text or
number), so that they are suggested when you edit a category.

### The matching key

Each overlay is keyed by `musicBrainzId` when the track has one (tagged as `musicbrainz_trackid`
in your files and mapped by Navidrome at scan time). A track without one is keyed by
`albumId|discNumber|track|title`.

Only the first key works on another Navidrome server with the same collection. The second one also
stops matching when any of its parts changes, for example after you correct the title. If you add a
`musicbrainz_trackid` later and rescan, Harmonify moves the overlay to the new key when you open the
album or playlist, as long as it is clear which track the overlay belongs to.

### CSV import/export

**Navidrome** → the view with the Albums and Playlists tabs has **Import CSV** / **Export CSV** buttons for
the whole overlay table.

**Export CSV** columns, in order: `musicBrainzId, albumId, discNumber, track, title, artist,
playbackRange, previewImageUrl, enabled`, followed by every custom field name in use across all
overlays (sorted alphabetically, one column per name, exactly as you typed it). `playbackRange` is
formatted `m:ss-m:ss`. Example row:

```csv
musicBrainzId,albumId,discNumber,track,title,artist,playbackRange,previewImageUrl,enabled,popularity
f4a1b2c3-...,al-42,1,7,Sample Track,Sample Artist,0:15-0:45,https://example.com/cover.jpg,true,8
```

**Import CSV** matches each row by the same key as above:

- a row with a `musicBrainzId` is matched by it alone, and needs no other identifying column,
- a row without one is matched by `albumId`, `discNumber`, `track` and `title` together. They must be
  exactly as in Navidrome; leave `discNumber` or `track` empty only if the track has none,
- a row with no `musicBrainzId` that also lacks `albumId` or `title` is skipped.

A message after the import says how many rows were matched each way and how many were skipped, and
lists the skipped ones by title or row number. The import does not check whether a track with a
given key exists in your library.

What a row changes:

- A column that is not in the file changes nothing.
- An empty `playbackRange` cell removes the range. An empty cell in any other column leaves the
  current value.
- A `playbackRange` that is not in the `m:ss-m:ss` format, or does not start before it ends, leaves
  the current range, and a message after the import lists it. The rest of the row is imported.
- `enabled` takes `true` or `false`. A value that cannot be read as either stops the whole import.
- Any column not listed above becomes a custom field and keeps the exact spelling of its header
  (`Popularity` stays `Popularity`, not `popularity`).

**Practical consequence:** a file from **Export CSV** can be imported back in full on the same
server, also for tracks without a `musicBrainzId`. On another server only the rows with a
`musicBrainzId` are sure to match, because album ids may differ there.

### Export IDs

**Export IDs**, above the track table of an album or playlist, saves a CSV with the identifiers of
the tracks on screen, in the same order: `index, musicBrainzId, albumId, discNumber, track, title`.
Use it to start an overlay file: add columns such as `playbackRange` or `popularity`, fill them in and
load the file with **Import CSV**. Remove the `index` column first, or it becomes a custom field.
