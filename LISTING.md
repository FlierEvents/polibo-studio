# App Store listing

Copy for App Store Connect, and the answers to the age rating questionnaire. Figures in
brackets are Apple's character limits. Nothing here is live until you paste it in.

## The fields

**Name** (30)

```
Polibo Studio
```

**Subtitle** (30)

```
Paint it, then blow it up
```

**Promotional text** (170, changeable any time without a new build)

```
Paint a picture, then blow it up. Tap to freeze the explosion in mid-air and the pieces become paint you can keep drawing on. Every sound is made, never recorded.
```

**Keywords** (100 total, comma separated, no spaces after the commas)

```
paint,drawing,kids,art,coloring,doodle,sketch,creative,explode,paintbox,colouring,toddler
```

Do not repeat the app name or the subtitle in the keywords: Apple already indexes both, so
repeating them wastes the budget.

**Description** (4000)

```
Polibo Studio is a paint box with one big idea: when a picture is finished, blow it up.

Tap once to light the fuse and the whole painting bursts apart. Tap again and the explosion freezes in mid-air. Those frozen pieces are not a picture of paint, they are paint. Keep drawing on them, blow them up again, or press Play and the explosion moves as part of the artwork.

SIXTEEN TOOLS
Draw, Brush, Spray, Fill, Mixer, Smear, Stamp, Clone, Text, Select, Magic wand, Grab, Cut, Erase and Explode, plus Sound, which paints with your voice.

EVERY SOUND IS MADE, NOT RECORDED
Colours have notes. Each column of the palette is one step of the scale, so a picture plays as you paint it. Explosions are heard piece by piece as they fly, so slow motion and freezing stay in time.

EIGHT COLOURING PAGES
Round fish, Hill house, Moon rocket, Wide awake cat, Tall cake, Friendly robot, Up in a balloon and Butterfly. Each one has its own musical scale.

ROOM TO GROW
Layers and masks, brush shapes, selections, crops and export sizes for serious work. Small kids mode strips it back for the youngest hands.

NOTHING LEAVES YOUR DEVICE
No account. No advertising. No tracking. No analytics. The app makes no network calls at all. Your pictures stay on your device unless you share them yourself.

PRICE
Save 30 new pictures a month for free. One payment unlocks unlimited pictures for good. No subscription.
```

**Privacy policy URL**

```
https://polibostudio.com/privacy.html
```

**Support URL** (required; a page that exists and offers a way to get help)

```
https://polibostudio.com/
```

**Marketing URL** (optional, can be left empty)

```
https://polibostudio.com/
```

## Age rating questionnaire

Every content question is **None**. The app has no characters, no story and no depicted
conflict: the explosion is an abstract graphics effect that scatters the paint of your own
drawing.

| Question | Answer |
|---|---|
| Cartoon or Fantasy Violence | None |
| Realistic Violence | None |
| Prolonged Graphic or Sadistic Realistic Violence | None |
| Profanity or Crude Humor | None |
| Mature/Suggestive Themes | None |
| Horror/Fear Themes | None |
| Medical/Treatment Information | None |
| Alcohol, Tobacco, or Drug Use or References | None |
| Simulated Gambling | None |
| Sexual Content or Nudity | None |
| Contests | None |

The questions that are not about content, and where a wrong answer causes real trouble:

| Question | Answer | Why |
|---|---|---|
| Unrestricted web access | **No** | The app shows a WebView, but it only ever loads HTML bundled inside the app. `onShouldStartLoadWithRequest` in `mobile/src/Painter.js` sends every other address to the system browser instead. There is no in-app browsing |
| User-generated content shared with others | **No** | You draw, but nothing is uploaded and there is no way to see anyone else's work. The app makes no network calls. Answering yes would oblige you to build moderation, blocking and reporting |
| Messaging or chat | **No** | None |
| Location | **No** | Never requested |
| Third-party advertising | **No** | None |
| Data collection | **No** | Nothing is collected, so App Privacy is "Data Not Collected" |

Expect a rating of **4+**.

## Do not tick the Kids Category

It is tempting for an app like this, and it is a trap unless you plan for it. The Kids
Category forbids third-party analytics and advertising, which is already true here, but it
also requires a **parental gate** in front of anything that leaves the app or takes money.
This app has both: the privacy and licence links on the home screen, and the purchase. There
is no parental gate in the code today, so selecting the Kids Category would fail review.

A 4+ rating outside the Kids Category still shows the app to parents searching for
children's apps. If you want the Kids Category later, build the gate first. See
`RELEASE.md`, section 4.

## App Privacy

Answer **Data Not Collected** for every category. This is checkable rather than a claim: the
app has no analytics library, and a search of the source for `fetch`, `XMLHttpRequest`,
`WebSocket` and similar finds nothing in either the painter or the phone app.
