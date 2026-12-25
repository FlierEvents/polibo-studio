# polibostudio.com, from parked to HTTPS

Everything needed to move the domain from Namecheap's parking page to the GitHub Pages site,
and to get a certificate so the address works over HTTPS.

`NEXT-STEPS.md` is the wider path from the code to the app stores. This file is only the
domain, in the order the two screens have to be touched.

## What is there now

The Advanced DNS tab holds exactly two host records, both Namecheap's parking page:

| Type | Host | Value |
|---|---|---|
| CNAME Record | www | `parkingpage.namecheap.com.` |
| URL Redirect Record | @ | `http://www.polibostudio.com/` |

The **URL Redirect Record is why `polibostudio.com` answers with `192.64.119.225`**. That
address is Namecheap's redirect server, not a separate A record, so removing the redirect
removes the address with it. GitHub's check reads that address, sees it is not one of its
own, and says *DNS check unsuccessful*. That message is only about DNS: the **GitHub
Actions** source has nothing to do with it and needs no extra step.

**Your email records are safe.** The `MX` records and the
`v=spf1 include:spf.efwd.registrar-servers.com ~all` record live under **Mail Settings >
Email Forwarding**, in a separate section from Host Records, and are marked *Locked by*
Email Forwarding. Nothing below touches them. Do not delete anything in that section.

The nameservers are already `dns1.registrar-servers.com` and `dns2.registrar-servers.com`,
which is Namecheap BasicDNS, so records added on the Advanced DNS tab do take effect.

## 1. Get the verification value from GitHub

Do this before adding the TXT record. The host you have half typed,
`_github-pages-challenge-yourusername`, is a placeholder: the real one ends in the
**organization's** name, and the value only exists once GitHub generates it.

1. Go to **github.com/organizations/FlierEvents/settings/pages**. This is the
   organization's settings, not the repository's and not your personal profile.
2. Select **Add a domain**, type `polibostudio.com`, select **Add domain**.
3. GitHub now shows a TXT record: a host ending in `_github-pages-challenge-FlierEvents`
   and a long value. Leave that browser tab open; you need the value in the next step.

Verification is what stops anyone else publishing a site on your domain if the repository
is ever deleted or Pages is switched off while the DNS still points at GitHub. Saving the
custom domain on the repository already protects the name today, so this is the second lock,
not the first.

## 2. Add the verification record

On the Advanced DNS tab, in the record you already have open:

| Field | What to put |
|---|---|
| Type | TXT Record |
| Host | `_github-pages-challenge-FlierEvents` |
| Value | the long value from GitHub |
| TTL | Automatic |

**Namecheap adds the domain to the host for you, so stop at `FlierEvents`.** Typing the
whole name gives you
`_github-pages-challenge-FlierEvents.polibostudio.com.polibostudio.com`, which resolves to
nothing and is the usual reason a verification quietly never completes. Replace the
`yourusername` you have there now.

Press **Save Changes**, then **Save All Changes**.

## 3. Remove the parking records

Still on Host Records, press **Remove** on both:

- the **CNAME Record** on `www` pointing at `parkingpage.namecheap.com.`
- the **URL Redirect Record** on `@` pointing at `http://www.polibostudio.com/`

Namecheap will not let you add an A record on `@` while the URL Redirect Record is there,
so the redirect has to go first.

## 4. Point the domain at GitHub

Add these nine records. Host `@` means the domain itself. TTL stays **Automatic**.

| Type | Host | Value |
|---|---|---|
| A Record | @ | 185.199.108.153 |
| A Record | @ | 185.199.109.153 |
| A Record | @ | 185.199.110.153 |
| A Record | @ | 185.199.111.153 |
| AAAA Record | @ | 2606:50c0:8000::153 |
| AAAA Record | @ | 2606:50c0:8001::153 |
| AAAA Record | @ | 2606:50c0:8002::153 |
| AAAA Record | @ | 2606:50c0:8003::153 |
| CNAME Record | www | `flierevents.github.io` |

Four A records and four AAAA records is correct, not a mistake: GitHub serves Pages from
four addresses on each of IPv4 and IPv6, and recommends publishing both because IPv6 is
not everywhere yet.

The `www` value is the organization's address in lower case with **no repository name
after it**. Not `flierevents.github.io/polibo-studio`, and not the
`*.pages.github.io` address that may appear in the Pages settings.

Press **Save All Changes**. Namecheap says records normally take about 30 minutes.

## 5. Finish verification, then set the domain

1. Back on **github.com/organizations/FlierEvents/settings/pages**, select
   **Continue verifying**, then **Verify**. Leave the TXT record in DNS afterwards:
   removing it un-verifies the domain.
2. In the repository, **Settings > Pages > Custom domain**, type `polibostudio.com` and
   **Save** if it is not already there. The *DNS check unsuccessful* message turns into a
   green tick once the records above have spread. Minutes usually, up to 24 hours.

## 6. HTTPS

There is no certificate to buy and nothing to install. Once GitHub's DNS check passes, it
requests a free Let's Encrypt certificate for the domain on its own.

- The **Enforce HTTPS** box under Settings > Pages stays greyed out until that certificate
  has been issued. That can take up to 24 hours after the check goes green, so a greyed box
  is usually waiting rather than broken.
- Tick it as soon as it is available. The site needs HTTPS for three things that silently
  fail without it: installing the site as an app, working offline, and Sound Art's use of
  the microphone.
- Nothing has to be done for `www`. With both the apex and `www` set up, GitHub redirects
  one to the other by itself and covers both with the certificate.
- Checked and clear: this domain has **no CAA record**, so nothing is standing in the way
  of Let's Encrypt issuing for it.

## Checking it yourself

From a terminal, at any point:

```
dig +short A polibostudio.com
dig +short AAAA polibostudio.com
dig +short CNAME www.polibostudio.com
dig +short TXT _github-pages-challenge-FlierEvents.polibostudio.com
```

What you want to see, once everything has spread:

- the four `185.199.*` addresses, and **not** `192.64.119.225`
- the four `2606:50c0:800*::153` addresses
- `flierevents.github.io.`
- one quoted value, the one GitHub showed you

Then:

```
curl -sSI https://polibostudio.com | head -3
```

A `200` with no certificate warning means HTTPS is live.

## If it still will not go green

| What you see | Most likely cause |
|---|---|
| Check fails, `dig` still shows `192.64.119.225` | The URL Redirect Record on `@` is still there, or it has not been 30 minutes yet |
| Check fails, `dig` shows nothing at all for `@` | The A records were saved with a host other than `@` |
| Verification never completes | The TXT host has the domain typed into it twice. It must end at `FlierEvents` |
| Green tick, but Enforce HTTPS stays greyed out | The certificate has not been issued yet. Wait, up to 24 hours. If it is still greyed after that, remove the custom domain, save, re-add it and save again, which asks GitHub for a new certificate |
| `www` does not work | The CNAME value has the repository name on the end, or points at a `*.pages.github.io` address |
| Site loads but every link is broken | Unrelated to DNS. The build uses relative links, so check the Actions run went green |

## Afterwards

- Turn on **automatic renewal** for the domain in Namecheap. An expired domain takes the
  site and, later, the app's privacy page down with it.
- `public/privacy.html` still has `[COMPANY NAME]`, `[DATE]` and `[EMAIL]` in it, and the
  build leaves the file out rather than publish a page with gaps. The phone app links to
  that page, so it has to be filled in and pushed before submitting to Apple.
