# Next steps

The ordered path from where the project stands today to a live website on
polibostudio.com, a build in TestFlight, and an app submitted for review.

Four other documents hold the detail and are not repeated here:

- `README.md` explains the project and has a short version of the GitHub Pages steps.
- `DOMAIN.md` is the website address and its certificate.
- `STORE.md` is the build and submit path, with the failure modes.
- `LISTING.md` is every word of App Store copy, the age rating answers, and the notes for
  the reviewer.

This document is the order to do things in, plus the parts that are easy to get wrong.

## 0. Where things stand

As of 29 December 2026:

- The site is live at **https://polibostudio.com** with a valid certificate, HTTPS
  enforced, and the domain verified to the organization.
- The repository is **FlierEvents/polibo-studio**, public, with Pages built by Actions.
  It has to stay public: Pages from a private repository needs a paid plan.
- **Use build 24 for review**, version 1.0.0, not an earlier one. On top of build 23 it makes
  a plain Soft brush the default, smooths Slump, strengthens Drop in water, Hot wax, Funhouse
  mirror and Negative waves, and clears old saved explosion settings once. Check that it has
  arrived in TestFlight.
- In App Store Connect, done: **category, age rating, content rights, App Privacy,
  pricing**. The app record is Apple ID `6852303176`.
- Not done, and between here and review: the **Paid Apps agreement** (not signed yet, and
  nothing about the purchase works until it is), the **EU trader status**, the **purchase**,
  and the **version page**. Section 6.

## 1. The export fix

**Done**, in the first commit. The export window used to crop the canvas to the chosen
shape and then enlarge the crop. On a phone that meant saving 29% of the picture at 2.67x,
which enlarged the dot pattern and gave the result a lo-fi look. It now starts from a frame
that cuts nothing off and is never smaller than the picture being saved.

## 2. The code on GitHub

**Done.** Pages is built by `.github/workflows/deploy.yml` on every push to `main`. The
workflow has a second job that bundles the phone app with `expo export`.

## 3. The domain, and HTTPS

**Done.** `www` redirects to the apex, plain HTTP redirects to HTTPS, and the `github.io`
address redirects to the domain. The site is built with relative links and works at either.

**[DOMAIN.md](DOMAIN.md)** has how it is put together and what to do if it stops working.
The records themselves are not copied into it, so there is nothing there to go stale.

## 4. Check the live site

- Open it on a phone, paint, then install it from **Save > Install**.
- Turn on airplane mode and open it again. It should work with no network.
- Send yourself the link in a message and look at the preview picture.
- Turn on automatic renewal for the domain in Namecheap.

`public/privacy.html` is filled in and live, so the phone app's link to it works.

## 5. TestFlight

**Done.** `npm run release` in `mobile/` builds and submits in one command. Expo holds the App
Store Connect key, so it needs no sign-in. Builds past the included ones cost money. The detail, and
what each failure means, is in **[STORE.md](STORE.md)**.

Still worth doing in the Expo organization and the Apple team: **add a second Owner or
Admin**. Both currently have one, so one lost login means no more updates.

## 6. Before submitting for review

The answers are all decided and written down. What is left is the order, because three of
these gate each other.

### 6a. Paid Apps agreement, tax, bank. Start this first

It is the only step that waits on other people, and Apple's help pages are explicit that
each part blocks the next:

1. **Sign the Paid Applications agreement.** Business > Agreements. Tax forms cannot be
   submitted until it is signed.
2. **Tax forms.** Agreements > Tax Forms > Add Tax Info. Every developer completes a US tax
   form whatever their country. A US-based account gets the **W-9**.
3. **Banking.** Agreements > Bank Accounts > Add Bank Account. Apple will not process
   banking information until the required tax forms are in.

Doing these out of order is the usual reason people get stuck: the bank form sits
unprocessed and it is not obvious why.

**Both Bank Accounts and Tax Forms have to read *Active*,** not Processing or Pending.
Apple quotes about 24 hours for banking. Developer forum reports describe accounts stuck
for weeks, so past a few days this is Developer Support rather than patience.

The Apple team is `T7P5X66THZ (Diego Cohen (Individual))`, so the W-9 is in that name and
**the bank account must be in the same name**. A mismatch between the tax form and the
account holder is the common rejection. Forming an LLC later is an entity change with
Apple, not a settings edit.

Until both read Active the sandbox store returns no products, so the offer screen looks
broken and that cannot be told apart from a bug in the app. Do not try to test the purchase
before then.

**EU trader status.** Declare it on the same visit: Business > Agreements > Compliance >
Digital Services Act > Complete Compliance Requirements. Apple asks for it
[even if the app is not sold in the EU](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements).

