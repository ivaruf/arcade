# GOPHER CLOUD ARCADE

**https://ivaruf.github.io/arcade/** — one launcher for every game on the hub,
and it is a place rather than a page. Each game is a machine on its own cloud
in an open sky. Jump twice to ride the cloud, fly to whichever machine you
fancy, land, and press play: the camera pushes into the cabinet's screen until
the real game grows out of it.

Static files only — no build step, no dependencies, no backend. It is also an
installable PWA.

There used to be two doors: a grid of cards here and the sky one level down at
`/arcade/cloudnine/`. There is one door now. The grid is deleted and the sky
moved up; `/arcade/cloudnine/` is a redirect so old links still land.

## The sky

The sky is four places, and one is showing at a time (`js/room.js`, `ZONES`):

| Zone | Where | Games |
| --- | --- | --- |
| Spill sammen | round the main island (the welcome cloud) | Battle Maze, Fishtank, NeonFox, Lobbots, Geometry Pong, Starswing; and Spectacles |
| Fart og spenning | round the engine deck | Dam Break, Maxgear, HEIST, Sugarflip |
| Ro og gåter | round the blossom garden | Swirls, MiniMaze, Zoodoku, Ordhagen |
| Arkivet | round the library | Supermine, Supermine Adventure |

Three portals stand on the main island. Walk through one and along its bridge
into a bank of cloud, and when the mist clears you are walking in to a landing
in another part of the sky, with its games in an arc ahead. You come back the
way you went. It happens on the planks and only there: flying past, or falling
off the side, changes nothing. `js/gates.js` moves you from the one bridge to the other where
the mist hides everything, which is why the zones can share coordinates; the
main island, portals, bridges and landings are `gateways.py`; the furniture's
places are `FURNISH` in `js/room.js`. *Alle spill* in the menu goes
straight to a machine. The newest game (last in `games.json`) has a second
machine on the main island.

**Adding a game**: put its island in a zone with room (`MAX_PER_ZONE`, six),
in the arc round that zone's landing; `tools/check-registry.mjs` says if it
collides or the zone is full. **Archiving one**: change its island's `zone` to
`archive` in `PLATFORMS` and `ISLAND_MODELS`, move its line in `movers`, and move its card on the front
page. The archive holds the games' own islands; it will want a hall of machines
instead when there are more than six.

MiniMaze occupies **The marble garden**: a floating wooden
board in matte dark walnut, with brass trim and a miniature of its first maze, Roll.
A felt-lined spare-marble tray, tilt wheels, screw heads, underside runners,
and a brass route inlay finish the workshop. A steel marble
traces the route to the brass cup. `js/minimaze.js` builds the island locally;
its prop geometry supplies its collision boxes. The cabinet stands in the
clear eastern lane. Its registry artwork and island module are cached with
the arcade shell. Its take-home machine stands 2.4 m west of the cabinet,
square to it and facing the same way, between the cabinet and the maze
plinth.

Zoodoku occupies **The puzzle meadow**: the island is the game board.
Its deck is exactly nine 1.2 m cells square, cream with the game's teal ink —
thin cell lines, thick box lines — on a slab of its meadow teal with a sunflower
reveal, and the nine animal colours studded in order along the two faces the
welcome cloud looks at. The game starts children on a 4×4 of animals and climbs
to the 9×9 of digits, so both are here: a starter tray on the hub-facing corner
where the first four animals (fox, frog, whale, lion) stand on their tokens in
a real, valid 4×4 with gaps left, and the 9×9's givens as chunky rounded tiles,
each digit in its animal's colour. A giant pencil lies along the back row.
Nine number blocks circle the board; every few seconds the one best placed
drifts in, settles into an empty cell where its digit belongs in the board's
solution, and lifts off again. Landing cells are held to the western half so no
flight crosses the cabinet, the mast or the animals. `js/zoodoku.js` builds it
all in code, hands its static meshes back for `mergeStatic` (about two hundred
become twenty-odd) and its props' collision boxes to `room.js`; the digits are
one canvas atlas in system fonts. Land on the open northwest corner and cross
to the cabinet, which faces back the way you came. Its cabinet art is
`assets/games/zoodoku.svg`, cached with the shell like MiniMaze's, so the
machine has a face before the game is deployed. It has no take-home machine
yet; the board keeps `(22.6, 18.0)` beside the cabinet clear for one.

