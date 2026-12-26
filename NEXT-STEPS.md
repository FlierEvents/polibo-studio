# Next steps

The ordered path from where the project stands today to a live website on
polibostudio.com and a build in TestFlight.

Two other documents cover the detail and are not repeated here:

- `README.md` explains the project and has a short version of the GitHub Pages steps.
- `RELEASE.md` is the full release checklist: the company, the accounts, the thing for
  sale, the legal pages and testing on real devices.

This document is the order to do things in, plus the parts that are easy to get wrong.

## 0. Where things stand

- The folder is **not a git repository yet**. `git init` has not been run, so nothing is
  on GitHub and EAS cannot build, because it reads the git tree to know what to send.
- The image export fix is in the working tree and **not committed**.
- `public/privacy.html` still has `[COMPANY NAME]`, `[DATE]` and `[EMAIL]` in it. The
  build deliberately leaves the file out rather than publish a page with gaps, so there
  is no privacy page online until those are filled in.
- `mobile/` is configured for EAS but has no project ID yet. `eas init` writes it.
- The repository is at **FlierEvents/polibo-studio**, public, pushed, with `origin` set and
  local `main` in step with it. You are an admin of FlierEvents, and the organization is on
  the **free** plan, which is why the repository has to stay public for Pages. Note that
  `RELEASE.md`, section 1 wants the company that sells the app to own the project, so this
  may be a temporary home; moving a repository between organizations later is easy, but the
  domain verification below is attached to the organization and would have to be redone.

## 1. The export fix, and the first commit

`npm test` (1458 tests) and `npm run build` both pass with it.

The export window used to crop the canvas down to the chosen shape and then enlarge the
crop to size. On a phone that meant saving 29% of the picture at 2.67x, which also
enlarged the dot pattern and gave the result a lo-fi look. It now starts from a frame that
cuts nothing off and is never smaller than the picture being saved, so the saved pixels
are the ones on screen, at the same sharpness, with more of the page around them.

Since there is no repository yet, the fix goes in with everything else. There is no earlier
commit for it to be a fix against, so splitting it out would mean committing the old code
first only to change it again, which buys nothing:

```
git init -b main
git add -A
git commit -m "First version"
```

From here on, one change per commit.

Optional, and a separate commit: if HD should not reach so far past the edge, change
`REST.kind` in `src/exporter.js` from `'hd'` to `'canvas'`. "Save picture" then means
exactly the pixels on screen by default. The dropdown still offers every other size.

## 2. Put the code on GitHub

**Done.** The repository is public, which it has to be: Pages from a private repository
needs a paid plan and FlierEvents is on the free one. This settles the open question in
`RELEASE.md`, section 2. For the record, the repository was created and pushed with:

```
git remote add origin https://github.com/FlierEvents/polibo-studio.git
git push -u origin main
```

Then on GitHub:

1. **Settings > Pages > Source**, choose **GitHub Actions**. The workflow in
   `.github/workflows/deploy.yml` is already there and runs on every push to `main`.
2. Open the **Actions** tab. If the first run failed because Pages was still off, press
   **Re-run jobs**.
3. When it turns green the run page shows the address. Open it and paint something. The
   site is built with relative links, so it works at `polibostudio.com` and at the
   `github.io` address alike.

The workflow has a second job that bundles the phone app with `expo export`. That needs
no EAS project ID, so it should go green on the first push too.

## 3. The domain, and HTTPS

**The DNS is done.** The apex and `www` both point at GitHub, the domain is verified to the
organization, and email forwarding came through untouched.

Two things are left, and they are both on GitHub rather than at the registrar:

1. **Settings > Pages > Custom domain**, type `polibostudio.com` and **Save**. Until this is
   set the domain returns GitHub's *Site not found* page however correct the DNS is, because
   nothing tells GitHub which site answers for the name. Setting it also starts the
   certificate request, so nothing below can happen first.
2. Tick **Enforce HTTPS** once that certificate has been issued, which can take up to 24
   hours. The site needs HTTPS for installing, for working offline and for the microphone.

Expect the `github.io` address to start redirecting to the domain once step 1 is saved. That
is normal: the site is built with relative links and works at either address.

**[DOMAIN.md](DOMAIN.md)** has how the domain is put together, what not to touch, and what to
do if it stops working. The records themselves are not copied into it, so there is nothing
there to go stale.

## 4. Check the live site

- Open it on a phone, paint, then install it from **Save > Install**.
- Turn on airplane mode and open it again. It should work with no network.
- Send yourself the link in a message and look at the preview picture.
- Fill the gaps in `public/privacy.html`, push, and confirm
  `polibostudio.com/privacy.html` loads. Until then the build leaves the page out, and the
  phone app links to it, so this has to be done before submitting to Apple.
- Turn on automatic renewal for the domain in Namecheap.

## 5. TestFlight, then the App Store

All of it is in **[STORE.md](STORE.md)**: installing the tools, connecting the project to
Expo, creating the app record and the purchase, building, submitting, testing a purchase
without paying, and what each failure means. Kept in one file so the commands and IDs exist
in only one place.

Start by asking the project what is missing:

```
cd mobile
npm run ready
```

It changes nothing and lists exactly what is left. Six things at the last run: install the
EAS tools, `npm ci` in `mobile`, rebuild the painter bundle, connect to Expo, fill in the
privacy page, and Android tools if you want Android.

There is no certificate to buy for either the site or the app. EAS makes the app's signing
certificate on the first build.


## Still open

- **Paint past the edge of the screen.** New pictures currently store exactly the pixels
  on screen, so an HD export from a laptop is a little over half real paint and the rest
  mirrored. Giving new pictures a margin means making the page larger than the canvas and
  setting a centered `win` in `src/game.js`. It costs memory on every layer against the
  one-million-pixel page budget in `src/config.js`, so it is worth measuring rather than
  guessing. Its own commit, after the export fix.
- **The company, the accounts and the legal pages.** `RELEASE.md` sections 1 through 5.
  The website needs none of them and can go online first.
- `.github/workflows/deploy.yml` runs `npm ci` twice in the app job. Harmless, worth
  tidying next time that file is open.
