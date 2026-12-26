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
Make art out of abstraction
```

**Promotional text** (170, changeable any time without a new build)

```
A paint box built on one idea: abstraction is raw material. Blow your picture apart, freeze it in mid-air, and paint with the pieces it leaves behind.
```

**Keywords** (100 total, comma separated, no spaces after the commas)

```
paint,drawing,kids,art,coloring,doodle,sketch,creative,explode,paintbox,colouring,toddler
```

Do not repeat the app name or the subtitle in the keywords: Apple already indexes both, so
repeating them wastes the budget.

**Description** (4000)

```
Polibo Studio is a paint box built on one idea: abstraction is raw material, not a dead end.

Paint something. Then blow it up. Tap once to light the fuse, tap again and the explosion freezes in mid-air, and what is left is no longer your picture. It is a field of abstract pieces. Those pieces are paint. Draw on them, blow them up again, or press Play and watch them move as part of the artwork. Every pass turns something into abstraction, then hands you the means to make something of it again.

That loop is the whole app. The rest is there to serve it.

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

Apple regrouped this questionnaire in 2025. These are its current groups, as they appear on
the App Information page. The answer everywhere is the lowest option: **None**, or **No**.

**In-App Controls**

| Question | Answer |
|---|---|
| Parental Controls | None |
| Age Assurance | None |

**Capabilities.** These are the ones where a wrong answer creates real obligations.

| Question | Answer | Why |
|---|---|---|
| Unrestricted Web Access | **No** | There is a WebView, but it only loads HTML bundled in the app. `onShouldStartLoadWithRequest` in `mobile/src/Painter.js` sends every other address to the system browser. No in-app browsing |
| User-Generated Content | **No** | You draw, but nothing is uploaded and no one can see anyone else's work. Answering yes obliges you to build moderation, blocking and reporting |
| Social Media | No | None |
| Social Media Disabled for Users Under 13 | n/a | Only asked if Social Media is yes |
| Messaging and Chat | No | None |
| Shared Location | No | Location is never requested |
| Advertising | No | No ads, no ad SDK |

**Mature Themes**

| Question | Answer |
|---|---|
| Profanity or Crude Humor | None |
| Horror/Fear Themes | None |
| Alcohol, Tobacco, or Drug Use or References | None |
| Dating and Relationships | None |

**Medical or Wellness**

| Question | Answer |
|---|---|
| Medical or Treatment Information | None |
| Health or Wellness Topics | None |

**Sexuality or Nudity**

| Question | Answer |
|---|---|
| Mature or Suggestive Themes | None |
| Sexual Content or Nudity | None |
| Graphic Sexual Content and Nudity | None |

**Violence**

| Question | Answer |
|---|---|
| Cartoon or Fantasy Violence | None |
| Realistic Violence | None |
| Prolonged Graphic or Sadistic Realistic Violence | None |
| Guns or Other Weapons | None |

**Chance-Based Activities**

| Question | Answer |
|---|---|
| Gambling | None |
| Simulated Gambling | None |
| Contests | None |
| Loot Boxes | None |

Loot Boxes is None because the one purchase is a fixed unlock. Nothing in this app is random
and paid for.

### The one judgment call: the bomb

Answer **None** to Guns or Other Weapons, but know why you are answering it, because this is
the only question where someone could argue.

The Explode tool uses a cartoon bomb as its pointer, one of its styles is called
*Firecracker*, and the hint reads "Tap the picture to light the fuse". That is a fuse
metaphor for a paint effect: the explosion scatters the paint of your own drawing into
pieces you can keep painting with. Nothing is aimed at anyone, no one is harmed, and there
are no characters to harm. Kid Pix shipped a dynamite stick for decades and was rated for
everyone.

If a reviewer ever queries it, that is the answer: a drawing tool that breaks your own
picture into pieces, not a weapon.

Expect a rating of **4+**.

## Content Rights

The form asks whether your app contains, shows or accesses **third-party content**. Answer
**No**.

`README.md` states it plainly: all art, sounds, names and coloring pages are original. The
sounds are not even recordings, they are worked out from a physical model as they play.

`public/licenses.txt` is not a contradiction. It lists third-party **code** (three.js and
others, under MIT), which this question is not about: Content Rights asks about content
shown to users, such as music, video, images or text you did not create. Publishing those
licences is good practice and required by the MIT licence itself, and it has no bearing on
this answer.

This one does gate submission for review, unlike the age rating, so fill it in before you
submit even though TestFlight does not need it.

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
