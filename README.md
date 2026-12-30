# Polibo Studio

A paint box for the browser, inspired by the drawing mode of Kid Pix Deluxe 3. The twist: blow your picture up, **tap to stop the explosion partway**, and the frozen pieces become paint. Keep drawing on them, blow them up again, or press Play and the explosion moves as part of the picture.

All art, sounds, names and coloring pages here are original.

## Quick start

You need [Node](https://nodejs.org) 22.12 or newer.

```
npm install
npm run dev        # open the address it prints
```

| Command | What it does |
|---|---|
| `npm run check:tools` | Plays every tool and option with real taps, about 12 minutes. Run `npm run build` first |
| `npm run check:web` | Checks that the site can be installed, works offline and updates itself. Run `npm run build` first |
| `npm run check:app` | Plays the painter the way the phone app runs it |
| `npm test` | Unit tests, plus the autopilot that finishes every coloring page |
| `npm run build` | Makes the finished site in `dist/` |
| `npm run measure` | Measures every sound. Run `npm run build` first |
| `npm run check` | Test, build, then open the finished site in a real browser. Needs Chrome, or run `npx playwright install chromium` once |

## Put it on GitHub Pages

[NEXT-STEPS.md](NEXT-STEPS.md) is the full path from here to the live site, with the
account and domain details filled in. The short version:

1. Make a new empty repository on GitHub. Any name works.
2. In this folder: `git init -b main`, `git add .`, `git commit -m "First version"`.
3. Connect and push, using the two lines GitHub shows you: `git remote add origin ...` and `git push -u origin main`.
4. On GitHub open **Settings > Pages** and set **Source** to **GitHub Actions**.
5. Open the **Actions** tab. If the first run failed because Pages was off, press **Re-run jobs**.
6. When it turns green, the run page shows your address. Every push to `main` publishes again.

### Your own address: polibostudio.com

The site has its own address. How it is put together, and what not to touch, is in
[DOMAIN.md](DOMAIN.md); what is still left to do is in [NEXT-STEPS.md](NEXT-STEPS.md).

`www.polibostudio.com` leads to `polibostudio.com` by itself, and one certificate covers
both. If you own another name too, use your registrar's *forwarding* to send it there. Tick
**Enforce HTTPS** when GitHub offers it: installing the site as an app, working offline and
the microphone all need it.

GitHub Pages is free from a public repository, where anyone can read the code. A private one needs a paid GitHub plan. GitHub does not allow Pages for sites that are mainly there to sell things; this site gives the web version away, but move to another host before selling on it. Any host for static files works: it only needs the `dist` folder.

### The website as an app

The site can be installed on a phone or computer, and it opens without a network after the first visit. In the app, **Save > Install** shows how. `public/app.webmanifest` holds its name and icons, `src/offline.js` the installing, and `scripts/sw.js` the offline copy, with notes on how a new version still gets through. `npm run check:web` plays all of it.

`public/privacy.html` is filled in and published. If its `[GAPS]` ever come back, the
build leaves the file out rather than publish a page with holes in it.

## The phone and tablet app

The `mobile` folder is an Expo app (SDK 58, React Native) for iPhone, iPad and Android. Two parts:

- **Native:** the gallery of your pictures, saving them as files on the device, the share sheet (Photos, Messages, printing), buzzes, the splash screen and Android's back button.
- **Shared:** the paint box itself. It is the same code as the web version, packed into one file inside the app (`scripts/single.mjs`) and shown in a WebView. It needs no network. The two sides talk through the short list of messages at the top of `src/native.js`.

So a new brush or explosion is written once and is in all three. Run `npm run engine` in `mobile` after changing the web code; the commands below do it for you.

```
npm ci                       # once, in the main folder
cd mobile && npm ci          # once
npm run ios                  # Mac with Xcode: builds and opens the simulator
npm run android              # Android Studio: builds and opens the emulator
npm run check                # bundles for both systems, to see that nothing is broken
```

**Free and Pro.** 30 new pictures a month are free. Pro, $12 a month, saves as many as you like and records clips. This is only in the phone and tablet app; the web version has no shop, so there everything is free, clips too. A picture counts once, when it is first saved, and the limit is checked before a new one is begun, so finished work can always be saved. The rules are in `mobile/src/allowance.js`, the subscription in `mobile/src/shop.js`, and both are tested without a phone. To try it without a store account: `EXPO_PUBLIC_PRETEND_STORE=1 npm run ios` (or `android`).

There is no server, so Pro ends when the store stops listing it, which the app asks at every start and every return. There are two known gaps: changing the device's clock, or deleting and reinstalling the app, starts the month again.

**To the stores.** [RELEASE.md](RELEASE.md) is the whole checklist: the company, the accounts, setting up your computer, the purchase, the legal pages, testing and sending. `npm run ready` in `mobile` shows what is missing.

The app is known to the stores as `com.polibostudio.app` (in `mobile/app.json`). Change it before the first upload or never: it cannot be changed afterwards.

**Apple and WebViews.** Apple turns down apps that are only a website in a frame (guideline 4.2). This one works offline and has native parts, which helps, but no one can promise the outcome. Good next steps in this direction are Apple Pencil pressure and a native tool bar.

## Controls

| | Mouse or touch | Keyboard |
|---|---|---|
| Paint | Drag | Arrow keys move, hold Space to paint |
| Tools | Tap a button | D draw, B brush, S spray, F fill, M effects, W smear, R stamp, N clone, T text, G grab, V select, A wand, E erase, K explode |
| Colors and palettes | Tap your two colors | Q |
| Matching colors | The six swatches beside them, or the little wheel | 1 to 6, H for the next, J for a matching second color |
| Random colors, palette | Dice | U, Shift+U. Z goes back |
| Swap the two, pick from the picture | Buttons beside them | Shift+J, I |
| Randomize the whole tool | The dice above or beside the sliders | Shift+C. Shift+Z goes back |
| Layers | Layers button | L opens the panel, `,` and `.` go one layer down or up |
| Size | Size slider beside the brushes, or scroll the wheel over the picture | `[` and `]` |
| Explode | Pick Explode, tap the picture | K, then Space |
| **Freeze an explosion** | Tap anywhere | Space |
| Play the picture | Play button | Y |
| Selection | Buttons under it | Ctrl+A all, Ctrl+I invert, Ctrl+D or Esc let go, Ctrl+C, X, V, Delete |
| Select by color | Tap a color with the Wand, or double-click one with Select | A picks the Wand, and again for New, Add or Take away. Hold Shift to add, Alt to take away. Ctrl does whichever fits, Ctrl+double-click takes that color everywhere |
| Zoom and look around | Grab > View, pinch, or Ctrl and scroll | `+`, `-`, `0` |
| Undo, redo | Arrow buttons | Ctrl+Z, Ctrl+Shift+Z |
| Copy, cut, paste, delete a sticker | Buttons under it | Ctrl+C, X, V, Delete. Ctrl+Shift+V pastes on a new layer |
| Solid colors, no dots or dithering | Half-dotted square | O |
| Pause | Pause button | P or Esc |
| Record a clip | Red button at the top. While it records, the button beside it pauses and goes on | |

After a freeze, a slider lets you nudge the explosion earlier or later, or let it keep going. One Undo returns to the picture before the bang.

## Clips of a picture being made

The red button at the top records. A frame is added only when the picture changes, so the time you spend thinking is left out. Cursor, menus and zoom are never in it. Stop, and the clip joins the **Clips** list, where you can play, save or delete it, or record another. The list is also under Save. Clips are MP4, without sound, and are lost when the page closes, so save the ones you want.

Settings > **Recording clips**:
- **Record**: *Changes only*, or *In real time* with the waiting left in.
- **Pause between gestures**: holds the picture still for up to 5 seconds after each one. A gesture is everything from one press to the next, and an explosion counts as one with the tap that freezes it. Normally there is no pause.
- **Ease each gesture**: starts slowly, ends slowly, or both. A gesture takes as long as before.

The last two do nothing in real time.

## Color, and the Controls panel

- **Paint color menu** (beside the Dropper): paint in one color, a rainbow, your two colors, light and dark, the color set, stripes, or a rainbow by place. It works for drawing, most brushes, and blend fills. The spray can follows it when set to "My color".
- **Colors panel** (tap your two colors, or Q): choose which of the two you are changing, then slide in the square and along the hue bar, tap a swatch, or type a code. It remembers the last colors, keeps your own (**Keep**), and can take the main colors from your picture.
- **Colors that go together:** six swatches beside your two colors, yours first. Tap around in them freely; the row stays the same until you pick a color outside it. **Goes together** in the panel chooses the kind: opposite, near opposite, triangle, square, neighbors, or light and dark.
- **Match** (the little wheel, or J) gives your color a matching second one. Press again for the next match.
- **Dice** (or U) roll two colors that go together. In the panel you choose what they pick from (the palette, any, strong, soft, deep, earthy), and can hold one of the two. **Back** (or Z) brings earlier colors back.
- **New colors with every Randomize:** Settings > Color > *Randomize picks new colors from the palette too* makes every dice (the whole tool, the Controls panel, presets) choose two colors of the palette as well, and gives explosions other colors of it. Going back brings the old ones back. A color you hold stays. It is off at first.
- **Any swatch:** tap to use it, hold or right-click to make it the second color, tap twice to use it together with its match.
- **Palettes** (in the same panel, or the striped button in the color row): nine families of color, from Earthy to Midnight, each shown before you choose. **Roll a new palette** (Shift+U) makes a fresh one, **Make a palette of it** builds one around your color, and **Last palette** goes back. Strength and lightness sliders sit below.
- **Size and strength** sit beside the brushes for every painting tool and never scroll away. The outline appears on the picture at its true size while you slide. The second slider is the tool's main control: opacity, amount, strength or force. Draw, Brush, Erase, Clone and Stamp have a third, **Soft edge**, from crisp to feathered, and the dice always roll it.
- **Brush and Spray** come in two families, one shown at a time. The strip scrolls with an ordinary mouse wheel.
- **Controls** (button at the right of the options, or the C key) opens fine controls for the tool you hold. It starts closed. It is sorted into groups that fold. The small dice **randomizes** one group and leaves the rest alone. **Reset** works on the whole panel, on one group (the small arrow), or on one control (press its number). **Go back** undoes the last of those. For Draw, Brush and Spray a sample stroke on top shows every change, and controls that would do nothing for the chosen brush are left out.
- **Dice and presets for the whole tool** are always in sight, above or beside the sliders. The dice picks another kind and new controls (Shift+C). The arrow takes that back, up to 20 steps (Shift+Z). The bookmark saves the tool as it is now, and each saved preset is one button (for Explode and Effects, one line in the **Preset** menu). A preset keeps the kind, the size and the fine controls, not the colors or the layer. Update or delete one under **My presets** in Controls, where **Randomize** changes all the controls but keeps the kind. Select, Grab and Text have no presets.
- **Ready-made presets** for every explosion and every effect: the **Preset** menu above or beside them lists a few named setups (*Splinter storm*, *Slow moon*, *Rainbow shards*), and the dice next to it picks one at random. They change only the fine controls and keep the kind. **Normal** puts the controls back, and the arrow (Shift+Z) goes back a step. To add one, add a line in `src/ready.js`.
- **Controls only affect what you do next.** Nothing already on the page changes. With an explosion frozen, **Use new controls** gives it the present ones, as a step Undo takes back.

To add a control, add one line to `ADV` in `src/config.js`, and its name to a group in `SECTIONS`. The panel, saving, reset and randomize come for free. Then read it as `g.adv.tool.key` where the tool does its work.

## Smear, clone and lo-fi

- **Smear (W)** drags wet paint: Finger, Bristles, Wet paint (adds your color), Palette knife, Swirl (leaves little whirls beside the stroke), Push, Blend soft and Streak. In Controls, "How colors mix" chooses clean, average or deep mixing.
- **Clone (N)** copies one part of the picture onto another. The first tap chooses what to copy; Alt and tap, or the button, chooses again. Controls has size, turn, mirror and blend modes.
- **Before the explosion** (in the Clone options, after a freeze) paints the unbroken picture back in through the frozen pieces.
- **Flock** (an explosion) turns the picture into birds that fly off. **Dominoes** cuts it into rows of tall tiles that knock each other over. **Coloring page** (a whole-page effect) turns it into white areas between closed lines, ready for Fill. Size sets how much detail it keeps, Strength how thick the lines are.
- **Debris:** loose explosions break into chunks, splinters, wedges and crumbs with eight kinds of surface. Shapes and Surface in the Explode controls pick just one kind.
- **Lo-fi and blur** (a folded section in the Explode controls) is off until you use it and is not remembered for next time. It works on every explosion: pixel size, pixels that grow or sharpen over time, small sets of inks with dithering, twelve dither patterns, seven kinds of blur, blocky pieces, choppy motion and scan lines.

## Lo-fi, blur and the solid look

- **Settings > Lo-fi and blur for the whole picture** has twelve dither patterns (grids, newspaper dots, lines, cross-hatch, bricks, grain), ten sets of colors, pixel size and scan lines. A pattern needs few colors to work with, so with "All colors" it uses the 216 web colors.
- Blur there comes in seven kinds, from Soft to Rushing outward. It can lie under the dithering (dots stay crisp) or over it (dots melt).
- The small picture shows what will happen. Nothing changes until you press **Apply to the picture** (or to the selection). It works on every visible layer and is one Undo step.
- **Solid look** (the half-dotted square at the top, the **O** key, or the first switch in Settings) turns off every dot, surface pattern and dither at once, for plain flat colors. Your other settings are kept and come back when you switch it off. Pieces already frozen into the picture keep their surface.
- To add a dither pattern, add a name to `SCREENS` and an order to `MAKE` in `src/screens.js`. The menus, the screen and saved files pick it up.

## Lo-fi explosions, blends and dithered pieces

- **No pixel is ever coarser than a 16-bit console's.** At least 224 rows of them always fit on the screen (`PIXEL` in `src/config.js`), in every explosion, effect and whole-picture filter. Saved *Vintage* pictures have the same limit. Square pieces can be bigger, but the picture on them keeps its detail.

- **Lo-fi pixels** (Pixel pop, Pixel dissolve, Mosaic burst, Glitch) now dither their pieces from the start. **Lo-fi blends** are seven more: Inverse, Color plates, Echo blocks, Interlace, Negative, Dot screen and Block smear. All other explosions stay smooth unless you ask.
- In a blend, the picture **stays behind** while a copy breaks up on top, and a blend mode mixes the two. The one behind thins out in a dither pattern of its own until nothing is left.
- Close relatives share one button, and the **Style** menu next to Preset picks between them: *Drips* (Long, Even, New colors, Ink, Negative, Acid, Inside out: the Inverting drips below), *Pixel burst* (Plain, Inside out), *Pixel fade* (Switch off, Negative, Printed dots), *Sliding strips* (Left and right, Up and down, Torn video), *Firecracker* (One bang, Chain bang, Popcorn, Fireworks, Color burst), *Pop art* (Starbursts, Circles, Neon ripples, Flowers), *Big rings* (Circles, Squares), *Double exposure* (Drift, Zoom trail), *Paper fold* (Corner, Accordion), *Volcano* (Lava, Mushroom cloud), *Smoke* (Plumes, Smoke bomb), *Whirlpool* (Whirlpool, Stirred paint), *Funhouse mirror* (Smooth, Rubber: the Wacky bend below) and *Taffy pull* (Strands, Wet glass). The lists here use their full names.
- Controls for every explosion: **Blending** (blend mode, amount, whether the picture stays behind, for how long and its pattern) and **Dithered pieces** (pattern or All sorts, dot size, shades per color, amount). Where it applies you also get the order the pieces leave in and how jerky they move.
- Pixel and drip explosions have **Detail** (a few big pieces, or very many small ones) beside Force, and most have **Mix of sizes**. **Color change** works on everything but the circles and liquids, which have their own. It can also grow with the distance a piece has moved.
- Choosing an explosion sets the controls it likes. Each explosion keeps controls of its own, so moving or randomizing them changes that explosion and no other. What the big dice rolls lasts until you choose another explosion. **Reset** goes back to what that explosion likes.
- To give a mode its own starting controls, add `own: { ... }` to it in `src/blast.js`.

## 1998 style explosions

Eight explosions in the manner of the children's paint programs of the late nineties: flat colors, chunky pixels, hard edges and about twelve frames a second. Find them under **Kind > 1998 style**.

| Explosion | What it does |
|---|---|
| Color rays | Lines of color shoot out of the tap and push the picture away |
| Shock waves | Rings of dashes roll out and shake the picture as they pass |
| Zigzag lightning | Colored bolts, then it falls to bits |
| Smoke bomb | Dithered smoke billows up |
| Mushroom cloud | A column of fire and smoke that rolls over at the top |
| Accordion | The picture folds up like a paper fan |
| Paper fold | The page folds over and shows its colored back |
| Wacky bend | It wobbles like rubber until it snaps |

## Melt and blend explosions

Twelve explosions run, sag or soak instead of breaking: Drips, Color drips, Ink run, Negative melt, Acid, Slump, Wind melt, Lava, Bleed, Double exposure, Zoom trail and Melt. They stay smooth: drips are made of strands about a pixel wide, so their feet are round and their sides are curves. In most of them the picture stays behind and a copy mixes with it. **When it leaves** picks whether the one behind fades or dissolves.

## Liquid explosions

Fifteen explosions treat the picture as wet paint. They work in an area you choose, slow down, and **stay as paint**, so you can tap again beside them. Find them under **Kind > Liquid**.

| Explosion | What it does | Best on |
|---|---|---|
| Liquify | Folds and swirls | Faces, animals, solid shapes |
| Inverting drips | Drips from the lower edge of the paint, colors turning over | Solid shapes and big words |
| Colored smoke | Wavy plumes in changing colors | Words, lines, dark shapes on white |
| Marbling | Marbled paper, the whole page | Stripes, plaid, full pages |
| Whirlpool | A spiral with a ring of negative | Stripes, or where several colors meet |
| Stirred paint | One big swirl with small curls beside it | Stripes, plaid, full pages |
| Drop in water | Round rings | Plain areas, small patterns |
| Taffy pull | Sideways strands | Words and single shapes |
| Print tunnel | Small prints of the picture, one inside the other | A finished picture |
| Rising bubbles | Lenses with a negative ring | Dots, flowers, small patterns |
| Funhouse mirror | Wide and narrow, like in a bent mirror | Faces, words, plaid |
| Negative waves | Rings from three places at different speeds, negative where they cross | Anything, even an empty page |
| Jelly | The page bobs up and down, every part at its own speed | Plaid, stripes, words, faces |
| Wet glass | Long panes that shoot past each other, all one way | Full pages, photos |
| Hot wax | Long tongues of paint, thrown one way | Solid shapes, full pages |

The same advice is at the top of the Controls panel, with a button that fills the page with something to try it on (Undo takes it back).

- **Area** is the slider beside the modes: how large a spot changes. All the way up is the whole page.
- **At the end:** stays as paint, or fades away.
- **How far it bends** and **Size of the waves.**
- **Colors along the way:** turn inside out and back, go around the color wheel, trade places, few shades, your two colors, or gray. Also how strongly, after what distance, how softly, and whether white paper joins in.
- **Hole at the tap** (round, splash or slit), **Breaks into drops**, **Prints it leaves**, **Colors pull apart:** off in most modes; add them for a rougher bang.

To add one, write its formula twice in `src/liquid.js` (once in JavaScript, once for the graphics card), then add a line to `MODES` in `src/blast.js`.

## Big shapes show the picture in other colors

Color circles and the other modes with big colored shapes show the picture through each shape with its colors changed: inverted, posterized, turned around the color wheel, or a different one per layer. **Changed colors** in the Explode controls has the change, its strength, shades, color turn, and how soft the edges are.

## Brush shapes and sizes

- **Shape** (first button for Draw, Brush, Erase and Clone) opens 35 tips: polygons, flat and slanted nibs, combs, dots, stars, hearts, gears, arrows and more. Solid tips leave a line; pictures like stars leave separate prints. **Leaves** can force either.
- Under the shapes: turn, squash, point along the stroke, space between prints, mix of sizes, scatter.
- Brushes go up to 340 of the page's 480 units, stamps to 460. Smear, Effects and Spray stop at 120.
- To add a tip, add polygons inside a circle of radius 1 to `TIPS` in `src/tips.js`.

## Turning and varying explosions

- **Rotation** (Explode controls): turn the whole cut (strips fall diagonally, bricks lean), tumbling, turns per piece, swirl around the tap, spiral arms, crooked pieces.
- **Variation**: uneven start, speed, sizes, shades and endings.

## Undo

Undo remembers up to 500 steps. Only the parts of the page that changed are kept, packed small, so how far you get depends on how much you paint: usually hundreds of strokes.

## Selecting

Pick **Select (V)** and choose how, with the icons above the picture or the buttons below it. Press **V** again for the next one, Shift+V for the one before.

- **Box, Circle, Lasso:** drag. For a perfect square or circle, set *Box and circle* in the Controls.
- **Polygon:** tap the corners. Tap the first one again, double-click or press Enter to close it.
- **By color** (the **Wand, A**): tap a color to select that patch. To select several, choose **Add** or hold Shift, and tap the next ones. **Take away** or Alt removes a patch.

- **Magnetic:** drag roughly along an edge and the line sticks to it. Controls has its strength and reach.
- **Curve:** tap to add points, tap the first one to close. Curves round themselves; drag while adding a point to pull out Bezier handles; tap a point to make it sharp or round; drag points and handles afterwards. **Edit as curve** turns any selection into points.
- **New, Add and Take away** combine them (the last three icons). Controls has a soft edge.

**To work on the whole layer again,** press **Ctrl+D** or tap **Whole layer** at the top of the picture. The button is there whenever a selection or *Stay in shape* limits your paint. If a tool finds nothing to change, the same place says why: outside the selection, a hidden layer, or an empty one, with a button to put it right.

Then **Move, Cut, Copy, Paste, Fill, Erase**, **Cut to new layer** or **Copy to new layer**. Fill uses whatever the Fill tool is set to. While something is selected, every painting tool, effect and eraser only works inside it. 

- **Double-click** a color to select that patch. **Ctrl-click** adds or takes away a patch, **Ctrl+double-click** takes that color everywhere. Hold **Shift** while dragging to add, **Alt** to take away.
- **Everything on a layer:** Ctrl-click the layer's row, or **Select its content** in the Layers panel.
- **Explosions stay inside the selection.** In the Explode controls they can fly out over the rest instead.

## The bucket and its walls

**Stops at**, in the Fill options, decides what holds the paint back once there is more than one layer:

- **What you see:** all layers together, the way the eye sees them.
- **Edges on each layer:** an outline stops the paint even if another layer covers it. Tap the layer names to choose which ones count; a hidden layer can count too.
- **This layer only:** lines on other layers do not matter.

Paint always lands on the layer you are working on. The Controls have the **threshold** (how different a color may be before it is a wall; with *Edges on each layer* every layer can have its own), **Close gaps** (paint stays inside an outline with a hole in it), **Fills** (the area you tap, or that color everywhere), **Shrink or grow**, and a **soft edge**. The rules are in `src/bucket.js`.

## Grab: things, layers and the view

- To cut something out, select it first. **Shape** selects a heart, star, flower, blob or gem that fills the box you drag. **Move** then makes a sticker you can drag, and **Cut to new layer** puts the piece on a layer of its own. **Paste on new layer** (Ctrl+Shift+V) does the same with whatever you cut or copied last.
- **Things** moves stickers, words and cut-outs. **Layer** moves everything on a layer. **View** drags the page around while zoomed in.
- Grab points either keep the shape, stretch it, or move freely one corner at a time.

## Sizes, crops and saving

**Save > Size and export** (Ctrl+E) shows the whole picture with a frame on it. Drag the frame, its corners, or zoom with the wheel or two fingers.

- **Size:** HD wallpaper (1920 × 1080) to begin with; also 4K, extra wide, phone, tablet, posts, stories, banners, paper at 300 dpi, your own numbers, or any shape.
- **Look:** as on the screen, solid, or *Vintage*: few colors, visible pixels and dithering, like old screens, newspapers and pocket games. Pixel size, pattern, strength and scan lines can be set. The quick PNG, JPEG and print buttons use the same look.
- **Past the edge:** mirror the picture, white, or your color. PNG and WebP can leave the paper out and be see-through.
- **Straighten**, smooth or crisp enlarging, JPEG and WebP quality.

**The canvas can be smaller or bigger than the screen.** *Use the frame as my canvas* shows only that part. Everything outside is kept, and strokes that run over the edge are kept too; *Show the whole picture* brings it back. Pull the frame past the edge and the picture grows. Undo works for all of it. *New empty picture at this size* starts with exactly that many pixels, so a wallpaper needs no enlarging.

The arithmetic is in `src/frame.js`, the window in `src/exporter.js`, the vintage looks in `src/lofi.js` (`FINISHES`).

## Five looks for words

Pick **Text**, then **Squash, Puff, Bits, Headline** or **Slash**. Each has its own typeface and its own way to bend. You choose the size, two colors, the style (solid, outline, hollow, shadow, stacked, stripes, fade), the warp, the kerning and the letter spacing.

The words become paint on a layer of their own. Brushes, effects, smears, explosions and **Pull into shape** (the grab points) treat them like any paint. Tap them with the Text tool to change them later: they are drawn again in the same place, with the same bend, and if they were exploded last, the new words explode the same way. Paint added on top is not kept, but Undo brings it back.

**Kerning** here works by eye: it measures the white between the letters and evens it out. To add a look, add a line to `LOOKS` in `src/wordart.js` and its font to `src/textstyles.js`.

## Words, styles, and textures inside letters

- **Squashed** in the Text options is the first ready-made style: big, bold, flattened Archivo. A style changes the selected words, or starts new ones. Words too wide for the page shrink to fit when you press Done; choose a Size last to keep them bigger.
- To add a style, copy an entry in `src/textstyles.js`. `tall` squashes or stretches; the rest are the same fields the Words window has.
- **Texture inside** puts the selected words (or sticker) on a layer of their own with the letters selected. Paint, fill, mix or explode, and it stays inside them. The words cannot be edited after that, but Undo brings them back.
- **Stay in shape** in the Layers panel does this for any layer: tools change the paint that is there and add none beside it.

## Crude shapes and their colors

- Seventeen animals, from a cat to an octopus. Animals and things are simple geometric shapes with few corners, softly rounded, upright and with matching sides. They can also be a mix of shapes, wavy, narrow at the top or bottom, or bent, and the dice of the Stamp tool rolls a new body as well as another stamp. **Shape** in the Stamp options opens their controls: **Only the fish** changes one, **All animals and things** changes the rest too.
- Start from a ready-made look (Soft, Circles, Blocks, Gems, Triangles, Pebbles, Sharp, Tall, Wide, Apart, Bold), then tune rounded corners, number of corners, what they stand on, tall or wide, lean, size of parts, space between parts, small parts, unevenness, eyes, and line thickness. Only controls that do something for that shape are shown.
- What is already on the page stays as it is. To reshape a placed sticker, select it and press **Shape**. That can be undone.
- The lists in `art.js` stay tidy; `geometry.js` shapes them. Add a look to `GEO_LOOKS` or a control to `GEO` there.
- **Settings > Coloring pages and select shapes** has crude (0 to 2) and rounded corners for those. Coloring pages change the next time you open one.
- Stamps and stickers wear your colors: shades of your color, both colors, or a rainbow, as the **Color** menu says. Pick a color while a sticker is selected to repaint it. For the original colors choose **Its own colors** in the Stamp or Grab controls. Those, the patterns and the coloring pages follow the color set.

## Mixing with the layer behind

Smear, Effects, Erase and Explode have a group **The layer behind** in their Controls. The paint a tool leaves can cover what is behind (normal), let it show through, or blend with it: multiply, difference and so on, with an amount. An eraser set to Multiply leaves its strokes tinted instead of gone. Effects work with a **Brush** or on the **Whole page**. Changing between them keeps the effect if both have it. With a brush, **Direction** turns a twirl the other way, a magnifier into a pinch, or lighter into darker. On the whole page, **Style** picks between close relatives: *Mirror* (Side to side, Upside down, Four ways, Folded corner, Hall of mirrors), *Ripple* (Waves, Water rings, Wobble), *Little planet* (Rolled up, Unrolled), *Blocks* (Squares, Honeycomb), *Cut up* (Shuffled tiles, Slipped slices, Torn video), *Blur* (Soft, Glow, Rushing, Frosted glass), *Sketch* (Pencil, Inked outlines, Pen hatching), *New colors* (Shifted, Traded) and *Few shades* (Even steps, Poster). **Drags it along** makes smears and effects pick up the layers below too.

## The dots

Every color and edge wears one pattern: square dots in straight rows, one dot of gap, always whole screen pixels. White paper stays clean. The paint itself holds no dots. They are added last, by `dotted()` in `src/shapes.js` for the screen and `addDots()` in `src/patterns.js` for saved and printed pictures. Settings > Dots everywhere changes the pattern, strength and size, or turns it off.

## Layers, masks and exploding between layers

Press **L** or the stacked-sheets button. Up to 8 layers, listed top first. The bottom one is always solid paper; the others are clear film.

**An explosion on an empty layer** blows up a copy of the picture you see. The pieces land on that layer and the ones below stay whole, so hiding or deleting it brings the picture back.

- **Each layer** has an eye (hide), opacity, a blend mode, and can be copied, moved, merged or deleted. All of it can be undone. Tools work on the outlined layer. Fill looks for outlines on every visible layer and pours onto yours, so color goes under line art. Coloring pages open with their outlines on a layer of their own.
- **Paint with** (on a layer's row, or in the menu beside the paint color menu): your brush, pencil, spray, stamps and fill lay down *that layer's picture*, spot by spot, even while the layer is hidden. **Paint the opposite** does the same with the inside-out colors of what you see.
- **Masks:** under **Show**, choose another layer. Yours is then visible only where that one is painted, bright or dark. **Turn the mask inside out** swaps shown and hidden. The mask can stay hidden, and painting on it changes the mask at once.
- **Opposite of below** is a blend mode: whatever you paint on such a layer flips the colors under it.
- **Explosions** hit one layer or all of them. Pieces keep their layer's blend mode, opacity and mask, and the layers behind show through the gaps.
- **An explosion as a mask** (first menu in the Explode options, once there are two layers): *Pieces are windows to...* turns the flying pieces into windows onto another layer. *Pieces uncover...* shows that layer where the pieces have left. Your picture stays whole. It works while moving, frozen, with the slider, and in Play. The shape lands on a hidden layer named Blast mask, which you can paint on afterwards.

## Sound

No recordings: every sound is worked out from a small physical model when it is needed. The rules only report what happened, for example `{ type: 'rub', speed, what, x, at }`. `recipes.js` turns that into a list of models to run, and `sound.js` plays it.

- **Colors have notes.** Each column of the palette is one step of the scale, always the same.
- **Strength is one number**, from how fast or how big. It changes the touch, never the note.
- **Explosions** are heard piece by piece as they leave, so slow motion, freezing and "Keep going" stay in time.
- **Scale by level:** blank pages use the first scale; each coloring page takes the next one.
- To change a sound, edit its line in `RECIPES`. To add one, call `this.report('name', { ... })` in `game.js` and add a `name:` line to `RECIPES`.
- `npm run build`, then `npm run measure` prints peak, loudness, brightness and time for every event.

## Make a coloring page

Open `src/levels.js`. A page is a text drawing. Each letter is an area:

```js
{ name: 'My egg', spread: 'g', colors: { '.': 'sky', e: 'cream', s: 'rose', g: 'sage' }, map: `
........................
.........eeeeee.........
........eessssee........
........eessssee........
.........eeeeee.........
gggggggggggggggggggggggg` }
```

- Every row must be the same length.
- Touching areas need different letters. `@` makes a black dot, such as an eye.
- Letters listed in `spread` reach the sides of the screen. Others are surrounded by `.`.
- Color names are listed in `src/colors.js`. Keep parts at least 2 letters wide.
- Run `npm test`. It colors every page in three window shapes and reports leaks.

New stamps go in `src/art.js`, as short lists of ellipses, polygons and lines.

## What each file does

| File | Job |
|---|---|
| `src/config.js` | Sizes, speeds, slider ranges |
| `src/game.js` | The rules: tools, undo, stickers, freezing. No screen needed |
| `src/recorder.js` | Clips: when a frame is taken, and when it is shown |
| `src/blast.js` | The 75 explosions, as formulas of time |
| `src/brushes.js` | How each pencil, brush and spray lays paint |
| `src/mixers.js` | The Effects tool |
| `src/coloring.js` | The Coloring page effect: finds areas and draws lines round them |
| `src/menus.js` | Which explosions and effects share a button |
| `src/blend.js` | Blend modes and ways to mix two colors |
| `src/layers.js` | The layer list, masks, and looking down through the stack |
| `src/stack.js` | The same on the graphics card, for moving pictures |
| `src/select.js` | The magnet and the curve pen |
| `src/outline.js` | Following borders and keeping only the corners that matter |
| `src/crude.js` | Blunt shapes that stay balanced |
| `src/geometry.js` | Shape controls for animals and things, and rounding corners |
| `src/weaves.js` | Surfaces on exploding pieces: stripes, checks, waves |
| `src/lofi.js` | Big pixels, few inks, scan lines |
| `src/free.js` | Grab points, and bending a picture to four corners |
| `src/textstyles.js`, `src/fonts/` | Text styles and the Archivo font (its license is beside it) |
| `src/native.js` | Messages between the paint box and the phone app |
| `mobile/` | The Expo app: `App.js` (screens), `src/Home.js` (gallery), `src/Painter.js`, `src/library.js` (picture files) |
| `src/liquid.js` | Formulas that bend the picture, for both the page and the graphics card |
| `src/tips.js` | Brush shapes, and dragging any shape along a line |
| `src/screens.js` | Lo-fi menus and the dither patterns |
| `src/blur.js` | Every kind of blur |
| `src/filter.js` | Lo-fi and blur again as shaders, for the moving picture |
| `src/frame.js`, `src/exporter.js` | Sizes and crops; the Size and export window |
| `src/wordart.js`, `src/words.js` | The five looks: kerning and bends; drawing the letters |
| `src/bucket.js` | Where the paint bucket stops: layers, thresholds, gaps |
| `src/raster.js` | Pixels: filling, blending, turning pictures, the page |
| `src/math.js` | Pure geometry |
| `src/levels.js`, `src/starter.js` | Coloring pages, and turning them into smooth areas |
| `src/art.js`, `src/patterns.js`, `src/colors.js` | Stamps, patterns and paper, colors |
| `src/view.js`, `src/shapes.js` | three.js drawing, shaders and instanced shapes |
| `src/synth.js`, `src/drums.js` | Physical models: struck things, strings, chirps, grit, a room, drum skins. Plain numbers, no browser |
| `test/score.js` | The six tunes, note for note, so that changing a sound cannot change the music |
| `src/tuning.js` | Scales, snapping to a note, slight detuning |
| `src/recipes.js` | Which models each game event uses, how loud and when |
| `src/sound.js` | Plays the recipes. The only file that touches the browser's audio |
| `src/ui.js`, `src/styles.css`, `src/main.js` | Buttons and dialogs, looks, wiring |
| `src/storage.js` | Saving, opening, autosave |
| `src/autopilot.js` | The demo player, also used by the tests |

## The math, and where to find it

| Concept | Used for | Where |
|---|---|---|
| Inverse mapping: ask where each pixel came from | Bending the picture without holes | `liquid.js` `field`, `warp` |
| Angles on the color wheel | Colors that go together | `colors.js` `matches` |
| Circle touching two lines | Rounding corners without blurring the edge | `geometry.js` `roundCorners` |
| Projectile motion with drag, solved exactly | Jumping to any moment of an explosion | `math.js` `thrown` |
| Voronoi cells, half-plane clipping | Breaking the page with no gaps | `math.js` `voronoi`, `clipHalf` |
| Polar coordinates, sine and cosine | Launch angles, glass cracks, kaleidoscope | `blast.js` `buildBlast`, `mixers.js` |
| Centroid (shoelace formula) | Pieces spin around their balance point | `math.js` `centroid` |
| Corner cutting (Chaikin) | Smooth edges on broken pieces | `blast.js` `rounded` |
| Exponential decay | Pull apart, page shake, sounds fading | `blast.js`, `view.js`, `sound.js` |
| Scaling about a point | Big rings grow without tearing | `blast.js` `rings` |
| Perspective, size = 1 / depth | Pieces that fly at you | `blast.js` `flyout` |
| Constant acceleration | Sunburst and Sliding strips | `blast.js` `sunburst` |
| Geometric series, repeated parabolas | Bouncing without stepping | `blast.js` `bounce` |
| Adding motions (superposition) | Wind and extra gravity sliders | `blast.js` `pose` |
| City-block distance | The diamond wave | `blast.js` `diamonds` |
| Cosine as a turning card | Tile flip | `blast.js` `flip` |
| Dot product, distance to a segment | Strokes with no gaps | `math.js` `segDist` |
| Minkowski sum | Sweeping the square eraser | `game.js` `dab` |
| Rotation matrix and its inverse | Turning stickers, finding what you tapped | `math.js` `rotate`, `raster.js` `blit`, `game.js` `hit` |
| Bezier curves | The bend-a-line Curve tool | `math.js` `bezier`, `bendThrough` |
| Scanlines, even-odd rule | Filled shapes | `raster.js` `polyCover` |
| Two pictures, on white and on black | See-through export | `frame.js` `seeThrough` |
| Evening out the white between letters | Kerning by eye | `wordart.js` `looksApart` |
| Asking backwards where to look | Bending words, words on a circle | `wordart.js` `bend` |
| Distance sweeps, and a race between two floods | Closing gaps, growing an area | `bucket.js` |
| Flood fill with runs | Paint bucket | `raster.js` `flood` |
| Projection on a vector | Color blends that follow your drag | `game.js` `pour` |
| Cubic B-splines | Smooth outlines from letters | `starter.js` |
| Distance transform | A safe spot inside each area | `starter.js` |
| Rotational symmetry | Copies around the middle | `game.js` `fan` |
| A point on a string | Steady hand | `game.js` `move` |
| Box blur with a running sum | Soft selections | `game.js` `soften` |
| Color loops | Paint that changes color | `colors.js` `modeLoop`, `game.js` `colorAt` |
| Blend modes as functions of two numbers | Clone stamp and layers | `blend.js` |
| Alpha compositing | Seeing through a stack of layers, merging two | `layers.js` `composite`, `mergeInto` |
| One minus | Masks turned inside out, opposite colors | `layers.js` `maskAt`, `game.js` `develop` |
| Averages weighted by cover | Smearing film without dark fringes | `mixers.js`, `brushes.js` |
| Averaging light, numbers or logarithms | How smeared colors mix | `blend.js` `MIXES` |
| Exponential decay with distance | A finger carrying paint | `brushes.js` `finger` |
| Undoing a move, turn and scale | Finding the pixel to clone | `game.js` `cloneSource` |
| Shortest path (Dijkstra) with a heap | The magnetic lasso | `select.js` `wire` |
| Gradient, the long side of a triangle | Finding edges in a picture | `select.js` `edgeMap` |
| Cubic Bezier curves, Catmull-Rom handles | The curve pen | `select.js` `penLoop`, `handles` |
| Line simplification (Douglas and Peucker) | Crude coloring pages, selection outlines | `outline.js` `thin` |
| Walking a graph | One shared border between two areas | `outline.js` `trace` |
| Signed distance to a repeating pattern | Smooth-edged stripes, spots, tree rings on pieces | `weaves.js` |
| Cutting convex shapes with lines | Splinters, wedges and crumbs that still fill the page | `blast.js` `splitUp` |
| Remainder after dividing by 2 | The dot grid | `shapes.js` `dotted`, `patterns.js` `addDots` |
| Rounding with a threshold | Dithered pieces | `blast.js` `dither`, `shapes.js` |
| Sweeping a shape, joining spans | Brush shapes | `tips.js` |
| Turned coordinates | Turned cuts, swirl | `blast.js` |
| Run lengths, changed tiles | Undo | `raster.js` `squeeze` |
| Threshold tables, blue noise | Dither patterns | `screens.js` |
| Bell-curve weights, two-pass blur | Blur and glow | `blur.js`, `filter.js` |
| Bayer matrix, nearest color | Lo-fi inks and the dissolve order | `lofi.js` |
| Quadtree | Mosaic burst | `blast.js` `mosaic` |
| Modular arithmetic | Patterns, wrap-around movers | `math.js` `mod`, `patterns.js` |
| Golden ratio | Spray scatter, colors that differ | `math.js` `golden`, `sunflower` |
| OKLCH color | Palette and even blends | `colors.js` |
| Halving the search range (bisection) | The strongest color a screen can show | `colors.js` `strongest` |
| Turning a hue by an angle | Colors that go well together | `colors.js` `friends` |
| Counting in bins | The main colors of a picture | `colors.js` `mainColors` |
| Surface normal and light | Shaded balls in the spray can | `brushes.js` `solid` |
| Ordered dithering | Newsprint effect | `mixers.js` |
| Fourier-style shapes | Flower and blob selections, paint splats | `game.js` `COOKIES`, `blast.js` `splats` |
| Twelfth root of 2 | Musical notes | `math.js` `semitone`, `tuning.js` |
| Decaying sine from two multiplications | Every ringing object | `synth.js` `resonate` |
| Vibration modes and still points | Why wood is not a string | `synth.js` `bar`, `plate`, `strike` |
| Feedback loop with an all-pass filter | Plucked strings, in tune | `synth.js` `pluck` |
| Frequency modulation | Chirps and shimmer | `synth.js` `chirp` |
| Overtones made of twos and threes | Keeping every ring in key | `synth.js` `bar`, `plate`, `drums.js` |
| Mirror images, Sabine's formula | The room | `synth.js` `room` |
| Convolution | Putting any sound in the room | `sound.js` `furnish` |
| Logarithm of a ratio | Nearest note, detuning | `tuning.js` `nearest`, `detune` |
| Smoothing by a share of the difference | Speed of the hand | `game.js` `pace` |
| Fixed time step | Same paint on every screen | `game.js` `tick` |

## Known limits

- One undo step for a whole-page change usually takes 1 to 4 MB, so memory limits undo to roughly 100 of the largest on a computer and 40 on a phone.
- Each layer takes 6 to 8 MB, and more on top while an explosion is held. Eight layers may be slow on an old phone.
- Merging keeps the look exactly when the lower layer is plain. If that one has its own blend mode, opacity or mask, colors can shift.
- A clip can be recorded where the browser has WebCodecs with H.264. It is at most 30 frames a second and 4K.
- Movies are MP4 where the browser can record it, otherwise WebM.
- Browser spelling checks depend on the device.
