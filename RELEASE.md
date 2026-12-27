# Release checklist

Work from top to bottom. Parts 1 and 2 involve waiting for other people, so start them first; part 3 can be done today. Tick a box by putting an `x` in it: `[x]`.

At any time, `cd mobile && npm run ready` looks at your computer and this folder and says what is still missing.

*Checked in December 2026. This is a list of facts and steps, not legal or tax advice. The points marked **Ask** are worth an hour with a lawyer or accountant in New Jersey.*

## 1. The company

Do this before the first release. The App Store shows the seller's name, and with a personal account that is your own name.

- [ ] **Decide: a new LLC, or the one you already have?** Either works.

| | A new LLC | Your existing LLC |
|---|---|---|
| Seller name in the App Store | Polibo Studio LLC | The old company's legal name. Apple does not take trade names |
| If one business is sued or owes money | The other is normally kept apart | Both are exposed |
| State cost | $100 now, $75 a year | $50 for the trade name, every 5 years |
| Paperwork | Its own EIN, bank account, D-U-N-S number and books | What you have already |
| Selling the app one day | Simple: sell the company | The app has to be taken out first |

**With a new LLC in New Jersey** (state office: Division of Revenue and Enterprise Services, [current fees](https://www.nj.gov/treasury/revenue/fees.shtml)):

- [ ] **Check the name:** the [state's name search](https://www.njportal.com/DOR/BusinessNameSearch), and the [trademark register](https://tmsearch.uspto.gov) for Polibo and names that sound like it. Only a quick web search has been done so far. **Ask** if something close turns up.
- [ ] **Registered agent:** a street address in New Jersey, no post box. It can be you, but the address becomes public.
- [ ] **File the Certificate of Formation** [online](https://www.njportal.com/DOR/BusinessFormation): **$100** (it was $125 until July 2026). Keep the approved copy and the 10-digit entity ID.
- [ ] **Register for state taxes with form NJ-REG:** free, **within 60 days** of forming. This is a separate step and easy to miss. It gives you the Business Registration Certificate.
- [ ] **Every year: the annual report, $75,** due on the last day of the month in which the LLC was formed. The month will probably differ from your other company's, so add it to the calendar.

**With your existing LLC:**

- [ ] **Register "Polibo Studio" as an alternate name** (form C-150G, [online](https://www.njportal.com/DOR/BusinessAmendments)): **$50**, good for five years. Do it *before* using the name; there is a $50 penalty for each earlier year of use. It does not give you ownership of the name, so do the trademark search above too.
- [ ] Check that the company is in good standing, and that its operating agreement and insurance allow this kind of business. Then skip the EIN and the bank account below, and use the D-U-N-S number it may already have.

**Either way:**

- [ ] **Sign an operating agreement,** even as the only owner. It says who owns and runs the company.
- [ ] **Get an EIN,** the company's tax number, [from the IRS](https://www.irs.gov/ein). It is free and takes minutes. Do it after the state has approved the LLC. Anyone charging for it is a middleman.
- [ ] **Open a bank account in the company's name.** Keep company and private money apart from the first day; mixing them weakens the protection an LLC gives.
- [ ] **Hand the project over to the company:** a short signed paper giving it the app, the name, the artwork and the polibostudio.com domain. **Ask** about the code: much of it was written with AI, and US copyright covers only what a person created.
- [ ] **Local licenses:** New Jersey has no general business license, but ask your town about its own registration and the rules for a business at home.
- [ ] **Federal ownership report (BOI): nothing to do** for a company formed in the US. [FinCEN ended it](https://www.fincen.gov/boi) in August 2026. Ignore letters asking for a fee.
- [ ] **Put the yearly dates in a calendar:** the New Jersey annual report, tax returns, estimated taxes each quarter, and the renewals of the domain and the Apple membership.
- [ ] **Ask an accountant** how the income is taxed. A one-owner LLC is normally taxed on the owner's own federal and New Jersey returns. With more than two owners, New Jersey also charges the company $150 per owner each year (form NJ-1065).

## 2. The accounts

- [ ] **D-U-N-S number** for the LLC that will sell the app, free through [Apple's page](https://developer.apple.com/support/D-U-N-S/). Allow about 5 business days. The name and address must match the state papers letter for letter.
- [ ] **Apple: ask to change your account from Individual to Organization** ([how](https://developer.apple.com/support/account/roles/)). Developers report that this can take weeks, so ask as soon as you have the D-U-N-S number.
- [ ] **Apple: sign the Paid Apps Agreement** in App Store Connect > Business, and fill in the bank and tax forms, as the company. Until it says *Active*, nothing can be sold and the test store returns no products.
- [ ] **Apple: join the [Small Business Program](https://developer.apple.com/app-store/small-business-program/).** Apple then takes 15% instead of 30%, for under $1 million a year. It is not automatic.
- [ ] **Google: open a Play Console account as an organization** ($25 once). A new *personal* account must first [run a test with 12 people for 14 days](https://support.google.com/googleplay/android-developer/answer/14151465). Google also shows a seller's address to the public, so use the company's.
- [ ] **Google: set up the payments profile** with the company's bank account.
- [ ] **EU:** both stores ask whether you are a *trader*. A company selling something is one, and its address, phone and email are shown to buyers in the EU. If you do not want that, leave the EU out at first.
- [ ] **Expo:** you have an account. An organization in it lets the company own the project.
- [ ] **GitHub:** decide whether the code is public. GitHub Pages from a private repository needs a paid plan.
- [ ] **Turn on two-step sign-in everywhere** and keep the recovery codes somewhere safe.

## 3. On your own computer

You need [Node](https://nodejs.org) (the LTS version). For iPhone you also need a Mac with Xcode, and for Android, Android Studio.

- [ ] Unpack the project and open a terminal in it. Then:

```
npm ci
npm test
cd mobile
npm ci
npm run ready
```

- [ ] **See the whole purchase without any account.** In this mode the store is a pretend one and the limit is 3 pictures instead of 30:

```
EXPO_PUBLIC_PRETEND_STORE=1 npm run ios
EXPO_PUBLIC_PRETEND_STORE=1 npm run android
```

  Only development builds can do this. On Windows, type `set EXPO_PUBLIC_PRETEND_STORE=1` first and `npm run android` on the next line.

- [ ] **Then with Apple's real purchase window, still without an account.** Run `npm run ios` once so that the `ios` folder exists. Open the `.xcworkspace` in it with Xcode. Drag `mobile/store/Polibo.storekit` into the project, then choose Product > Scheme > Edit Scheme > Run > Options > StoreKit Configuration > Polibo, and press Run in Xcode. In Debug > StoreKit you can refund, delay, refuse or expire the subscription.
- [ ] Put the project on GitHub (`git init`, commit, push). EAS also needs git to know which files to send.
- [ ] `npm install -g eas-cli`, then in `mobile`: `eas login` and `eas init`. This writes the project's ID into `app.json`.

## 4. The thing for sale

One subscription, **Polibo Studio Pro, $12 a month**: unlimited new pictures, and recording clips. Without it, 30 new pictures a month and no clips.

- [ ] **Set the price to $12.00 in both stores.** The one in `Polibo.storekit` is only for testing: the app always shows the price that the store gives it. At 15%, $12.00 leaves you $10.20 a month before tax.
- [ ] **App Store Connect:** create the app with bundle ID `com.polibostudio.app`. Under Subscriptions add a group *Polibo Studio Pro* and in it an **auto-renewable subscription** of **1 month** with exactly this product ID:

```
com.polibostudio.app.pro.monthly
```

  Add a name, a description, the price and a screenshot of the offer.
- [ ] **Play Console:** create the app, upload one build to *Internal testing*, then add a **subscription** with the same ID, and in it one **auto-renewing base plan** of 1 month at $12.00. Activate the base plan.
- [ ] Both stores: a product ID can never be reused, even after deleting it. Copy it, do not type it.
- [ ] **Do not choose the Kids Category** (Apple) or an audience under 13 (Google) without advice. Both bring extra rules, including a check for a grown-up before buying. **Ask** whether the app counts as made for children under US law (COPPA). Collecting nothing helps a great deal.

## 5. The legal pages

- [ ] **Privacy:** `public/privacy.html` is a draft of what the app really does. Put in the company's name and an email address, read it closely, and change it if the app changes. It goes online with the website, and the app links to it.
- [ ] **Terms:** Apple's [standard agreement](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/) applies if you give none, and is enough for most small apps. With a subscription, Apple wants links to the terms and the privacy page both in the app (they are on the offer) and in the listing (they are in the description).
- [ ] **A support page or email** that you read. Both stores require one.
- [ ] **Licenses of others:** `npm run licenses` collects them into `public/licenses.txt`. The app links to that too.
- [ ] **Texas, and soon others.** A Texas law in force since June 2026 puts duties on developers of any app offered there: age ratings for the app *and* the purchase, and using the age group that the store passes on. California and Alabama have laws dated January 2027, Utah May 2027 and Louisiana July 2027; court cases are running. **The app does not ask for the age group yet.** It treats everyone alike and the stores handle parents' consent. **Ask** whether that is enough, and read [Apple's notes](https://developer.apple.com/news/) before release.
- [ ] **Words in the listing:** no names of other paint programs, in the text, the keywords or the screenshots.
- [ ] **Sales tax:** Apple and Google collect and pay it for in-app purchases in the US and most countries. It would be your job if you ever sold on the website.

## The website

It needs neither the company nor the stores, so it can go online first. The phone app links to its privacy page, so it must be online before you send the app in.

- [x] Put the project on GitHub and turn on Pages (NEXT-STEPS.md, steps 1 and 2).
- [x] Verify polibostudio.com and point its DNS at GitHub (DOMAIN.md).
- [x] Set the custom domain under Settings > Pages and turn on Enforce HTTPS (DOMAIN.md).
- [ ] Open it on a phone, paint, install it, then open it in airplane mode.
- [ ] Send yourself the link in a message and look at the preview picture.
- [x] Fill in the privacy page and push it.
- [x] Open polibostudio.com/privacy.html.
- [ ] Turn on automatic renewal for the domain.

## 6. Test on real devices

- [ ] `npm run check` (in `mobile`), then `eas build --profile preview --platform all`. Build and submit steps: STORE.md.
- [ ] iPhone: a *Sandbox* account from App Store Connect. Android: add your address under Play Console > License testing. Then nobody is charged.

Go through this on at least one iPhone, one iPad and one Android phone:

- [ ] Paint, explode, freeze, go back to the pictures, open it again.
- [ ] Turn on airplane mode, open the app and paint. The offer says that the store cannot be reached, and nothing else breaks.
- [ ] Start a call or switch apps while painting. The picture is still there.
- [ ] Tap Record without Pro. The offer opens. Subscribe: the row says "Pro is on" at once and after closing the app, and Record works.
- [ ] **Let it end.** Cancel with **Manage**, wait until the test month is over (up to a day in TestFlight, which renews once a day) and go back to the app: the count is back and Record asks for Pro again.
- [ ] Cancel a purchase. No error appears.
- [ ] Android: pay with the *slow test card*. It says "Waiting for approval" and unlocks by itself later.
- [ ] Delete the app, install it again, tap **Get Pro > Restore purchase**.
- [ ] VoiceOver or TalkBack can read and use the gallery and the offer. Largest text size: nothing is cut off.
- [ ] Listen with and without headphones.

## 7. Send it

- [ ] Listing: name, subtitle, description, keywords, icon, screenshots for phone and tablet. The stores say which sizes.
- [ ] Say in the description that there is a purchase: "Free for 30 new pictures a month. Pro, $12 a month, saves as many as you like and records clips. It renews until you cancel."
- [ ] Privacy answers: *no data collected* on both stores. True as the app stands; adding statistics, ads or crash reports changes it.
- [ ] Age rating questions, for the app and for the purchase.
- [ ] `eas build --profile production --platform all`, `eas submit --platform ios`, `eas submit --platform android`.
- [ ] **Apple: add the purchase to the same submission as the app.** The first one [must go together with a version](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase).
- [ ] Notes for the reviewer. Something like:

> Polibo Studio works offline and needs no account. The gallery, saving, sharing and purchases are native. To see the subscription, tap "Get Pro" on the first screen, or Record in the painter. "Restore purchase" is on the same page. The free version allows 30 new pictures per calendar month and no clips.

- [ ] If Apple refuses it as "a website in a frame" (guideline 4.2): answer politely with what is native and that it works offline. If that fails, more native parts are needed.
- [ ] Release by hand, not automatically, and in stages on Android.

## 8. Afterwards

- [ ] Buy it yourself once with a real card.
- [ ] Look at reviews, crashes and refunds in the first week.
- [ ] Keep every store statement and receipt for the tax return.
- [ ] A week before each update: parts 6 and 7 again, and raise `version` in `mobile/app.json`.
