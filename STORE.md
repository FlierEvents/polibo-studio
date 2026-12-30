# Shipping the app: TestFlight, then the App Store

The build-and-submit path for the phone app, in order, with the failure modes.

The other three files: `DOMAIN.md` is the website address and its certificate. `RELEASE.md`
is the company, the accounts, the legal pages and the device testing. `NEXT-STEPS.md` is
the order everything happens in. This file is only the part between a working checkout and a
build in someone else's hands.

## Start here: ask the project what is missing

```
cd mobile
npm run ready
```

It only looks; it changes nothing. `ok` is fine, `TODO` is yours to do, `BAD` is a mistake
in the project. As of the last run it says:

```
ok    App ID com.polibostudio.app, the same on both systems
ok    Product ID com.polibostudio.app.pro.monthly
ok    The purchase library is built in
ok    30 free pictures a month
ok    No pretend store in the release
ok    Licenses of others
ok    Node 24.22.3, Xcode, the project is in git

TODO  Packages installed: mobile          npm ci
TODO  EAS                                 npm install -g eas-cli
TODO  The painter inside the app          npm run engine
TODO  Connected to your Expo account      eas login, then eas init
TODO  Privacy page                        fill in [COMPANY NAME], [DATE], [EMAIL]
TODO  Android tools                       only needed for Android
```

Run it again whenever you are unsure what is left. The six `TODO`s above are steps 1, 2 and
8 below.

## There is no certificate to buy

"Certificate" means two unrelated things here and neither costs anything.

**The website's.** GitHub asks Let's Encrypt for it automatically once DNS resolves, and
renews it itself. See `DOMAIN.md`. Do not buy Namecheap's SSL Certificates product: it
cannot be installed on GitHub Pages at all.

**The app's signing certificate.** EAS creates it. Expo's managed credentials documentation
(updated 1 December 2026) says that when you run `eas build` "you will be prompted to
generate credentials if you have not done so already", that the iOS set is the
"distribution certificate, provisioning profile, and push key", that they are "stored on
Expo servers", and that "on subsequent builds of your app, these credentials will be
re-used". You sign in with your Apple Developer Program account through the CLI. There is
no step where you create a certificate by hand in Apple's developer portal.

## 1. Install the tools

```
npm install -g eas-cli
cd mobile
npm ci
npm run engine      # packs the painter into the app
```

`npm run engine` builds the web app and bundles it into `mobile/engine/`. The app shows that
bundle in a WebView and needs no network, so it has to be rebuilt whenever the painter
changes. `eas build` runs it for you through `eas-build-post-install`, but `npm run ready`
checks it because a stale bundle is invisible until you open the app.

## 2. Connect the project to Expo

**Done.** The project is `@flierevents/polibo-studio`, owner `flierevents`, and its ID is in
`mobile/app.json` under `extra.eas.projectId`. Nothing to repeat.

`flierevents` is an Expo **organization**, not a personal account, so the company holds the
project rather than an individual. Leave it that way: changing the owner later means a new
project ID.

The org currently has a single Owner. That is the right structure but not yet the whole
safeguard: if that one login is lost, so is the ability to ship an update. Add a second
Owner or Admin to the Expo organization, and do the same for the Apple Developer team
(`RELEASE.md`, section 2). Adding members does not change the project ID, so this can be
done at any time.

## 3. Set up App Store Connect

**Do this before submitting. `eas submit` cannot create the app record.** It needs one that
already exists. None of it needs a finished build, so all of it can be done while the build
runs. The written copy for every text field is in `LISTING.md`.

### 3a. Start the Paid Apps agreement first

**Business > Agreements.** Sign the **Paid Applications** agreement and fill in the bank and
tax details. It has to read *Active*.

The three parts gate each other, and doing them out of order is the usual reason people get
stuck. `NEXT-STEPS.md`, section 6a has the sequence and what each one waits on.

This goes first because it is the only step that waits on someone else: bank and tax
verification can take days. Until it is active the sandbox store returns no products, the
offer screen looks broken, and you cannot tell that from a bug in the app.

### 3b. Create the app record

**Apps > + > New App.**

| Field | Value |
|---|---|
| Platform | iOS |
| Name | `Polibo Studio` (must be unique across the whole App Store) |
| Primary language | English (U.S.) |
| Bundle ID | `com.polibostudio.app`, picked from the list |
| SKU | `polibo-studio-001`, or anything unique. Internal only, never shown |
| User access | Full Access |

The bundle ID only appears in that list once the App ID is registered in the Developer
portal, which either you did by hand or `eas build` did for you.

