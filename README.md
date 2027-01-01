# agent-ux

Single-file browser games and scenes. Each one is a self-contained HTML page: open it in a browser and play.

| File | What it is |
| --- | --- |
| `family-knockout.html` | **Family Knockout**, a family party game: race and survive round by round to win the crown. 1 player, or 2 players split-screen, against AI beans. |
| `cowboy-duel.html` | **Quick Draw**, a pixel-art cowboy duel. |
| `ocean.html` | **Open Water**, a sailing and fishing game on a realistic 3D ocean. |
| `ocean-scene-v1.html` | The earlier ocean scenery, with no gameplay. |
| `neon-dash.html` | **Neon Dash**, a 2.5D rhythm runner built from the boys' own runner game. 1 player, or a 2-player split-screen race. |
| `robot-battle.html` | **Robot Battle**, a mech fight-and-fix game. Beat glitched robots and bosses, fix them into your squad with multiplication and division facts and wiring puzzles, and build your mech in the garage and body shop. Each player has their own profile, and a parent view shows their progress. |
| `wild-world.html` | **Wild World**, an endless 3D world full of animals. Meet an animal, then spell its name to change into it and use its power. 29 animals across 8 places (farm, forest, savanna, water, snowy peaks, jungle, desert and cave), and two players can explore together on two iPads over the home Wi-Fi (`node scripts/ww-relay.mjs`). |
| `cube-cooperation.html` | **Cube Cooperation**, a puzzle game for two players together, on one screen or on two devices over the home Wi-Fi (`node scripts/ww-relay.mjs`). You're both inside a big 3D cube, and you can only get out by helping each other. 16 levels with buttons, blocks, lasers, ice, springs, teleporters, moving platforms and gravity that flips, two kinds of enemy and three items that beat them, a hint button, and no timer. You can also make your own cubes, on screen or on paper first. |

## Running

Open a file directly in Chrome, or serve the folder:

```sh
python3 -m http.server 8765
# then open http://localhost:8765/family-knockout.html
```

