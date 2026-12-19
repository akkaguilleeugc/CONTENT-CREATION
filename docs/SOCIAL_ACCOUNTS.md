# Connected accounts: Instagram, YouTube and TikTok

KROOPY can import the real numbers of a creator's posts (views, likes, comments, shares, saves, reach) and
their follower count every day, so Analytics and Kroo work with real data. Access is **read-only**: KROOPY
never posts, comments or reads messages.

Each network needs a developer app created by the owner of the site. Creating them is free; each network
reviews the app before people other than you (and your testers) can connect. Until a network is set up,
Settings → Connected accounts shows it as «Not set up yet» and nothing else changes.

**Keys go only in Netlify** → Project configuration → Environment variables (scope: Functions). Never in the
repository, never in a `VITE_` variable (those reach the browser), never in a chat.

| Network | Environment variables | Redirect URI to register |
|---|---|---|
| Instagram | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` (+ `INSTAGRAM_CONFIG_ID` with Unified login) | `https://kroopy.es/api/social/instagram/callback` |
| YouTube | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `https://kroopy.es/api/social/youtube/callback` |
| TikTok | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | `https://kroopy.es/api/social/tiktok/callback` |

The redirect URI is always `<site address>/api/social/<network>/callback`. To try it on a branch preview, also
register that preview's address (branch previews keep their own, separate connections).

## Instagram (Meta)

Meta apps created **since late October 2026** only offer **«API setup with Unified login»** (the dashboard says
«API setup with Instagram login is not available for newer apps»). KROOPY supports both; it uses Unified login
whenever `INSTAGRAM_CONFIG_ID` is set.

### Unified login (new apps)

1. [developers.facebook.com](https://developers.facebook.com) → My Apps → Create app → use case
   **«Manage messaging & content on Instagram»** (no business portfolio needed).
2. Use cases → Customize → **API setup with Unified login** → *Create new configuration*:
   access token **System-user access token** (each person who connects gets one for their own account; it
   doesn't expire), asset **Instagram account**, permissions **`instagram_basic`** and, if it's offered,
   **`instagram_manage_insights`** (views, reach, saves and shares; without it KROOPY still imports likes and
   comments). Nothing else is needed: KROOPY never posts or reads messages.
3. On the same page, **Redirect URL** → register `https://kroopy.es/api/social/instagram/callback` → Save. If
   the app also shows *Facebook Login for Business → Settings → Valid OAuth Redirect URIs*, add it there too.
4. Netlify: `INSTAGRAM_CONFIG_ID` = the configuration ID; `INSTAGRAM_APP_ID` and `INSTAGRAM_APP_SECRET` = the
   **App ID** and **App secret** from App settings → Basic.
5. App settings → Basic: Privacy Policy URL `https://kroopy.es/privacy`, Terms `https://kroopy.es/terms`, data
   deletion instructions `https://kroopy.es/privacy`, category and icon (`public/icons/icon-512.png`).
6. While the app is in development only people with a role in it (App roles → Roles) can connect; for everyone,
   App Review for the permissions above.

How it connects: Meta's dialog (`facebook.com/<version>/dialog/oauth` with `config_id`) → token from
`graph.facebook.com/<version>/oauth/access_token` → the shared Instagram account from
`me/assigned_instagram_accounts` (or, with user tokens, the Instagram account linked to the person's Facebook
Pages) → profile, media and insights from `graph.facebook.com/<version>/<instagram-account-id>`.
This method is new and Meta's documentation of it is thin: if a connection fails, the reason is in the
Functions log (`[kroopy-social] callback instagram …`).

### Instagram login (apps created before late October 2026)

1. Use case **«Manage messaging & content on Instagram»** → product **Instagram API with Instagram Login**.
2. API setup with Instagram login → *Set up Instagram business login* → add the redirect URI above.
3. Permissions used: `instagram_business_basic` and `instagram_business_manage_insights` (nothing else).
4. Copy the **Instagram app ID** and **Instagram app secret** (not the Facebook app ones) into Netlify; leave
   `INSTAGRAM_CONFIG_ID` unset.
5. App settings → Basic as in step 5 above.
6. While the app is in development only accounts added as **Instagram testers** (App roles) can connect.
   For everyone: App Review → request **Advanced Access** for both permissions, with a screen recording of
   Settings → Connected accounts → Connect → the imported posts in Analytics.

Only **professional** Instagram accounts (Creator or Business) can be connected — that's Instagram's rule.
Optional: `INSTAGRAM_GRAPH_VERSION` (default `v24.0`).

## YouTube (Google Cloud)

1. [console.cloud.google.com](https://console.cloud.google.com) → new project «KROOPY».
2. APIs & Services → Library → enable **YouTube Data API v3** and **YouTube Analytics API**.
3. OAuth consent screen (Google Auth Platform) → External → app name KROOPY, support email, logo, home page
   `https://kroopy.es`, privacy `https://kroopy.es/privacy`, terms `https://kroopy.es/terms`, authorised domain
   `kroopy.es`. Scopes: `youtube.readonly` and `yt-analytics.readonly`.
4. Credentials → Create OAuth client ID → *Web application* → Authorised redirect URI (table above).
   Copy the client ID and secret into Netlify.
5. In **Testing** mode only the test users you add can connect, and Google expires their connection after
   7 days (they reconnect). To open it to everyone: *Publish app* → Google verifies it (these are sensitive
   scopes; they ask for a demo video and the privacy policy). No cost, but it takes days to weeks.

The API quota (10,000 units a day by default) covers the daily import of hundreds of channels; it's free.

## TikTok

1. [developers.tiktok.com](https://developers.tiktok.com) → Manage apps → Connect an app.
2. Add products **Login Kit** and the scopes `user.info.basic`, `user.info.profile`, `user.info.stats`,
   `video.list`. Platform: Web, with the redirect URI above.
3. Fill in the app details (icon, description, Terms `https://kroopy.es/terms`, Privacy `https://kroopy.es/privacy`)
   and submit for review — until it's approved, only the accounts added in *Sandbox* can connect.
4. Copy the **Client key** and **Client secret** into Netlify.

## How it works (for reference)

- `netlify/functions/social.mts` — connect / callback / sync / disconnect. The sign-in `state` is signed and
  expires in 15 minutes; tokens are stored encrypted (AES-256-GCM, key derived from the site secret) in the
  `kroopy-social` store.
- `netlify/functions/social-cron.mts` — runs every hour and imports the accounts not updated for 20 hours,
  so every account is refreshed about once a day.
- Imported posts become Analytics records with `source = instagram | youtube | tiktok` (shown with an «Auto»
  badge). The person can still link them to a video and set a category; deleting one keeps it deleted.
- Free: 1 account per network and the last 90 days. Pro: 3 per network and the full history.
- Kroo reads them with `get_stats` (posts) and `get_accounts` (followers and growth).
- Disconnecting deletes the tokens immediately; deleting the KROOPY account deletes every connection.