Afterwards, under **App Information**, note the number labelled **Apple ID**. That is the
`ascAppId` for submitting non-interactively later. A manual submit does not need it.

### 3c. App Information

- **Category:** Graphics & Design as primary, Education as secondary. Graphics & Design
  suits a tool with layers, masks and export sizes, and is less crowded than Entertainment.
  Education is the better secondary because it is where parents browse.
- **Age rating:** answer the questionnaire from the table in `LISTING.md`. Every content
  question is None, and the answer comes out 4+.
- **Privacy policy URL:** `https://polibostudio.com/privacy.html`

Do **not** tick the Kids Category. It requires a parental gate in front of anything that
leaves the app or takes money, and this app has both: the Privacy and Licenses links on the
home screen, and the purchase. There is no gate in the code, so it would fail review. A 4+
rating still reaches parents searching for children's apps. See `RELEASE.md`, section 4.

### 3d. Pricing, and the purchase

The app itself is **Free**. The money comes from the subscription, so a price on the app as
well would charge twice for the same thing.

Then create the subscription as section 4 describes.

### 3e. App Privacy

Answer **Data Not Collected** for every category. That is checkable rather than a claim:
there is no analytics library, and the source contains no `fetch`, `XMLHttpRequest` or
`WebSocket` call in either the painter or the phone app.

### 3f. The version page (1.0)

- **Screenshots:** in `.shots/`, already at Apple's exact pixel sizes with no alpha channel.
  Regenerate at any time with `npm run shots`. Confirm on the upload screen which size
  classes it insists on, since Apple changes them.
- **Promotional text, description, keywords, support URL:** all in `LISTING.md`.
- **Copyright:** `2026 Diego Cohen`, or the company's name once one exists.
- **Sign-in required:** No. There is no account.
- **Notes for review:** say that the microphone is optional and only used to record a sound for a picture,
  that nothing is collected and the app makes no network calls, and how to reach the
  purchase screen. A reviewer who cannot find the thing being sold may reject the build.

## 4. Create the subscription

One subscription, **Polibo Studio Pro, $12.00 a month**: unlimited new pictures, and recording
clips. Without it, 30 new pictures a month and no clips.

Under Subscriptions, add a group *Polibo Studio Pro* and in it an **auto-renewable
subscription** of **1 month** with exactly this product ID:

```
com.polibostudio.app.pro.monthly
```

Copy it, do not type it. **A product ID can never be reused, even after deleting it.**

Two things gate purchases working at all:

- The **Paid Apps Agreement** must show *Active* in App Store Connect > Business, with the
  bank and tax forms filled in as the company. Until then the sandbox store returns no
  products and the offer screen will look broken.
- Apple requires the **first** subscription to be submitted together with an app version,
  not on its own.

The `$12.00` in `mobile/store/Polibo.storekit` is for local testing only. The app always
shows whatever price the store gives it.

## 5. Build

```
cd mobile
npm run check                                    # engine + expo export, catches most breakage
eas build --profile production --platform ios
```

The first build prompts you to sign in with Apple and generates the credentials described
above. Later builds reuse them without asking.

`eas.json` already has the profile: `production` sets `autoIncrement`, so the build number
goes up on its own, and `cli.appVersionSource` is `remote`, so EAS keeps the version rather
than the file.

`--auto-submit` builds and submits in one go. Worth skipping the first time, so you can see
each step succeed separately. Once the first build and submit have both worked, that is what
`npm run release` does:

```
cd mobile
npm run release          # eas build --profile production --platform ios --auto-submit
```

There is no need to run `npm run engine` first. The painter inside the app is rebuilt on the
build server by `eas-build-post-install`, so a release always carries the current painter
whether or not you built it locally.

## 6. Send it to TestFlight

```
eas submit --platform ios
```

It walks you through picking a build and prompts for your Apple ID on the first run. Expo's
documentation says the build "appears in TestFlight after processing (usually 10-15
minutes)". Not instant, and not broken.

**Internal testing** is for people already on your App Store Connect team and needs no Beta
App Review, so it is the fast path onto your own devices. Expo's documentation gives the
limits as **100 testers, 30 devices each**. Apple's own page for internal testers returns
Page Not Found at the time of writing, so treat those two numbers as Expo's and confirm them
in App Store Connect before planning around them.

**External testing** is up to **10,000** testers per app, and does need **Beta App Review**.
Apple's page says the first build of a version gets a full review and later builds of the
same version "might not". Fill in the Test Information before submitting, or the review
comes back for it:

- **Feedback Email**
- **Contact Information**
- **What to Test**

