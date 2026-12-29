# Changelog

<div align="right">

## Unreleased

</div>

## Music comes from Navidrome only

The old **Library** is gone, together with its Spotify import and its CSV import. Music comes from
your Navidrome server, and playback ranges, preview images and custom fields are edited in the
**Navidrome** screen, one track at a time or in bulk with the overlay CSV. The playlists and tracks
of the old library are no longer shown anywhere.

A playback range the overlay CSV gets wrong (`1.20 - 1.50`, `0:50 - 0:20`) no longer replaces or
deletes the range the track already has: the range stays, and the import lists the wrong values.

Games in a room take their music from the host's Navidrome too.

## Games in a room follow the local game

The host of a room leads the game on the same screens as a local one, with the same settings and
contests. Players see on their own devices the round, whose turn it is, what is being guessed and for
how many points, then the track with its cover, and the scores.

While a track plays, each team can send one answer from a device of any of its players; the first one
counts. The host sees which teams have answered, in the order they did, and what they wrote once the
answer is shown (or at once with **Host sees answer**). The host still gives the points.

With everyone answering at once there is no **Take over** wheel. In a category game a team can get
points out of turn instead: a percent of the round, 25% unless the host changes **Points out of
turn**. To play as before, turn off **Players answer on their devices**: teams answer aloud, the wheel
is back with its half of the points, and the devices only show the game.

The room stays open after a game, so the next one can start with the same teams. Anyone who joins
during a game can still pick a team.

The **Autoplay** setting is gone: it only worked in the previous kind of a room game.

## A shorter Navidrome badge

The badge on the home screen shows only the server address. The version appears when you point at it.

## Leaving a game no longer mixes games up

Leaving the setup right after **Play!** no longer starts the game anyway, and going back or forward
between two games in the browser always shows the right one.

## New addresses

A local game is now under `/game` and a room under `/room`, so old links and bookmarks to them stop
working. Saved games are still on the home screen.

## A takeover is saved as a takeover

The button you press (**Full**, **Half**, **Bonus**…) now decides what kind of answer the results show,
so a **Half+Bonus** with a high bonus no longer counts as a full answer.

## No streak no longer leaves a team stuck

When the combination a team played last is the only one left with tracks, **No streak** now lets the
team play it again.

## Contests have pages of their own

Category sets are now called **contests**, and the list of them is a grid: each card shows how many
categories the contest has, how they are split into dimensions (the groups a team picks from), and
what rules it carries. A click opens the contest's own page; the **⋮** menu renames, duplicates,
exports or deletes it.

On its page every dimension is a grid of tiles, each with the category's name, its conditions
(`workYear 1990–1999`) and its multiplier. Click a tile to edit the category. To reorder categories
or move one to another dimension, **drag its tile** and drop it where the marker shows. On a phone
the **⋮** menu of a tile does the same, and the edit dialog has a **Dimension** field too.

You no longer have to start from nothing: **Duplicate** makes a full copy of a contest, and **Copy
from contest** brings chosen categories over from another one. Copies are independent, so changing
them leaves the original alone.

## Contests carry their own game settings

A contest's page has a new **Game settings** panel: number of rounds, track duration, category
limits, where a track starts, bonus points, leaderboard duration and a few more. Picking the contest
before a game fills them in, so a contest always starts the way it was meant to be played.

You can still change them for a game. The setup screen marks what you changed with a dot and
**remembers it for that contest** in this browser, also after a reload or a visit to another
contest. **Reset to contest defaults** takes your changes back. A setting you did not touch follows
the contest, so correcting it on the contest's page reaches the setup too. Random mode keeps values
of its own, which no contest changes, and a game already being played keeps the settings it started
with.

The game mode and the contest are now at the top of the setup form, since the other settings depend
on them. **Host sees answer** and **Save game results** are the host's choice and not part of a
contest.

Exported contests carry their settings, and files without any still import. Importing over a contest
replaces its settings with those in the file.

## Contests own their categories

There is no shared list of categories any more, and the **Categories** screen is gone. Every category
belongs to one dimension of one contest, where you add, edit, move and delete it. The same name in
two contests is two separate categories, so `Easy` can be worth ×0.5 in one contest and ×0.8 in
another. Within one contest every name is unique. Deleting a category, a dimension with categories or
a whole contest deletes the categories for good, so each of them asks first.

Editing or deleting a category no longer reaches a game already being played: a game keeps its own
copy of the names, descriptions, conditions and multipliers it started with.