- Choosing *trader* shows an address or P.O. box, a phone number and an email on the App
  Store page in the EU. To keep a home address off it, get the P.O. box first.
- Selling a subscription often points toward trader, but it is a legal question. Read
  Apple's guidance or ask an adviser before choosing.
- A trader also confirms the email and phone with codes, and may have to upload a document
  that proves the name and address.

### 6b. The subscription

An **auto-renewable subscription** of 1 month, in a group called *Polibo Studio Pro*, with exactly this product ID, copied rather than typed, because an ID
can never be reused even after deletion:

```
com.polibostudio.app.pro.monthly
```

`mobile/store/Polibo.storekit` already describes the product for local testing, so use it
as the source of truth and the sandbox will describe the same thing as the App Store:

| Field | Value |
|---|---|
| Reference Name (internal, never shown) | `Pro, monthly` |
| Display Name (English, U.S.) | `Polibo Studio Pro` |
| Description | `Unlimited pictures and video clips.` |
| Duration | 1 month |
| Price | **$12.00** |
| Availability | all territories |
| Tax category | App Store Software, the default |

The price in that file drives local testing only. The app shows whatever the store returns
(`mobile/src/shop.js`), so a different tier needs no code change, but change the file too or
local testing will mislead you.

It also needs **a screenshot of the purchase screen**, which has to come from the running
app. It is made: `.shots/purchase-iphone.png`. To make it again, start the app like this, tap
**Get Pro** in the gallery, and take a screenshot. With a price set, the pretend store shows
that price and the real limit of 30:

```
cd mobile
EXPO_PUBLIC_PRETEND_STORE=1 EXPO_PUBLIC_PRETEND_PRICE='$12.00' npm run ios
```

Review notes can be short: *Tap Get Pro on the gallery screen, tap Record in the painter, or
begin a new picture after the monthly free allowance is used.*

The product will sit at **Waiting for Review** until a version carries it. That is correct,
not a mistake.

**Apple requires the first in-app purchase to be submitted together with an app version.**
So 1.0 either ships with the subscription or ships with no way to buy it, which would leave users
at 30 pictures facing an offer screen with no product behind it. That is why 6a is a hard
blocker and not a nice-to-have.

### 6c. The version page

- **Screenshots:** `.shots/`, four scenes at three sizes, already at Apple's exact pixel
  sizes with no alpha channel. Regenerate with `npm run shots`. Upload the 6.9" iPhone set
  and the 13" iPad set; Apple derives the smaller iPhone sizes, but the 6.3" set is there
  if the upload screen asks for it.
- **Name, subtitle, promotional text, description, keywords, support URL:** `LISTING.md`.
  Name and Subtitle are on this page; the privacy policy URL is on App Information.
- **Copyright:** `2026 Diego Cohen`.
- **What's New:** leave empty. It only appears from 1.1.
- **Sign-in required:** No.
- **Notes for review:** the block at the end of `LISTING.md`. Contact details go in the
  separate fields beside it, not in the notes.
- **Build:** attach build 24.
- **Version Release:** manual, not automatic. Automatic releases the moment review passes,
  possibly at three in the morning.

### 6d. On a real device, before pressing submit

- The header and the new-picture tile clear of the Dynamic Island, and the last gallery row
  clear of the home indicator.
- Pinch, switch apps halfway through, come back and draw: it paints.
- With Grab, drag twice quickly to the same spot: the zoom stays as it is.
- With Color on Rainbow, tap a swatch: the brush paints that color.
- Open a coloring page: all of it is in view.
- Save a preset, close the app fully, open it again: the preset is still there.
- Airplane mode: the painter still loads. It is bundled, not fetched, but only a device
  proves it.
- Restore a purchase after deleting the app. It is the step most often skipped and most
  often broken.

## Still open

- **Paint past the edge of the screen.** New pictures store exactly the pixels on screen,
  so an HD export from a laptop is a little over half real paint and the rest mirrored.
  Giving new pictures a margin means making the page larger than the canvas and setting a
  centered `win` in `src/game.js`. It costs memory on every layer against the one-million
  pixel page budget in `src/config.js`, so it is worth measuring rather than guessing.
- **HD reaching past the edge.** Changing `REST.kind` in `src/exporter.js` from `'hd'` to
  `'canvas'` makes "Save picture" mean exactly the pixels on screen by default. The dropdown
  still offers every other size.
- **A second Owner or Admin** on both the Expo organization and the Apple team.
- **Android.** `STORE.md` has the two differences that matter before starting.
- `.github/workflows/deploy.yml` runs `npm ci` twice in the app job. Harmless, worth
  tidying next time that file is open.
