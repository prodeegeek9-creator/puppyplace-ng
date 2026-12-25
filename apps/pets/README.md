# PuppyPlace Pets (Android and iOS app)

The pets section of puppyplace.ng as a phone app, built with Expo (React Native).
One codebase makes both the Android and the iPhone app.

It uses the website's own API (`worker.js`). There is no separate backend or
database: listings, accounts, messages and photos are the same as on the site.

## What's in it

| Tab / screen | What it does | Site API |
|---|---|---|
| **Home** | A native copy of puppyplace.ng/pets.html as it looks on a phone: dark nav (logo, search, saved, messages), hero with search and trust row, the listings (type pills, filters, sort, grid/list cards with hearts), the buying and selling text, browse links, questions and footer with the social links. Same fonts (Plus Jakarta Sans, Nunito), colours, icons and filter rules as `templates/pets.html`, `pet-cards.js` and `pp-socials.js`; keep them in step when the page changes | `GET /api/pets`, `GET /api/pets-page` (new) |
| **Pets** | The same listings on their own, with the search always on screen | `GET /api/pets` |
| **Sell** | Photos (gallery or camera, up to 6), type, breed, sale or adoption, price, age, location, description, health. Saved **pending** until approved in Admin → Pets, as with the WhatsApp assistant | `POST /api/me/listing` (new) |
| **Community** | Threads by topic (pet care, breeds, lost & found, show off) with photos, comments, answers and likes; new post; report, block and delete; an Activity screen behind the bell, with a badge for what is new; the rules, asked once before the first post. Says "opening soon" until the site has it. See `docs/community.md` | `/api/community/*` (new) |
| **Account** | WhatsApp sign in, my listings with status and views, mark sold, my posts, blocked people, community rules, log out | `/api/auth/*`, `GET /api/me` |
| **Pet page** | Photos, price, details, description, share. **WhatsApp** opens a chat with the seller; **Message** writes to them in the app. On your own listing: mark as sold / available | `GET /api/contact`, `POST /api/me/sold` |
| **Messages** | The icon at the top right of every tab, with how many conversations have something new. Conversations as buyer or seller, reply, report. Updates every 20 seconds while open | `/api/dm/*` |

The tabs are the first five: Home, Pets, Sell, Community, Account. The bar looks
like the site's own on phones (`pp-account.js`), with the raised Sell button.

Sign in is the website's: a WhatsApp number and a 6-digit code. The app keeps
the session token in the phone's secure storage (Keychain / Keystore) and sends
it as `Authorization: Bearer …`.

Changing price, photos or details of a listing still happens in **My listings**
on the website (the Account tab links there).

## Server changes this app needs (in `worker.js`)

Deploy the site before releasing the app.

- `POST /api/auth/verify` with `"app": true` also returns the session `token`.
- Every signed-in route accepts that token in an `Authorization: Bearer u1.…`
  header as well as the `pp_s` cookie.
- `GET /api/pets-page`: the words and links of `/pets.html` below the listings (and the hero title), as data, so the app's home matches the page.
- `/api/community/*`: the Community tab, with its queue in Admin → Community.
  Needs `supabase/community.sql`, run once (`docs/community.md`).
- `POST /api/me/listing`: a signed-in seller lists a pet (same fields as
  `/api/seller-listings`; photos as `data:` URIs). Pending until approved, owned
  by the account's number, at most 5 a day per account. The admin alert
  (`SELLER_ALERT_WEBHOOK`) fires as for the WhatsApp assistant.

## Run it on your phone (development)

```bash
cd apps/pets
npm install
npx expo start
```

The app uses `expo-secure-store`, `expo-image-picker` and
`expo-image-manipulator` (photos are made small before they are sent), which
Expo Go includes, so you can scan the QR code with **Expo Go** (Android) or the Camera
app (iPhone). It talks to the live puppyplace.ng.

Checks: `npm run typecheck`.

## Build and publish

Builds run on Expo's servers (EAS), so no Mac is needed for the iPhone app.

1. Create a free account at expo.dev, then `npx eas-cli@latest login`.
2. `npx eas-cli@latest init` links the project (it adds the project id to `app.json`).
3. Test build to install directly on an Android phone:
   `npx eas-cli@latest build --platform android --profile preview` (gives an APK link).
4. Store builds: `npx eas-cli@latest build --platform all --profile production`.
5. Submit: `npx eas-cli@latest submit --platform android` and `--platform ios`.

You need:

- **Google Play**: a Play Console developer account (one-time $25). The first
  upload of the `.aab` may have to be done by hand in Play Console; after that
  `eas submit` works with a service-account key.
- **Apple App Store**: an Apple Developer Program membership ($99 a year). EAS
  creates the certificates; `eas submit` uploads to App Store Connect / TestFlight.
- For both stores: a privacy policy link (`https://puppyplace.ng/privacy.html`),
  screenshots and a short description.

Still to do before submitting:

- **Deleting an account**: both stores want it inside the app, and Google also
  wants a web page for it. The person's posts and photos have to go too. The site
  has no delete route yet.
- **Terms and Privacy**: the pages don't mention the community yet.
- **Blocking in Messages**: a chat can be reported, but the person can't be
  blocked as in the community. Apple asks for both where people write to each
  other.

App ids: `ng.puppyplace.pets` (Android package and iOS bundle id). Change them
in `app.json` before the first store build if you want different ones. They
can't be changed after publishing.

## Icons

Everything in `assets/images/` comes from the real logo, the site's icon file in
Supabase storage (`SITE_ICON` in `worker.js`), on white: `icon.png` (1024×1024,
no transparency, as Apple wants), `android-icon-foreground.png` and
`android-icon-monochrome.png` (inside the middle 66%, which every Android shape
shows), `splash-icon.png` (on white, set in `app.json`), `favicon.png`, and
`logo-round.png`, the circle on the team's community posts (the same file as
`images/logo-round.png` on the website). If the logo changes, change them all.
