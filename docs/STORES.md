# KROOPY in Google Play and the App Store

KROOPY already installs from the browser as an app (PWA) on Android, iPhone and computers — free, today.
Being in the stores adds discovery and trust. Both require a developer account in the owner's name.
**Nothing here has been bought or created: each step with a cost needs the owner's decision first.**

| | Google Play | App Store |
|---|---|---|
| Developer account | 25 USD, once | 99 USD a year |
| What gets published | The PWA in a Trusted Web Activity (TWA) — same app, same updates | The PWA in a native shell (Capacitor) |
| Updates | Automatic: every deploy of kroopy.es updates the app | Web content updates automatically; new native builds go through review |
| Extra requirement | New personal accounts: a closed test with 12 testers for 14 days before going public | A Mac with Xcode; review of every build |

## Google Play (Trusted Web Activity)

1. Create the developer account at [play.google.com/console](https://play.google.com/console) (25 USD, identity check).
2. Generate the Android project from the live site with **PWABuilder** ([pwabuilder.com](https://www.pwabuilder.com),
   enter `https://kroopy.es` → Package for stores → Android) or **Bubblewrap**
   (`npx @bubblewrap/cli init --manifest https://kroopy.es/manifest.webmanifest`). Package id: `es.kroopy.app`.
3. Keep the signing key safe and **outside the repository** (a password manager or offline drive). Use Play App
   Signing so Google keeps the release key.
4. Prove the site and the app belong together: Play Console → Setup → App signing → copy the SHA-256 fingerprint
   and publish `public/.well-known/assetlinks.json`:

   ```json
   [{ "relation": ["delegate_permission/common.handle_all_urls"],
      "target": { "namespace": "android_app", "package_name": "es.kroopy.app",
                  "sha256_cert_fingerprints": ["<SHA-256 from Play Console>"] } }]
   ```

   (Without it the app still opens, but with a browser bar on top.)
5. Store listing: name KROOPY, short description «Plan, script and grow your videos with Kroo», category
   Productivity, the screenshots in `public/icons/screenshot-*.jpg` (add 4–8 phone screenshots), icon 512 px,
   feature graphic 1024×500, privacy policy `https://kroopy.es/privacy`.
6. Data safety form — see the table below. Account deletion URL: `https://kroopy.es/account`
   (Account & sync → Delete account).
7. Closed testing with 12+ testers for 14 days, then production.

## App Store

See [APP_STORE.md](APP_STORE.md) (Capacitor, listing, review notes). The privacy answers changed with the
new features — use the table below.

## Privacy answers (both stores)

No tracking, no ads, no data sold. Everything optional is off until the person turns it on.

| Data | When | Linked to the person | Purpose |
|---|---|---|---|
| Email address | With an account | Yes | Sign-in, sync |
| User content (ideas, videos, tasks, files, statistics) | With an account | Yes | Sync between devices |
| User ID | With an account | Yes | App functionality |
| Audio (voice ideas) | Only when recording a voice idea while signed in; sent to OpenAI to transcribe, not stored by KROOPY | No | App functionality |
| Social account data (profile, followers, post statistics) | Only if the person connects Instagram/YouTube/TikTok | Yes | App functionality (Analytics, Kroo) |
| Product interaction (anonymous counts) | Only if the person allows usage statistics | No | Analytics (improving the app) |
| Feedback text | Only if the person sends it | No | Improving the app |

Not collected: location, contacts, health, financial info, browsing history, advertising data, crash logs.

## In-app purchases (later)

Pro is currently earned with invites (no payments). If paid Pro arrives: on Android and iOS, digital
subscriptions sold inside the app must use the store's billing (Google Play Billing / Apple In-App Purchase,
15–30 % fee); on the web, a payment provider such as Stripe. That's a separate decision for the owner.
