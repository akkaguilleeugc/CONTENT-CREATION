# Music (Spotify)

KROOPY → **Music**: one Spotify playlist per moment (Study, Workout, Create, Chill, or your own modes).
Tap ▶ on a mode and it plays in a small player that stays on every page. A workout (Gym) or the focus timer
can start its mode by itself, never while recording. KROO routines have a «Music» step (play a mode / pause).

## Modes: a timer and a playlist

Each mode has a playlist and what starts with it (set in the mode's editor):

| When the mode starts | What happens |
|---|---|
| Focus timer | A focus timer of the mode's length (15–120 min, 50 by default) that counts as an activity (learning, editing…). Its minutes are logged in Trackers when the mode ends. |
| Gym workout | A workout starts in Gym. You finish it there (with your sets); ending the mode only pauses the music. |
| Music only | Just the playlist. |

**Start** (on the mode's card) or KROO switches the mode on: its timer, then its music. Starting another mode
stops the previous mode's timer (its minutes are logged); an open workout stays for you to finish in Gym. **End** stops the timer and pauses the music. A mode
that counts as *recording* never plays music (it would end up in the video). The card, the player and
KROO's island show how long the mode has been on.

### With KROO (voice)

| Say | Does |
|---|---|
| «KROO, modo estudio» / «KROO, study mode» / «activa el modo estudio» | Switches Study on (timer + playlist) |
| «KROO, modo estudio 25 minutos» / «… media hora» / «… for 45 minutes» | The same, with another length (5–240 min) |
| «KROO, termina el modo» / «stop the mode» | Ends the mode that is on |
| «KROO, para el modo entreno» / «end study mode» | Ends that mode |
| Your own phrases («hora de estudiar») | Set in the mode's editor, comma separated (up to 4) |

KROO's routines go first: if a phrase already starts a routine (for example «modo grabación»), the
routine runs. The mode editor warns when a phrase is taken by a routine or another mode.

## Two ways to play

| | Spotify player in KROOPY (default) | Full control (Spotify Premium) |
|---|---|---|
| Who | Everyone, no setup | Up to 5 Spotify accounts you allow |
| Play / pause / position | From KROOPY | From KROOPY |
| Next / previous / volume | In Spotify's own player (inside the KROOPY player) | From KROOPY |
| Whole songs | If signed in to Spotify in that browser; otherwise 30-second previews | Yes (plays in the Spotify app) |
| Screen off (phone) | Stops | Keeps playing (it's the Spotify app) |

The Spotify player is Spotify's official embed (iFrame API). Full control uses the Spotify Web API from the
browser with PKCE sign-in (no client secret anywhere). KROOPY doesn't use Spotify's Web Playback SDK.

**Lyrics**: not shown in KROOPY. Spotify's Developer Policy doesn't allow syncing its streams with lyrics
from other services, and lyrics are copyrighted. Spotify shows them in its app (song playing → Lyrics).

## Turning on full control

Spotify only lets apps in "development mode" serve 5 accounts, and the app's owner needs Premium.

1. developer.spotify.com → Dashboard → **Create app** (free). Name: KROOPY. API: **Web API**.
2. Redirect URI: `https://kroopy.es/music` (add `http://127.0.0.1:8888/music` too for local tests).
3. App → **User Management**: add the Spotify email of each person (5 at most).
4. Netlify → Site configuration → Environment variables:
   - `SPOTIFY_CLIENT_ID` = the app's Client ID (a public id, not a secret).
   - `SPOTIFY_USERS` = KROOPY account emails allowed (optional; owners in `KROOPY_ADMIN_EMAILS` always are).
5. Redeploy. In KROOPY → Music, those accounts see «Full control with Spotify Premium» → Connect Spotify.

Without `SPOTIFY_CLIENT_ID`, the panel never shows and everything else works as before.

## Where the code is

- `src/lib/spotifyLink.ts`: reads any Spotify link (also `spotify.link` short links via the server).
- `src/lib/music.ts`: modes (synced in settings), the player state, cues (workout, focus timer).
- `src/lib/modes.ts`: switching a mode on and off (timer + music); `src/features/kroo/routines.ts`
  (`matchModeCommand`): what KROO understands.
- `src/features/music/`: the player (`Dock.tsx`), Spotify's embed (`embed.ts`), full control (`remote.ts`).
- `netlify/functions/music.mts`: `/api/music/meta` (name and cover through Spotify oEmbed) and `/api/music/config`.