**One JSON file holds a whole contest**: its dimensions, categories, base points, value limits and
minimum distances. **Export** saves one contest, **Export all** saves every one of them. Importing
replaces a contest of the same name with what the file says. A contest with an error is reported and
skipped whole, never imported in part. **Category and category set files exported by earlier versions
no longer import.**

## The app starts with a fresh database

Contests, categories, track overlays, overlay fields, unfinished games and the game history stored
by earlier versions **are not carried over**. Export what you want to keep **before updating**:
the overlay as CSV and the game history as JSON can be imported again, contests have to be rebuilt in
the new format. The old database is not deleted from the browser, but the app no longer reads it.

## Game results no longer carry your Navidrome credentials

Saved and exported game results used to contain cover links with your Navidrome address, username and
access token. They now hold only the id of each cover, and the picture is loaded from the server you
are connected to. Without a connection to it you see a placeholder instead. **Result files exported
earlier still contain those links, so do not share them.** Importing such a file works, but without
the covers.

## The category picker fits the screen

Picking a category no longer means scrolling through a grid. On a desktop every group of a contest
stands side by side under a large heading, and the tiles take the largest type at which all
names and descriptions still fit, so a short contest reads from across the room and a long one still
shows whole. Only when even the smallest type does not fit does a group scroll, on its own, with its
heading and the **Play** button staying put.

On a phone you see one group at a time as a list of large tiles, with tabs on top showing what is
picked in each group. A pick moves you on to the next group that still needs one. A contest with a
single group works as before on both: no tabs, no **Play**, one tap starts the round.

**Play** now says what it is waiting for (`Pick Decade`, `Pick 2 more`), and a new **Clear** button
takes all picks back at once. A picked tile is filled with colour instead of outlined, and every
multiplier carries a star, Random included. The small second number inside a tile's ring is gone:
the grey part of the ring already shows how many tracks the picks in other groups rule out.

## Contests can space out repeats

A contest can now carry **minimum distances** (`work — min 5 rounds`), defined at the bottom of its
page next to its value limits. In a category game the round no longer plays the first track waiting in
the category: it plays the first one that is at least that many rounds away from the last track
sharing the same field value, so two openings from the same anime cannot land back to back. Every
value of a multi-valued tag counts, and the comparison ignores case. The smallest distance you can
set is 2 — "not back to back" — because two tracks are never closer than one round apart, so 1 would
be a rule that blocks nothing.