The 3D pages load [three.js](https://threejs.org/) from the jsDelivr CDN and fonts from Google Fonts, so they need an internet connection.

## Checking

```sh
./scripts/check-html.sh            # every .html in the repo root
./scripts/check-html.sh ocean.html # or just the files you name
```

It runs `node --check` over each page's inline `<script>` blocks and exits non-zero on a syntax error. It does not catch runtime errors or a broken CDN import, so still open the page after a change.

Robot Battle has its own checks (`scripts/rb-*.mjs`). To run the ones a change needs, after a `git fetch`:

```sh
node scripts/rb-changed.mjs --dry-run  # what it would run for what differs from origin/main, and why
node scripts/rb-changed.mjs            # run them, up to two at a time, each with its own headless Chrome
```

It runs everything when the page itself, the shared core or a file it doesn't know changed. `--help` has the other options.

## Family Knockout

A show of 12, 20 or 30 beans plays through race and survival rounds to a final, and the last bean standing wins the crown.

- **Rounds:** Knock Knock, Hammer Run (race); Skip Rope, Wall Rush (survival); Tile Drop (final).
- **Show flow:** lobby, bean customiser, matchmaking, round roulette, level flyover, 3-2-1-GO, qualified/eliminated banners, results, then the winner.
- **Settings:** bot skill (Easy / Normal / Hard), plus spectating after you're eliminated.

**Controls**

| | Move | Jump | Dive | Grab | Camera |
| --- | --- | --- | --- | --- | --- |
| Player 1 | WASD | Space | F | G / Left Shift | Q / E, or mouse in solo |
| Player 2 | Arrows | `/` or Enter | `.` | `,` / Right Shift | `;` / `'` |
| Gamepad | Left stick | A | X / B | RT | Right stick |

Esc / Start pauses, and M toggles the music.

Everything is built in code: the characters, levels and synthesized audio. No assets from the original game are included. *Fall Guys* is a trademark of Epic Games / Mediatonic. This is an unofficial, non-commercial fan project with no affiliation or endorsement.

## Open Water (ocean.html)

You skipper an 11 m sloop on the open Atlantic off the Outer Banks. You sail to where the fish are, stop the boat, and fish for them with rod and reel. A controls card opens on first launch, and you can bring it back any time with `?`.

**Conditions:** a panel lets you set the time of day, the sea state (calm to gale) and the weather (sunny, rain or storm). The sky, light, waves, foam and fog all follow these settings. Storms bring lightning, and there's a moon and stars at night.

**Sailing**

- Boat speed depends on your angle to the wind. You can't sail within about 40° of it: the sails luff and you stop ("in irons"). A beam reach is fastest.
- Trim the mainsheet yourself or leave auto-trim on. The boat heels in a breeze, the sails swing across when you tack or gybe, and you get a warning when you're carrying too much sail.
- Dropping the sails is how you stop: the boat coasts to a drift.
- On-screen instruments show heading, speed, wind and a trim gauge. A fish finder shows the bottom and any fish below the boat.
- A spotter hint gives the bearing to the nearest birds working the water ("Birds working off the port bow, 800 m"). Birds diving and splashes at the surface mean feeding fish.

**Fishing** (only when the boat is drifting at under 2 knots)

- **Tackle:** a casting spoon (needs retrieving), a bucktail jig (let it sink, then jig it) or live bait under a float (watch for nibbles, then wait for the float to go under).
- **Cast:** hold to wind up the cast and release to throw. Lures sink in real time, and bites depend on species, depth, how the lure is moving, time of day (dawn and dusk are best) and weather.
- **Strike:** when a fish takes, you have a moment to set the hook.
- **Fight:** reel against the drag. Too much drag snaps the 20 lb line, slack line lets the fish throw the hook, and big fish can take all your line. Mahi jump.
- **Land:** net or gaff the tired fish alongside. It ends up lying on deck, with a card showing its weight and length, and you choose to keep or release it. A catch log is saved in your browser.
- **Species:** Spanish and king mackerel, bluefish, false albacore, mahi-mahi, yellowfin tuna, cobia and red drum. The fish are public-domain photographs (US FDA, NOAA, Smithsonian, via Wikimedia Commons).

**Controls**

| Sailing | | Fishing | |
| --- | --- | --- | --- |
| A / D | Steer | F | Pick up / stow the rod |
| W / S | Sheet in / ease | Hold Space | Wind up a cast, release to throw |
| T | Auto-trim on / off | Space | Strike · net the fish |
| Space | Hoist / drop sails | Hold E or right mouse | Reel in |
| C | Chase / cockpit camera | Scroll or `[` `]` | Drag setting |
| Drag · scroll | Look around · zoom | 1 / 2 / 3 | Spoon / jig / live bait |

L opens the catch log, M toggles sound and H hides the conditions panel. Sound is generated in the browser and starts on your first key press. It's keyboard and mouse only, with no touch controls.

## Neon Dash (neon-dash.html)

The boys designed this game in their "Coding with Dad" class, starting from their own Canvas2D runner game. Neon Dash keeps all of their ideas and rebuilds them with glowing 3D graphics and music that drives the level.

**The four modes, each with its own world and music**

| Mode | Portal | World | How it plays |
| --- | --- | --- | --- |
| Cube | blue | Neon City | Tap or hold to jump. A jump lasts exactly one beat. |
| Ship | pink | Outer Space | Hold to fly up and let go to drop. |
| Up/Down | green | Crystal Cave | Tap to flip between the floor and the ceiling. |
| Spider | red | The Web | Tap to teleport straight to the other side. |

**Music drives the level.** Everything is laid out on a beat grid at 130 BPM: four blocks of running is one beat. If you jump on the kick drum, you land on the next one. Each world plays its own part of the song, and walking through a portal switches the world and the music together.

**Modes**

- **Levels:** First Steps (easy), Lift Off, Crystal Flip, and Spider's Web (hard). Each has three hidden coins.
  - The game tracks your best %, how many attempts you've made, and keeps a ghost of your best run to race against.
- **Practice:** a checkpoint drops every couple of bars once you've made it safely past. Press Z to place your own checkpoint and X to remove the last one.
- **Endless:** the original game's mode. It keeps going through every world.
  - The orange orb gives you a shield for 10 seconds.
  - The green orb gives you a super shield for 8 seconds and doubles your points.
  - The high-score board starts with OMW's scores from the original game.
- **2P race:** split-screen on one keyboard. If you crash, you go back to your last checkpoint, and the first player to the finish wins. The music follows the race clock, so a player who falls behind after a crash is slightly off the beat until the race ends.
- **Icon:** pick colours, a face and a trail for each player.

**Controls**

| | Jump / fly / flip / teleport |
| --- | --- |
| Solo | Space, W, ↑, click or tap |
| 2P race | Player 1: W or Space · Player 2: ↑ or Enter · gamepads 1 and 2 |

On the menu, use ← → to pick a level and Enter to play. During a game, Esc or P pauses, R restarts and M toggles the music.

**How it's built.** The physics runs at a fixed 240 steps a second, so it plays the same on any screen. A built-in solver runs that same physics to prove every level can be beaten, and it measures how much timing leeway each jump gets. That solver also plays the demo behind the menu.

For tests, `window.__nd` exposes `start`, `step`, `frames`, `autoplay` and `solve`.

*Geometry Dash* is a trademark of RobTop Games. Neon Dash is an unofficial, non-commercial fan project with no affiliation or endorsement, and it uses no assets from the original game.

## Wild World (wild-world.html)

Walk an endless low-poly world, meet 29 animals, and change into any animal you've met by spelling a word. Each player has their own profile, animal book and spelling level.

### How to play two players

Two players, each on their own iPad or computer, explore the same world together. It works on the home Wi-Fi only, through a small game server on the Mac:

1. On the Mac, in this folder, run `node scripts/ww-relay.mjs` (Node 22 or newer, nothing to install). It prints the addresses to open: `http://<mac-name>.local:8160/wild-world.html`, and the Mac's current IP address, for example `http://192.168.1.20:8160/wild-world.html`.
2. Open that address on both iPads. They must be on the same Wi-Fi as the Mac. The GitHub Pages copy can't reach the game server, so it explains this instead.
3. On one iPad, pause and tap **2 PLAYERS**, then **HOST**. It shows 4 animal pictures.
4. On the other iPad, pause and tap **2 PLAYERS**, then **JOIN**, then tap the same 4 pictures.

Together you see each other move. While you play together, each of you can change into your own animals and your friend's too, and an animal either of you meets goes into both books for good. When you stop playing together, you each have your own animals again (plus the ones you met together). A human can ride a friend who is a horse, an elephant or a dolphin. **RACE** and **TAG** are in the pause menu. If the server stops, both games carry on alone with nothing lost. Press Ctrl+C in the Mac's terminal to stop the server.

### Robot Battle's endless world, two players

The same game server does Robot Battle's endless world. Open `http://<mac-name>.local:8160/robot-battle.html` on both iPads, and go into the endless world on each. On one, pause and tap **2 PLAYERS**, then **HOST**; on the other, pause and tap **2 PLAYERS**, then **JOIN**, and tap the same 4 pictures. The friend who joins starts beside the host, and you drive, climb, fight and go into caves and buildings together. Whoever fixes a robot or finds a part keeps it. If the server stops, both games carry on alone with nothing lost. Waves are one player.

**Bookmark `http://<mac-name>.local:8160/wild-world.html` on each iPad as the home copy.** The game server's copy keeps its own saves, separate from the Pages copy, and the `.local` name stays the same even when the Mac's IP address changes, so the saves stay put. For a rare move between copies, open the parent view (hold the lock on the title screen), tap the save arrow, then load that file on the other copy.

To see how smoothly Wild World runs, add `?perf` to its address: `wild-world.html?perf`. A small box on the left of the screen shows the frames a second, the median, 95th percentile (p95) and worst time between frames in milliseconds, and how many frames took over 20 ms and over 50 ms, all for the last 10 seconds. Its last line is the graphics level in use (low, medium or high, with "(auto)" if the game is choosing it) and the size in pixels the 3D picture is drawn at.

For tests, `window.__ww` exposes the game, and `node scripts/ww-world.mjs`, `node scripts/ww-spelling.mjs` and `node scripts/ww-two.mjs` check it. `node scripts/ww-quality.mjs` checks the graphics levels: what Low, Medium and High each turn on, how Auto picks one, and that each device keeps its own. It takes about 6 minutes, longer on a busy laptop, and stops itself after 10; `--run menu` and the like run one part.

## Cube Cooperation (cube-cooperation.html)

Two players, sixteen cubes to get out of, most of them trickier than the one before, on one screen or on two devices. Neither player can get out alone: a cube is done when both of you stand on the yellow way out.

- **Buttons** open the door with the same colour and shape, but only while someone (or a block) is on them.
- **Blocks** can be pushed by walking into them, and pulled by grabbing them.
- **Lasers** send you back to the last safe square. Some blink off, and a block stops any of them.
- **Keys** open the lock of the same colour, for both players.
- **Ice** (from level 6): once you step on it you slide until you're off it or something is in the way. Your friend can stand there to stop you. Blocks slide too.
- **Springs** (from level 10) throw you on the way you were going, over whatever is in the next square, even a wall. If there's no room to land, you just stay on the spring.
- **Teleporters** (from level 7): step on a ring and you come out of the other ring with the same colour and shape. If someone is standing on that one, you wait until they step off.
- **Platforms** (from level 8) carry one player or one block across a gap while someone holds the button of the same colour and shape, and come back when it's let go.
- **Gravity** (from level 9) turns over when someone steps on the arrow switch. The room rolls over, some pillars go down and others come up. Everybody keeps their square, and up on the keys or the stick is still up on the screen.
- **Enemies** (from level 12) catch whoever they touch. A purple **beetle** walks up and down its dotted line. A red **chaser** (from level 14) sleeps until someone steps on its paw-print floor, then goes for the nearest player there. It never leaves that floor.
- **Items** (from level 12): step on a stand to pick one up. You hold one at a time, using it takes it out of your hand, and the stand always has another. The **bubble blaster** traps an enemy in a straight line from you, however far away, and the **freeze ball** (from level 13) turns one to ice up to 3 squares away, even round a wall. A ring shows which enemy you'd hit; if there's none, you keep the item. Both wear off after a few seconds. The **shield** (from level 15) works by itself: the first enemy that touches you is knocked dizzy, and the shield is gone.
- **Caught?** You're stuck until your friend stands beside you, or stands still on a gold **rescue bell** anywhere in the cube, for a moment. If you're both caught, you both go back to your last safe squares.

There's no timer and there's nothing to lose, but some levels need good timing. Lasers blink in levels 3, 5 and 7, and from level 12 a trapped or dizzy enemy gets loose again after a few seconds. Wait on a safe square until you're ready to start, and have as many tries as you like. No position in any level is a dead end, and **Restart level** is in the pause menu. Finishing a level opens the next one, and progress is saved in your browser.

**Stuck?** Tap the light bulb at the top, or press H. It shows the next step from where the two of you are now: who moves, with a ring on where to go and dots on the way. Ask again for the step after that, as often as you like. It never moves anybody. On two devices each of you can ask, and only your own screen shows it. It works in cubes you made too. If it can't find a way out it says so, and you can restart the level from the pause menu. While it thinks you can go on playing.

Level 6, **Ice Friends**, came in later as a gentler start on ice, and **Slip and Slide** moved from 6 to 10. Saves from before keep every level that was finished or open.

**Make a cube**

Tap **Make a cube** on the title page, then **New cube** and a size: 7, 9 or 11 squares.

- Pick a piece, then tap a square. Walls, ice, holes and empty floor can be drawn by dragging. Every piece from levels 1 to 10 is there; enemies, items and bells are not. Undo and redo are at the top, and every change is saved as you make it.
- **Linking** goes by shape: a button works every door and platform with its shape (circle, triangle, square or star), and a key opens the locks with the same number of dots. Teleporters go in pairs. After a platform, tap where it stops; the holes between are made for you. While you hold a linked piece, lines join up the ones that belong together.
- **Play** starts it straight away. **Check** says whether it can be finished, whether it needs both of you, and whether you can get stuck. It works out when each blinking laser is on and off, so a stretch too long to cross in time counts as being stuck. A very big or tricky cube, or one where it comes down to very quick timing, can end in "Couldn't tell". That's never a yes. Any cube can be kept and played, whatever Check says.
- The **...** button gives the cube a picture and a colour (that's its name; nothing is typed), and has **Send it**, **Print it** and **Delete**.

**On paper:** **Paper sheet** prints an empty grid with a key to the symbols, on one black and white US Letter page. Draw the cube, then copy it into **New cube** square by square. The letters and numbers round the edge are the same on both.

**To another device:** **Send it** shows a code to copy or type, and **Open a code** on the other device opens it. This works on the Pages copy too, with no game server. When you play on two devices, whoever picks the cube can pick one of their own, and the friend can tap **Keep this cube**.

Up to 40 cubes are kept in the browser, apart from the progress on the levels (`cube-cooperation-designs:v1`). The Pages copy, the game server's copy and a file opened from disk each have their own, so use a code to move a cube between them.

**Controls**

| | Move | Grab a block | Use an item |
| --- | --- | --- | --- |
| Player 1 | WASD | hold Space or E | Q or F |
| Player 2 | Arrows | hold Enter, `/` or right Shift | `.` or `\` |
| Touch, each player | your own stick | tap GRAB to hold on, tap again to let go (it only shows beside a block) | tap BUBBLE or FREEZE (it only shows while you hold one) |

Esc pauses, and H gives a hint. On a phone or tablet Player 1 has the left side and Player 2 the right. On two devices each one has a single stick, or either set of keys, for its own player.

**On two devices**

It uses the same game server on the Mac as Wild World, and the devices must be on the same Wi-Fi.

1. On the Mac, in this folder, run `node scripts/ww-relay.mjs`. If it's already running for another game, leave it as it is.
2. On both devices open `http://<mac-name>.local:8160/cube-cooperation.html`: the address the server prints for Wild World, with this page's name at the end.
3. On one, tap **On two devices**, then **Host**. It shows 4 pictures.
4. On the other, tap **On two devices**, then **Join**, then the same 4 pictures.

The one who hosts is Player 1, and picks the cube, restarts it and goes on to the next. A YOU sign floats over your own player. Pausing on either device pauses both.

If a device drops out, its page is closed or its player leaves, the other keeps the cube and shows the pictures. Join with them again and you carry on from the same place. If the host left or their page was closed, the other player picks the cubes from then on.

If both devices are gone for more than about half a minute (tablets that lock themselves, say), or the game server is restarted, the old pictures stop working. A device with the cube then shows new ones, or asks for the ones on your friend's screen. If you both see pictures, one of you taps **Join**. If you're asked for pictures and your friend has none, tap **Show my pictures**. A friend who comes back by hosting a new game is fine too: tap their pictures and your cube goes on, unless they're already in the middle of another one. Closing or reloading the page, or tapping **Leave**, gives up that device's own copy of the cube.

Both devices save the cubes you finish together, each in its own browser. The game server's copy keeps its own saves, separate from the Pages copy. The Pages copy (`https`) can't reach the game server, so there **On two devices** just explains that; one screen works everywhere. Only moves and the state of the cube pass between the devices, never names or typed words. A cube you made goes across as its code, and the other device checks it before showing it.

For tests, `window.__cc` exposes the game. `node scripts/cc-design.mjs` checks the cube maker: every piece by mouse and touch, the answers Check gives, saving, codes, the paper sheet, phone and tablet sizes, and playing made cubes on one screen and two devices (about 12 minutes, longer on a busy laptop). `node scripts/cc-levels.mjs` plays every level to the end with real key presses and touches, and searches every position to check that neither player can get out while the other stands still, that no position is a dead end, and that every new thing in levels 6 to 11 is needed. For the levels with enemies it works through everything each enemy can do, beat by beat, and checks that from every position the two of you can still get out, and that a caught player can always be freed. Each kind of item is needed in at least one level. It follows the hints to the end on every level, from the start and from places in the middle, and checks that the button says so when there is no answer and that the game goes on while it thinks (`--run hints`, `--run hint-button`). It also opens saves made by the pages with five, ten and fifteen levels. It takes one to two hours, longer the busier the laptop is. `node scripts/cc-two.mjs` joins two browsers through a game server of its own and checks two-device play: every level, stopping, dropping out and coming back in the middle of a slide, a throw, a teleport, a ride and a flip, and while somebody holds an item, is caught or has trapped an enemy, one device much slower than the other, every way of being left alone with a cube, a key pressed just as the line drops, leaving, junk messages, hints on both devices, and the controls at 8 screen sizes. Allow two to three hours for that one; `--run foes` and the like run one part.
