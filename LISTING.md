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

FOURTEEN TOOLS
Draw, Brush, Spray, Fill, Smear, Stamp, Clone, Text, Select, Magic wand, Grab, Cut, Erase and Explode. Smear also holds the effects, for a brush or the whole page.

EVERY SOUND IS MADE, NOT RECORDED
Colours have notes. Each column of the palette is one step of the scale, so a picture plays as you paint it. Explosions are heard piece by piece as they fly, so slow motion and freezing stay in time.

EIGHT COLOURING PAGES
Round fish, Hill house, Moon rocket, Wide awake cat, Tall cake, Friendly robot, Up in a balloon and Butterfly. Each one has its own musical scale.

ROOM TO GROW
Layers and masks, brush shapes, selections, crops and export sizes for serious work.

NOTHING LEAVES YOUR DEVICE
No account. No advertising. No tracking. No analytics. The app makes no network calls at all. Your pictures stay on your device unless you share them yourself.

PRICE
Every tool is free, and so are 30 new pictures a month. Polibo Studio Pro saves as many pictures as you like and records video clips while you paint. It is a subscription of $12.00 (US) a month. It renews by itself every month until you cancel, which you can do any time in your App Store account, at least a day before the next month begins.

Terms of Use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy Policy: https://polibostudio.com/privacy.html
```

**Privacy policy URL**

```
https://polibostudio.com/privacy.html
```

**Support URL** (required; a page that exists and offers a way to get help)

```
https://polibostudio.com/support.html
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

Loot Boxes is None because the one purchase is a subscription with fixed contents. Nothing in this app is random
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

## Notes for the reviewer

App Store Connect calls this field **App Review Information > Notes**. Leave contact details
out of it: the same panel has its own name, phone and email fields, and that is where Apple
looks.

The purchase paragraph is the important one. A reviewer who cannot find the thing being sold
may reject the build, so all three routes to the offer are spelled out. They are real: the
`Get Pro` button is in `mobile/src/Home.js`, and `room()` in `mobile/App.js` opens the same
screen when a new picture is begun with none left. Record in the painter opens it too.

```
Polibo Studio is a paint box: fourteen drawing tools, a gallery, and
sound that is generated rather than recorded. It works entirely
offline and needs no account.

FINDING THE IN-APP PURCHASE
The app is free and saves 30 new pictures per calendar month. One
auto-renewable subscription, Polibo Studio Pro (one month), removes
that limit and allows recording video clips.

Three ways to reach it:
1. On the first screen (the gallery), tap "Get Pro" in the row
   below the header.
2. Or open a picture and tap Record at the top.
3. Or save 30 new pictures. The offer appears when you begin the
   31st.

"Restore purchase" is a button on that same screen. Subscribers
find "Manage" in the same place. Every drawing tool is free either
way: Pro affects only how many new pictures can be saved, and
recording clips.

PERMISSIONS, ALL OPTIONAL
Microphone: used only to record a sound for a picture (Library,
Sounds, Record my own). Declining it leaves the rest of the app fully working.
Camera: used only to take a photo to paint on.
Photos (add only): used only to save a finished picture.
Nothing is uploaded in any case.

PRIVACY
The app makes no network calls at all. No account, no analytics, no
advertising, no tracking. Pictures stay on the device unless the
user shares them deliberately.

WHAT IS NATIVE
The gallery, saving and opening files, the share sheet, printing,
haptics, the splash screen and the purchase are all native. The
drawing surface is a canvas bundled inside the app rather than a
website: there is no address to load and no server behind it. Please
feel free to test the app with the device in airplane mode, where it
is fully functional.

ABOUT THE EXPLODE TOOL
One of the fourteen tools breaks the user's own drawing into pieces
that can then be painted with. Its pointer is a cartoon bomb and one
of its styles is called Firecracker. It is a paint effect applied to
the user's own picture: nothing is aimed at anyone and there are no
characters. That is why Guns or Other Weapons is answered None.
```

Two choices in it are deliberate.

**Guideline 4.2 is pre-empted by stating what is native**, rather than by arguing against
being a website in a frame. A reviewer sees the WebView either way, and an offline test is
the strongest answer available.

**The Explode tool is volunteered** rather than left to be asked about, because the weapons
question is answered None in an app whose pointer is a bomb. Better to say why first.

Do not add anything that frames the app as being *primarily* for children. The keywords
include `kids` and `toddler`, and the rating is 4+:
both true, but the combination can prompt a reviewer to ask why the app is not in the Kids
Category, which would need a parental gate the code does not have. See the section above.
