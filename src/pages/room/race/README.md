# Race components

Components of the first multiplayer game, in which players raced to guess the track by choosing it
from suggestions.

Nothing uses them today. They stay as the base for two planned options of a game in a room: points
for the time of the answer, and answers chosen from suggestions.

They get their data through props and give events back through `emit`; the shapes are in `types.ts`.
From the rest of the app they use only what the current game uses too: the shared components, the
`musicPlayer` store and the animations setting.

A component the options turn out not to need can be deleted.
