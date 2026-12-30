# DRAGON RIDGE

DRAGON RIDGE — a hyperrealistic 3D mountain bike descent along a 1.8 km ancient ridge wall at sunrise, playable on PC, mobile, and controller. It runs in a browser. No engine, no build step, nothing to install: plain JavaScript modules, three.js for the picture, Jolt Physics for the falls.

Developed by Amitabh Kumar: https://www.linkedin.com/in/kamitabh/

## Start it

You need Node.js (any version from 18) or Python 3. Open a terminal in this folder and type one line:

```
node start.mjs
```

or, if you have Python and no Node:

```
python start.py
```

Then open http://localhost:5220 in Chrome or Edge on a computer. Other browsers were not tested with this package. A double click on `index.html` does not work: a page with modules and workers needs a server, and this is a very small one.

After a change in the code just reload the page.

## Keys

| Key | What it does |
|---|---|
| W / S | pedal / brake |
| A / D | lean and turn, in the air: whip |
| Space | hold, let go to jump. A longer hold jumps higher |
| Shift, E | in the air: no hands, superman |
| Mouse | look around |
| R | back to the last tower |
| F / M | full screen / mute audio |
| Esc / P | pause |

A gamepad works too.

## See it drive by itself

- http://localhost:5220/?bot=1 the autopilot rides
- `?s=600` start 600 m along the ridge, `?q=high` or `medium`, `low`, `tiny` fix the graphics
- `?m=terrain,wall,rider` load only these parts

## Check your changes

```
node tests/ride.mjs
```

This plays the whole ride in a second, without a picture. If the autopilot reaches the finish, your route is possible. For pictures and errors from the real page: `npm install playwright` once, then `node tests/browser.mjs`.

## Where to change what

| You want to change | Open | Look for |
|---|---|---|
| The route: length, turns, stairs, gaps | `site/js/track.js` | `PLAN`, one line per piece: length in m, turn in degrees (+ is right), slope, kind (`d` paved, `s` stairs, `g` gap, `T` tower), name |
| Ramps, plank bridges, things in the way | `site/js/track.js` | `RAMPS`, `BRIDGES`, `OBST` |
| How the bike rides: grip, brakes, jump, air | `site/js/ride.js` | `T`, one line with all numbers |
| The camera and the mouse | `site/js/main.js` | `function camera` |
| The bike's paint and logo | `site/js/bike.js`, `site/assets/rider/bike_k.*` | `paint under clear coat` |
| The sun | `site/js/track.js` | `SUNV`: direction and height in degrees |
| Season, colour of the leaves | `site/js/forest.js` | `PAL`, three colours per kind of tree |
| Mist and haze | `site/js/core.js` | `uFog` |
| Colour of the final picture | `site/js/core.js` | `uG`: bloom, contrast, saturation, gain |
| Menu, keys, hints, medals | `site/js/ui.js`, `site/css/ui.css` | `CONTROLS`, `HINTS`, `MEDALS` |
| Steps of the automatic quality | `site/js/main.js` | `STEPS` |

Three things to know before you change the route:

1. **Keep every piece that has a name.** The code looks for `'sweep1'`, `'T3'` and so on. Change their numbers, add new pieces without a name, but do not delete a named one.
2. **The ground follows you.** The mountains were made for the old route. When `PLAN` changes, `site/js/route_check.js` notices it and lifts the ground under the new wall while the game loads. The last gate always stays at the height of the lake. This is made for trying things out. The mountains, their shade and the mist stay where they were, so a route that turns towards a mountain gets dark. Look at the whole new route before you share it.
3. **Towers stay flat and straight.** Slope 0 and turn 0 for every `T`.

If you move the sun, know that the shade of the mountains (`assets/terrain/field.pak`) and the light inside the towers were calculated for the old sun. A few degrees are fine.

## What each file does

