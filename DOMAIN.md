# polibostudio.com

The site's own address. The DNS is done and is not written out here: the records live in
Namecheap, and a second copy in a file only goes stale and starts lying. Read the live
answer instead, from the registrar's own nameservers rather than a cached one:

```
dig +norecurse @dns1.registrar-servers.com polibostudio.com A +short
dig +norecurse @dns1.registrar-servers.com www.polibostudio.com CNAME +short
```

## How it is put together

The apex answers on GitHub's four IPv4 and four IPv6 Pages addresses, and `www` is a CNAME
to the organization's `github.io` name. GitHub redirects one to the other by itself and
covers both with one certificate, so there is nothing to keep in step by hand.

The domain is verified to the organization with a TXT record, which stops anyone else
publishing on the name if this repository is ever deleted or Pages switched off while the
DNS still points at GitHub. **Leave that record alone: removing it un-verifies the domain.**

Two things that are not DNS and are easy to break:

- **The nameservers must stay Namecheap BasicDNS.** GitHub Pages is not a DNS provider and
  offers no nameservers, so there is nothing to put under **Custom DNS**. Switching would
  take every record out of service and break email forwarding with them.
- **Email forwarding is a separate section.** The `MX` records and the SPF `TXT` record sit
  under **Mail Settings > Email Forwarding**, marked *Locked by* Email Forwarding, not under
  Host Records. Nothing about the website touches them.

## HTTPS

There is no certificate to buy and nothing to install or renew. With the custom domain set
on the repository, GitHub requests a free Let's Encrypt certificate and renews it itself. Do
not buy Namecheap's SSL Certificates product.

**Enforce HTTPS** under **Settings > Pages** stays greyed out until that certificate has been
issued, which can take up to 24 hours after GitHub's DNS check goes green. Tick it as soon as
it is available. The site needs HTTPS for three things that fail silently without it:
installing the site as an app, working offline, and Sound Art's use of the microphone.

`app.polibostudio.com`, in `mobile/src/Painter.js`, is deliberately not a real address.
Nothing is fetched from it. It only gives the phone app's WebView a fixed origin so the
system will remember its settings and allow the microphone. It needs no DNS record and
should not be given one.

## If it stops working

| What you see | Most likely cause |
|---|---|
| "Site not found · GitHub Pages" | The **Custom domain** field under Settings > Pages is empty. DNS can be perfect and the domain still 404s until GitHub knows which site answers for it |
| Certificate warning | The certificate has not been issued yet. If it persists, clear the custom domain, save, re-add it and save again, which asks for a new one |
| The whole domain stops resolving | Check the domain has not expired, then that the nameservers are still BasicDNS |
| `www` fails but the apex works | The CNAME value has a repository name on the end, or points at a `*.pages.github.io` address |
| Site loads but every link is broken | Not DNS. The build uses relative links, so check the Actions run went green |

Turn on **automatic renewal** in Namecheap. An expired domain takes the site and the app's
privacy page down with it.