The cost is that the rule can run out of room. When nothing in the chosen category satisfies it, the
round still plays — it takes the track that breaks the rule by the smallest margin rather than
stalling, so a nearly exhausted category degrades instead of blocking. Playing a track by its number
(the host's escape hatch) ignores the rule entirely, though the forced track still occupies a round
that later rounds measure their distance against. Category counters are unchanged: they still say
how many tracks are left in a category, not how many are playable right now.

Distances apply **only** in category mode — random mode has no contest to carry them — and they are
frozen when the game starts, so editing the contest mid-game does not change the running match.
Contest JSON export/import carries `minDistances` inline.

## Contests can cap repeated values

A contest can now carry **value limits** (`work — self max 3`, `└ grouping max 1`, …), defined at the
bottom of its page. Before a category game starts, the pool is trimmed so
no field value — and no pair of field values — repeats past its configured limit; a "Madoka Magica"
tag can no longer supply four openings in one game just because the library has four. Limits are
duplicated per contest on purpose (decision: the contest is the unit that versions together, in the
UI and in the exported JSON), and they apply **only** in category mode — random mode has no contest
to carry them.

Setup shows the effect as a single number, `N → M tracks after value limits`, next to "Rounds", plus
a one-line `Trims the pool: work ≤3, grouping ≤1` caption on the contest picker and a warning
when the trimmed pool can no longer fill the planned number of rounds. The coverage report's counts
are now computed **after** this trim, not before.

Contest JSON export/import carries `valueLimitations` inline. `exceptions` (per-value overrides) are validated, stored,
and round-tripped through the editor and the file, but the engine does not act on them yet — they
are a v5.x extension point.

## Categories are metadata predicates

A category is no longer a list of library tags. It is now a condition on track metadata — Navidrome
tags plus the fields you add in the overlay — built in the editor as rows of `field / operator /
value`, joined with **match all** or **match any**. Operators: `is`, `is not`, `contains`,
`greater than`, `less than`, `in range`, `is missing`, `is present`. Text comparisons ignore case,
so a category defined as `grouping is op` also catches tracks tagged `OP`.

Field names and their values are suggested from Navidrome, and the new **Manage fields** dialog in
the Navidrome library names and types the overlay fields (text or number) a category can match on.

Old `tagFilter` values held tags of the old Harmonify library, not Navidrome field names, so there is
nothing to convert them from — categories have to be recreated.

## Contests are exchanged as JSON

Export and import of contests moved from CSV to JSON — a predicate is a nested structure and a contest is
an ordered list, which a flat table cannot express. **Old CSV files of categories and category sets no
longer import.** The track overlay stays CSV.

## Track counts moved to the coverage report

The category editor no longer shows how many tracks each category holds — the number depended on
the old library, and Navidrome's tag API carries no counts. The count now appears in the game setup
after a playlist or album is picked, together with how many tracks fall into no category and how
many into several.

<div align="right">

## v3.2.0 (2024-06-22)

</div>

## UI improvements

![setup view](./changelog/9.png)

Done many quality of life changes in setup view, some of the most notable:
- New game settings form displays units and how many tracks are selected
- Loading playlists and albums is now non blocking, game settings form can be edited while waiting
- Changed player nickname form to better display errors and allow users to fix them
- Nicknames are now saved locally and loaded after joining room (if they are not conflicting with existing players)


## Better round results

![better round results](./changelog/10.png)

Round results now show other players guesses if they sent an incorrect one and special icon for disconnected players

## Other players game results

![better round results](./changelog/11.png)

On results page users can now check in detail how game went for other players

## Play again

Clicking "Play Again" now works as expected, another game can be started in the same room and players keep connection. It works only if host doesn't disconnect, otherwise new room must be created.

**Full Changelog**: https://github.com/kaczkadevteam/harmonify/compare/v3.1.0...v3.2.0

<div align="right">

## v3.1.0 (2024-06-13)

</div>

## Mobile

<img align="left" width="250" alt="Mobile selecting playlists and albums window" src="./changelog/6.png" style="padding: 0 20px 16px 0"/>
<img align="left" width="250" alt="Mobile round result page" src="./changelog/7.png" style="padding: 0 20px 16px 0"/>
<img  width="250" alt="Mobile game result page" src="./changelog/8.png" style="padding: 0 20px 16px 0"/>

Game now supports mobile, tablet and small desktops UI. This change brings also many quality of life and bugfixes to original UI.

## Pause

Room host can now pause game, no more missing tracks for person going AFK

## Quitting

Players can now quit game properly which removes them from leaderboard for other players. If left in the middle of the game it displays results so far for leaving player

## Autoplay

Add setting to change how autoplay behaves during round, possible options are: always, once and never.

---

**Full Changelog**: https://github.com/kaczkadevteam/harmonify/compare/v3.0.0...v3.1.0

<div align="right">

## v3.0.0 (2024-05-29)

</div>

## Multiplayer

![baner](./changelog/5.png)

Game now supports multiplayer gameplay! To achieve this we developed [API service](https://github.com/kaczkadevteam/harmonify-api) and changed most of app logic.

## Music player

App no longer uses Spotify Web Playback SDK (player in browser) to play music, now its based on 30 second MP3 previews. **Thanks to this, a premium account is no longer required to create a room, and room guests don't have to connect to Spotify at all.**

## New Contributors
* @FilipTarajko made their first contribution in https://github.com/kaczkadevteam/harmonify/pull/17

<div align="right">

## v2.0.0 (2024-04-18)

</div>

## Migration

![baner](./changelog/4.png)

Migrate from Next.js to Vue, refactor code to be more clear, improve UI a little

<div align="right">

## v1.1.0 (2024-03-21)

</div>

## Game results

![game results](./changelog/2.png)

Now, after the game, the user is given list of tracks that were in the game, along with results: whether they guessed correctly, the time it took, or if they did not guess correctly, what mistake they made.

## Round settings

![round settings](./changelog/1.png)

Before the game starts, now you can adjust settings like number of rounds, round duration and track duration.

## Skip button

![alt text](./changelog/3.png)

Previously there was no way to jump to another track without giving a guess, but no more: welcome the skip button!

<div align="right">

## v1.0.0 (2024-02-01)

</div>

## What's changed

-   ✨ Finish all milestones required before v1.0.0 release

## Achieved milestones

-   Core features
-   Code Refactorization
-   Polish UI
-   Quality of life
