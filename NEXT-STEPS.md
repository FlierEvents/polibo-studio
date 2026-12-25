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
- The repository will live in the **Polibo-Studio** organization on GitHub, where you are
  an admin. The `gh` command line is signed in as **dgcohen**, which has that access. The
  organization is on the **free** plan, so Pages works only from a public repository.
  Owning it as the organization rather than as you personally is also what section 1 of
  `RELEASE.md` asks for, since the company is meant to hold the project.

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

The repository has to be **public**: Pages from a private repository needs a paid plan,
and the Polibo-Studio organization is on the free one. This settles the open question in
`RELEASE.md`, section 2. Anyone can then read the code, which does not affect the app or
the purchase, but is worth knowing before pushing.

```
gh repo create Polibo-Studio/polibo-studio --public --source . --remote origin --push
```

Then on GitHub:

1. **Settings > Pages > Source**, choose **GitHub Actions**. The workflow in
   `.github/workflows/deploy.yml` is already there and runs on every push to `main`.
2. Open the **Actions** tab. If the first run failed because Pages was still off, press
   **Re-run jobs**.
3. When it turns green the run page shows an address like
   `https://polibo-studio.github.io/polibo-studio/`. Open it and paint something. The site is
   built with relative links, so it works at that address as well as at the real domain.

The workflow has a second job that bundles the phone app with `expo export`. That needs
no EAS project ID, so it should go green on the first push too.

## 3. Verify the domain, before pointing it anywhere

Do this first. If polibostudio.com points at GitHub before GitHub knows the domain is
yours, another GitHub user can publish their site on it. Verification also protects you
later, if the repository is ever deleted or Pages is switched off while the DNS records
still point at GitHub.

Because the repository belongs to an organization, this is in the **organization's**
settings, not the repository's and not your personal profile:
**github.com/organizations/Polibo-Studio/settings/pages**.

1. **Settings > Pages > Add a domain**, type `polibostudio.com`, select **Add domain**.
2. GitHub shows a TXT record to create. Add it in Namecheap as in step 4, with the host
   field written exactly as described there.
3. Check it has spread, replacing nothing:

   ```
   dig _github-pages-challenge-Polibo-Studio.polibostudio.com +nostats +nocomments +nocmd TXT
   ```

4. Back on GitHub, select **Continue verifying**, then **Verify**.

Leave the TXT record in place afterwards. Removing it un-verifies the domain.

## 4. Point the DNS at GitHub

In Namecheap: **Domain List > Manage > Advanced DNS tab > Host records**. The domain's
nameservers must be Namecheap BasicDNS for records on this tab to have any effect.

**Delete the parked records first.** A new Namecheap domain comes with a URL Redirect
Record on `@` and a CNAME on `www` pointing at `parkingpage.namecheap.com`. Both conflict
with the records below. Leave any MX records and any other TXT records alone: those are
for email.

**Namecheap adds the domain to the host field for you.** Type only the part before the
domain. For the verification record from step 3 the host is
`_github-pages-challenge-Polibo-Studio`, not the full name. Typing the full name produces
`_github-pages-challenge-Polibo-Studio.polibostudio.com.polibostudio.com`, which is the usual
reason verification quietly never completes.

Add these:

| Type  | Host | Value |
|---|---|---|
| A     | @    | 185.199.108.153 |
| A     | @    | 185.199.109.153 |
| A     | @    | 185.199.110.153 |
| A     | @    | 185.199.111.153 |
| AAAA  | @    | 2606:50c0:8000::153 |
| AAAA  | @    | 2606:50c0:8001::153 |
| AAAA  | @    | 2606:50c0:8002::153 |
| AAAA  | @    | 2606:50c0:8003::153 |
| CNAME | www  | polibo-studio.github.io |
| TXT   | `_github-pages-challenge-Polibo-Studio` | the value GitHub showed in step 3 |

The CNAME value is the organization's address with no repository name after it, and a
trailing dot is fine. It is the organization name in lower case, not your own user name.
Keep the A records alongside the AAAA ones: GitHub still recommends both, because IPv6 is
not everywhere yet.

Namecheap says records normally take about 30 minutes. GitHub allows up to 24 hours.

## 5. Switch the repository to the domain

1. Repository **Settings > Pages > Custom domain**, type `polibostudio.com`, **Save**.
2. Wait for GitHub's DNS check to turn green. Usually minutes, sometimes a day.
3. Tick **Enforce HTTPS**. It can take another day to become available, and the site needs
   it: installing the site as an app, working offline and the microphone all require HTTPS.

`www.polibostudio.com` then redirects to `polibostudio.com` on its own, because both are
set up.

There is **nothing to add to the repository** for the domain. Because Pages builds from a
workflow rather than a branch, GitHub stores the domain in its own settings and ignores any
`CNAME` file. Do not add one.

## 6. Check the live site

- Open it on a phone, paint, then install it from **Save > Install**.
- Turn on airplane mode and open it again. It should work with no network.
- Send yourself the link in a message and look at the preview picture.
- Fill the gaps in `public/privacy.html`, push, and confirm
  `polibostudio.com/privacy.html` loads. Until then the build leaves the page out, and the
  phone app links to it, so this has to be done before submitting to Apple.
- Turn on automatic renewal for the domain in Namecheap.

## 7. TestFlight

This is the shortest path to a build testers can install. It skips the company formation
and the store listing, which `RELEASE.md` covers and which a public release needs.

```
npm install -g eas-cli
cd mobile
eas login
eas init          # writes the project ID into app.json
```

`eas init` asks which account owns the project. As with the GitHub organization, pick an
Expo organization rather than your personal account, so the company holds it and you are
not the single point of failure (`RELEASE.md`, section 2). Changing the owner later is
possible but means a new project ID.

Then:

1. In App Store Connect, create the app with bundle ID `com.polibostudio.app`.
2. `eas build --profile production --platform ios`
3. `eas submit --platform ios`

**Internal testing** takes up to 100 of your own devices and needs no App Review.
**External testing** needs a review, lighter than a full release.

**Not needed for TestFlight:** the D-U-N-S number, converting the Apple account from
Individual to Organization, screenshots, or the store listing.

**Needed before a purchase works in TestFlight:** the Paid Apps Agreement showing *Active*
and the in-app purchase created with product ID `com.polibostudio.app.unlimited`. The
sandbox store returns no products until both are done. Everything else in the app can be
tested before that with a development build:

```
EXPO_PUBLIC_PRETEND_STORE=1 npm run ios
```

Then work through `RELEASE.md` section 6, "Test on real devices", on at least one iPhone,
one iPad and one Android phone.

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