| File in `site/js` | Job |
|---|---|
| `track.js` | the route: the only place that knows where the wall is. Everybody else asks it |
| `ride.js` | the ride itself: 240 steps a second, no picture, no three.js |
| `pilot.js` | the autopilot for tests |
| `main.js` | puts the parts together: input, camera, modes, loading, automatic quality |
| `core.js`, `sky.js` | the picture: air, sun, shadows, mist, sharpening over time, colour |
| `tex.js`, `tex_worker.js` | pictures: small ones first, full ones after the menu |
| `masonry.js` | stone, tile and wood for everything that is built |
| `terrain*.js` | mountains, lake, rocks, boulders |
| `route_check.js` | moves the ground when you change the route |
| `wall*.js` | the wall: every brick near you is a real brick |
| `towers*.js` | six towers with doors, lanterns, flags, fires |
| `forest*.js`, `plants*.js` | trees and grass, and the wind in them |
| `rider.js`, `bike.js` | the man and the bike |
| `phys.js`, `crash.js`, `loose.js` | Jolt Physics: falls and fruit baskets |
| `life.js` | birds, falling leaves, dust |
| `sound.js` | all sound |
| `ui.js` | menu, settings, result |
| `multi.js`, `pak.js`, `pak_w.js`, `tick.js` | many pieces in one draw, packed files, pauses for the page |

World: metres, `+y` up, `-z` north, `+x` east. `s` is the distance along the wall, `t` the metres to the right of its middle.

The files in `site/assets` ending in `.pak`, `.bin` and `.glb` are packed, `pak.js` and the workers next to it open them. A normal 3D program will not read them. The scripts that made the mountains, the towers, the trees and the rider before the game are not in this package.

## Put it online for free

Cloudflare Pages costs nothing for this and does not count visits. The game has about 190 files, the largest is 2 MB.

By hand: make a free account at cloudflare.com, open Workers & Pages, create a Pages project, choose to upload files, and drop the `site` folder there.

By command, better for updates:

```
npx wrangler login
npx wrangler pages project create my-game --production-branch main
npx wrangler pages deploy site --project-name my-game --branch main
```

Your game is then at `https://my-game.pages.dev` (if the name is free). Any other host for static files works too, for example GitHub Pages or Netlify.

For a link with a picture in posts and chats, write the full address into `og:url`, `og:image` and `twitter:image` at the top of `site/index.html`.

## Put it on GitHub and Vercel

The folder is already a repository layout. `vercel.json` tells Vercel that the site is the `site` folder: no build command, no install step, nothing to configure in the dashboard.

1. Make an empty repository on github.com, for example `dragon-ridge`.
2. In this folder:

```
git init
git add -A
git commit -m "Dragon Ridge"
git branch -M main
git remote add origin https://github.com/<your-name>/dragon-ridge.git
git push -u origin main
```

3. On vercel.com: Add New, Project, Import the repository. Framework preset stays **Other**, Build Command stays empty, Output Directory reads `site` from `vercel.json`. Press Deploy.
4. Your game is at `https://<project-name>.vercel.app`. Every push to `main` makes a new version, and every earlier version stays reachable as its own link.

Without GitHub, the command line does the same:

```
npx vercel login
npx vercel --prod
```

All paths in `site/index.html` are relative, workers load as modules and the one wasm file (Jolt Physics) is served by Vercel with the right type, so no extra headers are needed. After the first deploy, put the address into `og:url`, `og:image` and `twitter:image` at the top of `site/index.html` so shared links show `share.jpg`.

## Differences from the live game

- The code is laid out one statement per line so you can read it. The live version is the same code made small.
- The biggest pictures are compressed a little more, so that everything fits into one download. Pictures are AVIF only: a browser older than 2022 shows the smaller copies.
- `route_check.js` is only in this package.

## Licence

The code is MIT: use it, change it, sell it, keep the licence file. Scans and sounds are CC0. three.js and Jolt Physics are MIT, the font is under the Open Font License. Details: `licenses/README.md`.