**An internal group has to exist before you can create an external one.** Apple's page is
explicit that external groups require an internal group first, so set up internal testing
even if you only care about external.

Three limits that bite when you are iterating:

- Only **one build of each version** can be in review at a time.
- At most **six builds** can be submitted for Beta App Review in any 24 hours.
- A TestFlight build **expires 90 days** after upload (Expo's figure; Apple's page mentions
  expiry without giving the number).

**Roles matter for external testing.** Per Expo, a Developer or Marketing role can manage
internal testing but not external; adding a build to an external group needs Account Holder,
Admin or App Manager. Worth knowing before you hand this to someone else to run.

`app.json` already sets `ITSAppUsesNonExemptEncryption: false`, so you are not asked about
export compliance on every build. Without it a build sits on *Missing Compliance* and never
reaches testers.

A TestFlight build is **not** released on the App Store by itself. Step 8 is a separate act.

## 7. Test the purchase without paying

In TestFlight, use a **Sandbox** account created in App Store Connect. On Android, add your
address under Play Console > License testing. Nobody is charged either way.

Before any of that works, you can see the whole purchase flow with a development build and a
pretend store, where the limit is 3 pictures instead of 30:

```
EXPO_PUBLIC_PRETEND_STORE=1 npm run ios
```

Only development builds can do this, and `npm run ready` checks that it is not switched on
in a release build.

Then work through `RELEASE.md`, section 6, on at least one iPhone, one iPad and one Android
phone. Restoring a purchase after deleting the app is the step most often skipped and most
often broken.

## 8. Release to the App Store

The privacy page has to be live first: the app links to it, and `public/privacy.html` is
left out of the build while it still has `[COMPANY NAME]`, `[DATE]` and `[EMAIL]` in it. See
`DOMAIN.md` and `RELEASE.md`, section 5.

Then, in App Store Connect: name, subtitle, description, keywords, icon, screenshots for
phone and tablet, privacy answers (*no data collected* is true as the app stands), and the
age ratings for both the app and the purchase. Say in the description that there is a
subscription: the text in `LISTING.md` does, with the links Apple asks for. Use no names of
other paint programs anywhere in the listing.

Add the subscription to the same submission as the version, then submit for review.

If Apple refuses it under guideline **4.2** as "a website in a frame", answer with what is
native: the gallery, saving to files, the share sheet, printing, haptics, the splash screen,
Android's back button, and that the whole app works offline. Reviewer notes worth pasting
are in `RELEASE.md`, section 7.

Release by hand rather than automatically, and in stages on Android.

## Android, in short

The same commands with `--platform android`, and `eas.json` already has the profiles. Two
differences worth knowing before you start:

- A **new personal** Play Console account must run a test with 12 people for 14 days before
  it can publish. An organization account does not. Open the right kind first.
- The purchase is a **subscription** with the same ID and one auto-renewing monthly base plan
  at $12.00. The base plan must be activated, and one build has to be uploaded to Internal testing before the product can be created.

## When something fails

| What you see | Most likely cause |
|---|---|
| `eas submit` cannot find the app | The app record does not exist in App Store Connect yet, or the bundle ID does not match `app.json` |
| The offer screen shows no price, or says the store cannot be reached | The Paid Apps Agreement is not *Active*, or the product ID does not match, or you are not signed in with a sandbox account |
| The app opens but the painter is old or blank | `npm run engine` has not been run since the web code changed |
| Build fails right after install | A stale `mobile/node_modules`. `npm ci` in both the root and `mobile` |
| Beta App Review rejects an external build | Test Information is incomplete: Feedback Email, Contact Information, What to Test |
| No external group can be created | An internal group has to exist first |
| A submitted build never reaches testers | It is stuck on *Missing Compliance*, or it has passed its 90 days and expired |
| A second build will not go into review | One build per version at a time, and six submissions per 24 hours |
| A teammate cannot add a build to an external group | Their role is Developer or Marketing, which covers internal testing only |
| `eas submit --groups` rejects a group name | That flag takes internal group names only |
| `eas submit` fails in CI with "App Store Connect API Keys cannot be set up in --non-interactive mode" | See the next section |
| Rejected under guideline 4.2 | Answer with the native parts listed above; if that fails, more of the app has to be native |

## Later: submitting without an interactive login

Only needed for CI. Expo's submit documentation gives:

```
eas credentials --platform ios
```

Choose the `production` profile, then *App Store Connect: Manage your API Key*, then *Set up
your project to use an API Key for Expo Submit*. Non-interactive runs also need `ascAppId`
in the submit profile in `eas.json`, which is currently `"submit": { "production": {} }`, and
`EXPO_TOKEN` in the environment.