Geometry Pong occupies **The hexagon court**: the island is the table. The game is played round
one tablet lying flat, a finger on each edge, so the deck is that tablet seen
from above — a near-black slab with a hexagon arena laid into it, each side
edged in one player's neon (the game's own colours), a pale bumper at every
corner, two faint echoes of the hexagon inside it, and each player's glyph
(circle, triangle, square, diamond, pentagon, hexagon) on the deck outside
their side. A tapered hexagonal keel underneath echoes the arena for anyone
looking up from the dam. Two balls play a real, cheap game: a ball bounces off
the paddles the way the game's do, takes the colour of the last paddle to hit
it, and a ball through a side seals it for two seconds with a barrier in the
scorer's colour that slams in from both corners and opens from the middle out.
`js/geometrypong.js` builds it all in code: its still meshes go to
`mergeStatic` as one vertex-coloured matte and one draw per neon colour, the
six paddles and two balls are the only moving meshes, and nothing moves while
the court is out of view or far away. Land on the hub side, cross the court,
and play on the far apron facing back over it; the take-home machine stands
2.4 m along that apron, square to the cabinet. The cabinet art is the game's
own 192 px icon, `assets/games/geometry_pong-192.png`, cached with the shell.

Starswing occupies **The star ladder**: the island is
the climb. Over a night-blue deck painted with a dim nebula stands the game's
sky turned on its edge to face the welcome cloud — five stars zigzagging up
eight metres, one in each of the game's zone colours in the order you meet
them, each with its four-point sparkle, and gold stardust between. One comet
plays the game: it swings round a star on a beam of light, lets go when it is
heading for the next, is caught, and swings again, its tail taking the colour
of the star it last held; off the top it falls back to the first. `js/starswing.js`
builds it all in code: the deck, keel, mast and nebula are one vertex-coloured
matte, the stars and lights one draw per colour, and the comet, its beam and
four tail beads are the only movers, still while the island is out of view.
Land on the hub side, walk in under the ladder, and play on the far apron
facing back at it; the take-home machine stands 2.4 m north along that apron.
The cabinet art is the game's own 192 px icon,
`assets/games/starswing-192.png`, cached with the shell.

HEIST occupies **The night bank**: one city block out of the game's comic book at night,
in its own navy, mustard, cream and siren colours. A navy street runs all the
way round with a mustard centre line, cream kerbs and a zebra crossing on the
hub side; in the middle a little stone bank faces the welcome cloud, with four
columns, a mustard frieze, a gold coin in the pediment (no words, as in the
game) and between the columns a giant round vault door that is the game's own
icon — steel rim, cream face ticked like a clock, brass dial, red index mark.
Lit windows either side have laser beams crossed in front of them, and the
masked thief stands on the roof by an open skylight with his swag bag. Now and
then the dial is worked through a combination, click-stop by click-stop, and
the door swings open on a vault of gold bars before shutting again; a navy
police car with cream doors circles the block with its light bar flashing red
and blue at the game's own four times a second. `js/heist.js` builds it all in
code: its still meshes go to `mergeStatic` as one vertex-coloured matte and one
draw per glow colour, the door, the dial and the car are folded rigid groups,
and nothing moves while the block is out of view or far away. Cross the street
at the crossing and play in front of the bank, facing back toward the hub; the
take-home machine stands 2.4 m to the left, inside the kerb so the police
car's street stays clear. The cabinet art is the game's own 192 px icon,
`assets/games/heist-192.png`, cached with the shell.

