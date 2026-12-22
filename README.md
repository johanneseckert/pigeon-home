# Pigeon Home

You are a pigeon. Something startles the flock at the loft, everybody leaves, and you follow them over the rooftops to the next loft. Then it starts again, with different roofs. The cities never end and nothing can hurt you.

**Play it at [projects.eckert.io/pigeon-home](https://projects.eckert.io/pigeon-home/)**

- **Berlin**, 7:40. Rush hour: trams, bicycles, cranes, an attic with a hatch, a ride on the train.
- **Venice**, 20:26. Sunset: washing lines, bells, gondolas, people out for a stroll.
- **New York**, 3 am. Neon, steam, taxis, sirens washing the walls red and blue.

## Run it

```bash
npm install
npm run dev      # http://localhost:5178
npm run build    # static site in dist/
npm run lint
```

Every push to `main` builds and deploys the site.

Add `#venice` or `#newyork` to the address to open a city directly. It needs WebGL 2 and is happiest on a computer with a dedicated or Apple GPU. If the frame rate drops, resolution goes down before anything else does.

## Controls

| | Keyboard | Touch | Gamepad |
|---|---|---|---|
| Steer | ← → or A D | drag on the left | stick |
| Flap | Space, ↑ or W | hold on the right | A |
| Dive, land | ↓ or S | drag down on the left | stick down |
| Peck | E or Enter | tap on the right | B or X |
| Pause, sound | Esc, M | buttons top right | |

Flapping costs breath, gliding gives it back. The air gets thin just above the obstacles, so there is no flying over the top of everything.

Flying also burns seeds, shown as six grains at the top left. Land next to a dish or a scattered handful and stay: the bird walks up and eats until you steer on. Below two grains it tires. It flies slower, climbs less and takes longer to catch its breath, but it can still cross everything, so running empty costs time and never ends the game.

You rarely eat alone. When you come down to a dish, one or two friends join in and pick along until it is empty. They never touch your share.

If you try for a while without getting past something, the flock calls and the camera looks their way: where they sit is always the way on.

## How it is put together

| Folder | |
|---|---|
| `src/core` | Renderer: shadows, ambient occlusion, reflections, fog, temporal anti-aliasing, depth of field, exposure, grading |
| `src/birds` | The pigeon: feathers, skeleton, colours, behaviour. `flight.js` holds the body in the air, `stroke.js` the wingbeat |
| `src/world` | Building kit, scanned materials, facades, water, cloth, traffic and people, LED walls, seeds, particles |
| `src/cities` | One file per city with all its blocks and backdrops. `looks.js` holds light, air and film stock |
| `src/game` | Flight, collisions and ceiling, the flock, company at the dish (`table.js`), the endless street, camera |
| `src/audio` | City sound beds, wings and voices, synthesised machinery and weather |
| `dev` | Test pages, not part of the build |

A city is a list of blocks (`roof`, `strasse`, `laundry` …). Each run between two lofts shuffles a new sequence: one or two puzzles, one street, a few plain roofs. To add a block, write a function in the city file and put its name in `easy` or `puzzles`.

Settings worth playing with, all in the city files or `looks.js`: `pace` (speed of time), `rest` (seconds at a loft), `sun`, `exposure`, `fog`, `lit` (window light).

### Test pages

- `dev/play.html?city=berlin&seed=5` plays without the menu. Add `&auto=1` for the autopilot, `&mod=roof,strasse,attic` to choose the blocks, `&soak=20&nodraw=1` to run it at high speed without drawing and read `soak.report()`, `soak.framing()` and `soak.food()` in the console. `&starve=1` keeps the bird empty, `&hungry=1` sends it to every dish and `soak.meals()` tells who joined, `&person=slow`, `tap` or `wild` plays badly on purpose.
- `dev/bird.html?fly=cruise` shows a single bird up close, also `slow`, `climb`, `glide`, `dive`, `land`, `leave`. Add `&c=0.25` to stop the wingbeat at a quarter.

## Accessibility

Everything works from the keyboard. With "reduce motion" switched on in the system, the camera holds still, motion blur is off and the emergency lights glow instead of pulsing. Otherwise they pulse softly, below three flashes a second.

## Credits

All recordings, scans and photographs are CC0 (public domain).

- Flight. The body in the air and the cruising wingbeat follow photographs, mainly the outlines in [Rock doves in flight](https://commons.wikimedia.org/wiki/File:Rock_doves_in_flight.jpg) by Laitche (CC BY-SA 4.0), used for measuring only. Slow flight, take-off and landing follow two studies: Shen et al. 2024, [Biomimetics 9, 555](https://doi.org/10.3390/biomimetics9090555) (CC BY 4.0), for the wingbeat, and Berg & Biewener 2010, [J. Exp. Biol. 213, 1651–1658](https://doi.org/10.1242/jeb.038109), for body and tail.
- Materials and skies: [Poly Haven](https://polyhaven.com). Skies: Kloofendal 48d Partly Cloudy, Belfast Sunset and Citrus Orchard Road (Pure Sky versions), regraded.
- Pigeon proportions measured from a [scan by the State Darwin Museum](https://sketchfab.com/3d-models/cc36e7c5445a4270b301f7ef938e671a).
- Sound from [Freesound](https://freesound.org):
  Berlin 457616 Pfannkuchn, 132031 inchadney, 501426 visionear, 543825 Profispiesser, 174023 HolophonicAudioLab.
  Venice 846384 and 846389 soundandmelodies, 433932 elkinjn, 466170 HootOwl.
  New York 369891 SpliceSound, 719043 clement.bernardeau, 572411 TRP.
  Pigeons 795558 Fsu2001, 18362 jasinski, 689998 Kinoton, 479605 craigsmith, 415019 NickPeeters.
- Tone mapping: AgX fit by Benjamin Wrensch (MIT). Typefaces: Jost, Overpass and Stardos Stencil (SIL Open Font License). Built with [three.js](https://threejs.org) (MIT). The licence texts ship with the site in `licenses.md`.

The adverts in New York are invented.