Sugarflip occupies **The candy factory**: the factory from the game, on the night shift,
floated on an upside-down waffle cone with a cherry hanging from its tip. The
deck is a bar of the game's darkest chocolate scored into squares, iced round
the edge in bubblegum pink with drips running down the sides. At the back
stands the hall — chocolate walls, a zigzag roof of pink, a row of lit lemon
windows and three candy-cane chimneys puffing smoke in pink, mint and sky. Out
of its door a conveyor with mint rails climbs toward the hub to a gumball
machine whose globe is full, and on the other side stands a giant lollipop.
One gumball plays the game's serve backwards: it rolls out of the door, rides
the belt up, hops into the machine's lid and drops in, and the next comes out
in the next flavour. `js/sugarflip.js` builds it all in code: one
vertex-coloured matte and one draw per glow colour, the gumball the only mover,
still while the belt is out of view. Its machine is **the arcade's only one
that is not an upright**: a pinball table (`js/pinball.js`), built in code
like the islands — a chocolate cabinet on chrome legs, a coin door, a lockdown
bar, a candy-cane plunger, the game's own table in miniature under the glass
(painted once, from the game's `js/table.js` numbers) and a lit backbox whose
backglass is the factory under the SUGARFLIP wordmark, with the tagline and
PLAY on a dot-matrix strip along its foot. Its backglass is the cabinet's
screen, so it breathes and lights up as a CRT does; the coin dive goes down
onto the playfield instead, where a pinball player looks. Land on the hub side
and the table is right there, facing you, the factory behind it; the
take-home machine stands 2.4 m to its right. The table needs no icon, its
backglass being its art; the curtain takes one from the game's own manifest.

**Spectacles** (*Fyrverkeriplassen*) is not a game's island: it is where the
arcade puts on shows, at `(9.25, 2, 29.5)`, past Swirls' quiet cloud and seen
from the hub in the gap between it and Zoodoku. A fireworks ground dressed
like a travelling show: a plank deck with gilded edging and a scalloped pink
and cream valance over a cloud-hugged keel, a painted launch circle, festoons
of pink, gold and cyan bulbs, a striped pyro canopy, mortar racks, shell
crates, a plunger console, twin searchlights, and a chaser-bulb marquee at
the back facing the hub, with the island's name lettered on it in the
player's language. On it so far: one rocket pad with three free rockets
(`js/rockets.js`) — a gold peony, a cyan and pink ring and a green willow,
each refilling a few seconds after it bursts. It is a feel test for bigger
shows that may come later; whatever comes is watched, never played, and no
price ever appears in the sky. `assets/3d/source/spectacles_island.py`
generates `spectacles-island.glb` and its `.blend` (preview:
`assets/3d/previews/spectacles-island.png`), which keeps the launch circle
and the rockets' flight path clear; `js/room.js` carries its blockers in
`ISLAND_MODELS`, and `js/spectacles.js` letters the name and builds the old
plain island if the model does not arrive. The rockets' particle systems are
built on the first launch.

Lobbots occupies **The proving ground** at `(-19, .5, 18)`: a slice of the
game's own hill, floating. Its sides are the in-game strata and rust seam under
the pale crust, a berm with a crater bitten out of it runs along the back, and
the walls have a dud shell, a pipe, a crate and a fossil sticking out of them.
On the deck: a test pad, scorch craters, footprints, a nuke on its cradle, a
rack of the arsenal, ammo crates, a wreck that has just cooked off, a wind sock,
and two walkers that are the game's own. Their hull plates are the polygons
`lobbots/js/render/mech-draw.js` paints, extruded in the same sprite
coordinates, and their legs use its IK. Ember and Cobalt, the first two seats.
A dotted trail of Cobalt's last shot still hangs in the air. Its cabinet and
take-home machine face across the open deck.
`assets/3d/source/lobbots_island.py` generates the separate
`lobbots-island.glb` and editable `.blend` (preview:
`assets/3d/previews/lobbots-island.png`); `js/room.js` keeps its landing
rectangle, prop blockers and sign mast in step, and `sw.js` preloads the
island under the exact URL `room.js` asks for, which `tools/check-registry.mjs`
checks. Bump that `?v=` on both sides whenever the model changes: the runtime
cache keys on it. Rebuild with:

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --python assets/3d/source/lobbots_island.py
```

**Islands as models of their own.** Lobbots, Dam Break, Supermine and
Supermine Adventure each have a GLB of their own beside `cloud-world.glb`
(`ISLAND_MODELS` in `js/room.js`), so changing one never makes everyone
download the 19 MB world again. Each entry names the cloud-world meshes it
replaces (disposed once the new file arrives), its blockers, and its `?v=`;
`sw.js` preloads every one and `tools/check-registry.mjs` holds the two in
step. A file that fails to load leaves the old island and its old blockers.
- **Battle Maze** (`battle_maze_island.py`): a keep, two gatehouses, the
  arena's inlaid sun and a maze to walk; two of the game's own knights duel on
  the sun (`battle-maze-duel.glb`, posed by `battle_maze_figures.mjs`).
- **The main island, portals and landings** (`gateways.py -- island|main|action|calm|archive`), on the
  helpers in `facets.py` that the labyrinth shares.
- **Dam Break** (`dam_island_v2.py`): a slice cut from a level — banded
  terrain, the reservoir in the game's depth bands, a player-built crib dam
  of the game's materials about to fail, the house it protects.
- **Supermine** (`supermine_island_v2.py`): the game's own rig with ten of its
  upgrades, an ore bank of its minerals in their sprite outlines, a skip per ore.
- **NeonFox** (`neonfox_island_v2.py`): the game's arena rim with gaps on the
  hub-facing sides, corner pylons and a scoreboard in the six player colours,
  over the floor's six roaming lines. Above it, a glass roof where four foxes
  play the game's rule out of everyone's way (`js/foxrace.js`): ride, leave a
  wall of light, touch one and crash, last one riding wins and the round
  resets. The foxes are the game's own model, posed mid-stride and lightened
  from 413k to 12k triangles by `neonfox_rider_from_game.py`
  (`neonfox-rider.glb`; side by side with the original in
  `previews/neonfox-rider-vs-game.png`); the island's low-poly rider is only
  the fallback if that file does not arrive.
- **Supermine Adventure** (`adventure_island_v2.py`): six of its minerals on
  plinths, a strata face of deposits, the game's auger rig; the assay office
  and the miners' bridge are still cloud-world's.
Previews are in `assets/3d/previews/`. Rebuild any of them with
`Blender --background --python assets/3d/source/<name>.py`, then bump its `?v=`
in both `room.js` and `sw.js`.

**Machines face their approach.** `SLOTS` in `js/room.js` stores each cabinet’s
position and orientation. Most face the hub; where scenery defines a walking
lane, the cabinet faces across that lane.

## What it does

- **Eight machines, eight real games.** `games.json` is the registry. A slug added
  there gets a machine wearing that game's own name on the marquee, its own
  icon on the CRT, and a neon tint derived from it. Which cloud it lands on is
  one line in `PLACEMENT`; anything unnamed takes the first free standing.
- **The cloud always comes back.** Walk off an edge and you fall for half a
  second — long enough to register as a mistake — and then the cloud is under
  you and you are flying. No damage, no reset, no way to get stuck, because
  this is a launcher and you should not be able to lose in one.
- **A name board on every platform's mast**, big enough to read from the
  welcome cloud and in that platform's own colour. Drawn at runtime, since only
  `games.json` knows what it should say. There used to be a signpost in the
  middle of the arrival island too, with an arm pointing at each platform; the
  islands ring the hub now, so it was pointing at things already in view.

- **A mailbox on the welcome cloud**, beside the dresser, and it answers back.
  Press `E` for the thread so far, a row of tags for what the letter is about,
  and a sheet to write on. A letter carries `{ message, game, version, mailbox }`
  — that last one a random name for the browser, minted on the first letter,
  which is the only reason an answer can find its way home. It is not the
  cosmetics key and must not become one (§7).
  **The conversation is stored in two halves and joined on the device**: what
  the player wrote never leaves their browser, and what the arcade wrote is
  `mail/<id>.json`, committed by hand. So answering never republishes a child's
  words. Letters arrive at Forminit (EEA storage, no expiring archive);
  `POST_TO` in `js/mailbox.js` is the whole inbound wiring, and emptying it
  turns the box off without taking it out of the world. Answering is
  `node tools/reply.mjs <id> "…"` and a push — see `mail/README.md`.

## How it finds the games

`games.json` is the only thing you edit. Everything on a machine is read at
runtime from the game's own hosted files, in this order:

1. `<base>/manifest.webmanifest` — name, description, theme colour, icons.
2. Otherwise the page at `<base>/`: its `<link rel="manifest">`, or a
   meta-refresh / canonical redirect followed once (this is how fishtank,
   which lives at `/fishtank/client/`, is found), or its `<title>` and
   `<meta name="description">` / `theme-color`.
3. Otherwise the slug, prettified (`dam_break` becomes "Dam Break").

It degrades at every step, so a missing field gives a worse machine, never a
broken one. A game with no resolvable icon still gets a cabinet.

**Where** the games are is resolved differently, and it is what makes
localhost work with no configuration: they are siblings of `/arcade/`, so one
level up from this page — true both on `ivaruf.github.io` and under
`python3 -m http.server` in `~/projects/games`. That is tried first, and
`games.json`'s `origin` is the fallback when nothing answers locally.

### Adding a game

```json
"games": ["fishtank", "swirls", "my_new_game"]
```

An entry can be an object when the automatic answer is wrong:

```json
{ "slug": "my_new_game", "path": "my_new_game/dist/", "name": "Nicer Name",
  "tagline": "Short caps line", "description": "…", "theme": "#101820",
  "accent": "#ff3fa4", "icon": "https://…/icon.png", "url": "https://…/play/" }
```

Every field is optional except `slug`.

### Two languages

The arcade speaks bokmål and English, Norwegian by default, switched live from
the welcome card or the menu (hub `CLAUDE.md` §2, "Two languages, Norwegian
first"; the choice is the hub-wide `arcade.lang.v1`). Every word lives in
`js/i18n.js` except the game cards, which come from here: the manifest is the
game's one language and reads as the English card, and an entry may add
Norwegian beside it —

```json
{ "slug": "minimaze", "tagline": "Tilt. Roll. Find your way.",
  "nb": { "tagline": "Vipp. Trill. Finn veien.", "description": "…" } }
```

— which the cabinet screen shows when the arcade is in Norwegian, falling back
to the English whenever a field is missing. A bare slug still works and shows
its English card in both. `tools/check-registry.mjs` checks the shape.

## One PWA opening another

A machine opens its game **inside the arcade**, in a same-origin iframe, so:

- the game's own service worker registers and serves it exactly as it would
  standalone, and an already-installed game plays offline in here;
- its `localStorage` and IndexedDB are the same ones it uses standalone, and
  the same ones the arcade sees — a future shared inventory can live in one
  namespaced key on this origin and be read by every game;
- fullscreen, gamepad, wake lock, pointer lock and motion sensors are
  delegated through the iframe's `allow` attribute.

`#play=<slug>` is the source of truth, so the back button and Android's back
gesture leave a game, and `…/arcade/#play=swirls` deep-links straight into one.

What does not cross the frame: the game's own install prompt, and its manifest
`display` mode (the arcade's applies).

## Every game's own way out

Every game in the arcade has a quit of its own, in its own colours and its own
words. What they share is one line in the `<head>`:

```html
<script src="../arcade/exit.js" defer></script>
```

**`exit.js` draws nothing.** The button belongs to the game — a generic chip
dropped into six different games is the thing §2 of the hub rules warns about,
and an earlier version of this file did exactly that before being talked out of
it. What a game cannot work out for itself is what quitting should *do*, and
that is what the file is for.

It is a **classic script, not a module**, on purpose: a game loading it takes a
runtime dependency on this repo, and a failed fetch inside a module graph
aborts the whole graph. Deferred and classic, `/arcade/` being unreachable
costs the game its quit button and nothing else — which is why every game
checks for `window.ArcadeExit` before building one.

### The three ways a game is open

| how it was opened | what quit means |
| --- | --- |
| **framed** | an iframe with a launcher behind it — hand the player back to the sky |
| installed | its own PWA window — close it |
| an ordinary tab | no script may close it, so **go** to the arcade instead |

`ArcadeExit.quit()` tells them apart and does the right one. It returns a
promise resolving to `'arcade'`, `'home'` or `'refused'`; there is deliberately
no `'closed'`, because if the window really closes the page stops existing and
nothing could observe it. So a game handles only the outcomes where it is still
alive to handle them — in practice, `'refused'` and nothing else.

**Read the first row as FRAMED, not "in the arcade", because that distinction
was a bug.** Whether the thing behind us is the arcade is a question that can
*fail to be answered* — `inArcade()` reads the parent's path, which throws for
a cross-origin parent — while being framed at all is knowable either way. This
used to ask `inArcade()` first and fall through to `window.close()`, so a game
in a cross-origin arcade ran `window.close()` inside an iframe, where it does
nothing, and 250 ms later apologised for a refusal that never happened. A
button labelled BACK turned into "close this tab yourself". Cross-origin is not
exotic: the registry falls back to `games.json`'s `origin`, so any arcade
served where the games are not its siblings frames the live game (§ hub rules,
"same-origin is the live site's luck").

The third row changed with it. There was never anything to close in a tab
either, so that button's only possible outcome was the same apology — but the
arcade is a URL, and a game that can load `../arcade/exit.js` can go to
`../arcade/`. `exit.js` works out where that is from its own `src`, so it is
right on `ivaruf.github.io`, on localhost, in a fork, and from `/fishtank/client/`
two levels down. Only the installed case can still fail, and only on iOS.

`ArcadeExit.verb({ arcade, app })` picks the label, so six games do not each
guess differently and none promises something that will not happen. It asks the
same three questions in the same order as `quit()`, so the word and the deed
cannot disagree. A third key, `tab`, is accepted and ignored — every game still
passes one, none needs to now, and removing it from six repos buys nothing.

```js
if (window.ArcadeExit) {
  button.textContent = ArcadeExit.verb({ arcade: '◂ BACK TO THE ARCADE', app: '✕ CLOSE' });
  button.addEventListener('click', () => ArcadeExit.quit().then((how) => {
    if (how === 'refused') button.textContent = 'CLOSE THIS TAB YOURSELF';
  }));
}
```

`framed()`, `inArcade()`, `standalone()` and `leave()` are there too. The
arcade loads `exit.js` itself for `standalone()` alone, which is how the
install offer knows to stay quiet inside an arcade that is already installed.

Where each game puts its button, and it has to be somewhere a player who has
not started anything can reach — the pause card alone is not a way out, because
the pause card is behind a run: `supermine` and `supermine_adventure` on the
menu they land on *and* in the pause card under a hairline (the adventure arms
the pause one twice, like everything there that throws a run away); `dam_break`
on the title and level screens; `maxgear` on the title and pause menus;
`swirls` across the foot of the gear panel, which is always on screen;
`fishtank` in the panel its corner ✕ opens from anywhere.

### The back-to-arcade pill is a fallback

The launcher still carries its own pill — the hub's back arrow and "Tilbake til
arkaden" / "Back to arcade", the words every game's own exit wears (it said
`◂ FLOOR` until 2026-10-11) — but it starts `hidden`. Once
the game is revealed, the launcher decides whether it has a quit of its own and
shows the pill **only if it does not**. In normal play the pill is gone,
because the game's own quit is better dressed and better worded than ours could
be. But `games.json` is open: a slug can be added whose repo has never heard of
`exit.js`, and a game with no way out and no pill is a trap rather than a worse
card.

It asks **two ways**, because one of them cannot always be asked. Reading
`contentWindow.ArcadeExit` is a fact for a same-origin game and *throws* for a
cross-origin one — and a game we cannot interrogate is not a game without a
quit. So `exit.js` also posts `{ arcade: 'exit-ready' }` to its parent as it
loads, and either answer counts. The decision is made when the game is
revealed rather than on `load`, because a posted message is a task the parent
runs when it gets to it and it was measured arriving *after* the load event —
which made the pill appear and then take itself away again.

### How leaving works

The launcher publishes its own way out as `window.arcadeLeave`, and `leave()`
calls it. Both live in this repository, so that is one repo's contract rather
than seven — and it has to be the launcher's function rather than plain
`history.back()`, because leaving is not one thing:

- arriving by flying to a machine **pushes** a `#play=<slug>` entry, and the
  way out is to unwind it so the back button, Escape and the game's own quit
  all leave the same trail;
- arriving by **deep link** pushes nothing, and `history.back()` would take the
  player out of the arcade altogether. `leaveGame()` in `js/main.js` checks
  `history.state`, clears the hash where it stands, and unloads directly.

Three routes, in descending order of certainty:

1. `window.parent.arcadeLeave()` — exact, and same-origin only.
2. `postMessage({ arcade: 'leave' })` — the one that survives a **cross-origin**
   parent, where every property of `window.parent` throws. `launcher.js`
   answers it and checks the message came from the frame it opened.
3. `history.back()`, on a 900 ms timer, and last for two reasons: a launcher
   that heard the message has already unwound its own entry, so doing both
   would leave twice; and back() is outright *wrong* for a deep link, per the
   bullets above. A launcher that handled the message removed the iframe long
   before the timer fires, and removing an iframe destroys its timers — so this
   runs only when nothing was listening.

`history.back()` also remains the fallback for a launcher served from a cache
older than `exit.js` — the shell and the games are cached by separate workers,
so an old launcher framing a new game is a real state during a rollout.

## Going in with others

A switch on the welcome card, on by default: everybody who is inside sees each other's gophers, names and hats run
about. There is no host, no vote and no limit on how many. Each device holds a connection to about eight neighbours
(four on a potato) and hears of the rest through them; `js/crowd.js` explains how, `js/meet.js` makes the connections,
`js/folk.js` draws everybody with one gopher's worth of draw calls. With the switch off, nothing is sent.

Connections are direct, so neighbours can see each other's IP address, and the card says so above the button. The
hub's relay is used only where no direct way exists. People find each other through the public PeerJS broker, as in the
games: one visitor keeps the door there and introduces whoever comes, and a neighbour takes over when it leaves
(`js/door.js`). `tools/match/worker.js` is a matchmaker of our own that was never deployed, and nothing uses it.

To try it here, beside the usual server on 7777:

```sh
node tools/match/local.mjs          # a broker of our own, so tests stay off the public one; add "8795 <address>" to reach it from a phone
node tools/check-crowd.mjs          # simulated crowds of 2 to 100, and our own broker
```

`tools/match/gophers.html?n=5` is a page of make-believe visitors, all named TEST.

## Controls

| Input | On a cloud | In the air |
| --- | --- | --- |
| `W` `A` `S` `D` / arrows | Walk, relative to the camera | Fly |
| `Space` | Hop. Again in the air to take off | Hold to rise |
| `Shift` | Sprint | Hold to sink |
| `E` / `Enter` | Play the machine you are standing at | — |
| `Escape` | Open the menu; or leave a running game | Open the menu |
| Drag / wheel | Orbit / zoom | Same |

The top right of the floor HUD carries the hub's three plates, reading left to
right: **menu**, **mute**, **fullscreen**. The menu is where the two sound
levels, the sky detail and the welcome-screen setting live — it pauses the floor
on its way in, which `Escape` does too. Mute is its own press and changes
nothing but the sound; it is a master cutoff over both levels, so unmuting gives
back the mix you set. Fullscreen appears only where the browser has element
fullscreen to give, and on a phone the same press pins landscape.

All three go away while a game is running in the cabinet, because the game
brings its own corner — see the comment in `js/main.js` where the HUD is
hidden. From the player's side the corner never moves; it only changes owner.

Flying is the only way between platforms, which is the point. Landing is the
only way to play a machine, which is why walking still matters.

Touch gets a floating stick on the left half, hop and sprint on the right, and
a PLAY button that only exists while a machine is within reach. A gamepad works
too: left stick walks, right stick looks, A hops, X or B plays, Start pauses.

## Running it

Nothing to build. Serve the hub and open the page:

```sh
cd ~/projects/games
python3 -m http.server 8000
# http://127.0.0.1:8000/arcade/
```

Babylon.js comes from jsDelivr, pinned to 8.56.2 with an integrity hash — the
same pin fishtank ships, so a visitor who has played that already has the
bytes. There is no vendored copy, so **the first visit needs the network**; the
boot card says so plainly if the script never arrives.

## How it is put together

| File | Owns |
| --- | --- |
| `js/main.js` | Phases, movement, collision, the camera, the coin |
| `js/room.js` | The platforms, the sky box, the placements, the mood |
| `js/gates.js` | The portals' names and light, the mist, and the crossing between zones |
| `js/cabinets.js` | One machine per game: tint, marquee, CRT art, floor mark |
| `js/pinball.js` | Sugarflip's machine, the one table: body, playfield, backglass |
| `js/gopher.js` | Two models, one pivot, and all the procedural animation |
| `js/launcher.js` | The handover from cabinet screen to running game |
| `js/registry.js` | `games.json` → titles, icons, colours, URLs |
| `js/signs.js` | Each platform's name board |
| `js/i18n.js` | Every word, in bokmål and English, and the live switch |
| `js/controls.js` | Keyboard, touch stick, gamepad, all answering the same questions |
| `js/audio.js` | The sky synthesized, plus the theme on its own bus |
| `js/screen.js` | Fullscreen, the landscape lock, and the worker registration |
| `js/aquarium.js` | The fish in the tank |

Read the header of `js/room.js` before touching any coordinate. Blender is Z-up
and the glTF loader mirrors X, and the two together are the only thing standing
between you and a sign facing backwards. Everything is authored in game
coordinates by `assets/3d/source/build_clouds.py` and converted on the way out,
so those numbers and `room.js`'s are the same numbers.

### The world is platforms and one box

There is no navmesh and no physics engine. `PLATFORMS` are rectangles at
heights — the highest one at or below you is the ground, and off the edge there
is simply nothing, which is what the cloud-catch exists to answer. `SKY` is a
single box you cannot leave. That is the whole world model.

An earlier version of this file described nine interlocking volumes, arches, a
skylight, a stairwell, a ceiling height per room and a roof to hide when the
camera rose past it. Every one existed because flight had been bolted onto a
place with walls. Making the sky the level deleted all of them.

### The one thing that is not real

You cannot texture an iframe onto a mesh — WebGL cannot sample a live document,
and no trick makes it possible. So the game is never *on* the model. The CRT's
corners are projected from 3D into screen pixels and the game's iframe is
revealed through a `clip-path` matching that rectangle, scaled down to fit it,
then both animate away. The cabinet screen becomes the game's screen becomes
the whole screen, and the only thing that moved was a clip. `js/launcher.js`
explains the mechanics.

## Assets

Models come from `assets/3d/`, which is a static kit with its own
[README](assets/3d/README.md):

- `cloud-world.glb` — the whole sky: five platforms and their structures at
  final positions, built by `assets/3d/source/build_clouds.py`
- `machine-classic.glb` — the one cabinet kind, stamped out of an
  `AssetContainer` with materials cloned so each machine takes its game's
  colour. The kit's racer and dance cabinets are not used: a seat and a floor
  pad each stick a metre and a half into a nine-metre platform. The one
  machine that is not this upright is Sugarflip's pinball table, built in code
  by `js/pinball.js` and given an island of its own to stand on.
- `gopher-scarf.glb`, `gopher-scarf-cloud.glb` — the player, in both forms

**The clouds are metaballs, not spheres.** This is the one place in the hub
where primitives were not good enough: scattered UV spheres read as a heap of
balls however many you use, because each keeps its own silhouette, and a flat
slab with spheres round the rim reads as a table with a doily. Metaball
elements merge into a single surface with soft saddles between the lobes, which
is what makes a thing look like cloud. Their radius has to exceed their spacing
or they never fuse — that is the whole trick.

`audio/theme.m4a` is the theme, looped with `loopStart` set past the decoder's
priming silence so the seam is inaudible. It has its own switch in the pause
menu, separate from the synthesized sound, and it ducks rather than restarts
while a game has the machine.

## Installing it

Manifest, icons, and one service worker at `/arcade/`. `display: fullscreen`,
`orientation: landscape`. On a touch device held upright you get a rotate
prompt instead of a squeezed sky, and its button goes fullscreen *and* pins
landscape in one tap — a page may only pin its orientation while fullscreen,
which is why `js/screen.js` owns both. Where a browser cannot pin, only the
button's label changes; where there is no fullscreen at all, both buttons hide
and the prompt stands on its own.

There is no way out of the sky itself, and that is a decision rather than a
gap. A ring on the welcome cloud used to close an installed arcade, and it
worked once per launch at best: a browser only lets a page close a window
whose session history holds a single entry, and playing any machine pushes a
`#play=` entry that going back never removes. So from the first game onward
`window.close()` was refused for the rest of the session — and on iOS, where a
home-screen app may never close itself, it was refused from the start. A way
out that works for the first thirty seconds is worse than none, so the arcade
is closed the way every installed app is closed: by the system. The games keep
their own quit, which hands them back to the sky.

## Deploying

Push to `main`; Pages serves the root of the branch. **Bump `VERSION` in
`sw.js` on every deploy** and keep the one-line comment describing the release.

Two caches, and the split matters: `arcade-shell-<VERSION>` holds the page, its
modules, its stylesheet and its icons, and is dropped on every bump.
`arcade-runtime` holds the games' manifests and icons and everything heavy in
scope — the models, the theme, Babylon — and survives bumps, so a stylesheet
change does not re-download nine megabytes of gopher.

Both are stale-while-revalidate: answer from cache at once, refresh in the
background. A new build appears on the visit *after* it is deployed, and the
page is never reloaded underneath a running game.

## Icons

```sh
python3 tools/make-icons.py
```

The motif is the owner's drawing of the gopher on a cloud, committed at
`icons/source/gopher-cloud.png`, and the script crops, masks, pads and resizes
rather than drawing. That is a deliberate exception to §4 of the hub rules: the
icon set is still reproducible from committed inputs by one command, which was
the point of the rule; Pillow drawing it was not.

## Known limits

These are honest, not oversights.

- **One online visit before it works offline**, because Babylon is not vendored
  and the models are 2.5 MB. This matters more than it used to: there is no
  longer a lightweight grid to fall back to, so a device that cannot reach
  jsDelivr, or cannot run WebGL, cannot reach the games from here at all.
- **Nothing is merged.** About 400 meshes, world matrices frozen and picking
  off, one glow pass. Comfortable on a laptop and fine on a recent tablet; if it
  needs to be cheaper, merging each cabinet into one multi-material mesh is the
  next move, and the reason it was not done is that the glTF loader's mirrored
  root makes `MergeMeshes` a coin toss on winding order.
- **`SLOTS` in `js/room.js` is a floor plan, not a limit on the arcade.** It
  holds two machines per platform; beyond that a game gets no cabinet.
- **Collision boxes are written by hand** to match `build_clouds.py`. Move a
  bench in one and it walks through you in the other. They sit next to each
  other in both files and both say so.
- **`Escape` only leaves a game when this page has focus**, which it usually
  does not once the game has loaded. The game's own quit is the way out, and
  the back button works too.

## Playtest checklist

1. Title card over the sky, camera drifting. **Walk in.**
2. Turn a full circle on the welcome cloud: all four islands should be in
   view, one per side, each with its name board readable from here.
3. Jump, jump again — the cloud comes under you and you are flying. Walk off an
   edge instead: you fall for about half a second and it catches you.
4. Fly to a machine and land. The mark under you lights, the callout names the
   game, the gopher turns to face it.
5. `E`. Coin drops, camera to the glass, the game appears **on the cabinet
   screen**, then opens out. Play it.
6. Quit from inside the game, using the game's own button. It shrinks back into
   the cabinet, the HUD returns, the URL hash is clear and no iframe is left.
   No back-to-arcade pill should have been on screen while it was running, and
   the game's keys (Escape included) should have worked without clicking into
   it first.
7. Back button from inside a game leaves it the same way.
8. `…/arcade/#play=supermine` lands straight in that game; quitting puts you at
   the outcrop rather than throwing you out of the arcade.
9. On a phone: drag anywhere to look around. No text selection, no magnifier.
   Held upright you get the rotate prompt; its button goes fullscreen and turns
   the sky in one tap.
10. Sound: the theme, plus blips from machines near you. Both levels in the
    menu do what they say and survive a reload, and the corner's mute silences
    everything in one press without losing where they were set.
11. `…/arcade/cloudnine/` still arrives here.
12. Language: a first visit opens in Norwegian whatever the browser says. Press
    **English** on the welcome card — every word on it, the boards in the sky,
    the cabinet screens and the HUD switch at once. Open the menu mid-flight and
    switch back to **Norsk**: the menu stays open, the sky stays paused, and the
    choice survives a reload (and opens every game in the same language).
