# Raju Rani Mantri – The Royal Game

**[Public landing page](https://kothakula-sagar.github.io/raju-rani/)** · **[Play the game](https://kothakula-sagar.github.io/raju-rani/royal/)**

A mobile-first Indian role-guessing chit game for four to seven players, with English and Telugu interfaces. Play online with friends (Google sign-in), offline against computer opponents, local pass-and-play, or guided practice.

## Rules

| Players | Chain — each holder searches for the next role |
|---|---|
| 4 | Raju → Rani → Mantri → Donga |
| 5 | Raju → Rani → Mantri → Police → Donga |
| 6 | Raju → Rani → Mantri → Senapathi → Police → Donga |
| 7 | Raju → Rani → Mantri → Senapathi → Vidushakudu → Police → Donga |

1. Pick a secret card. When everyone has picked, the Raju is revealed and must find Rani.
2. Correct guess: the target card is revealed and its holder searches next.
3. Wrong guess: the guesser and the accused swap cards; the accused now holds the guesser's role and searches.
4. The last hidden card is revealed automatically. The round scores are added to the running total. The highest total wins the match.

Role points: Raju 1000 · Rani 900 · Mantri 800 · Senapathi 700 · Vidushakudu 600 · Police 500 · Donga 0.

## Version 0.5.3 — shared Donga announcement

After every completed round, the final Donga is announced with their role card and player name for 2.2 seconds before the four-second scoreboard countdown. The owner-supplied `gogogogo.mp3` plays to all players with sound enabled. Correct/wrong and victory clips retain their personal targeting. Online rooms synchronize the reveal through a server-timed phase; refresh all clients before a match.

## Version 0.5.2 — personal outcome audio

Correct and wrong guess clips play only for the player who made the guess (the original finder ID, including after a role swap). Other players still see the same reveal animation. The victory clip plays only on winning players' devices, including tied winners. Computer/practice modes play outcome audio for the human player, and shared-device pass-and-play keeps audible feedback for every turn.

## Version 0.5.1 — custom outcome audio

Owner-supplied MP3 files are stored in `apps/web/src/assets/audio/` and bundled with the game for online and offline matches:
- `faahh.mp3` — wrong guess.
- `kumari21f.mp3` — correct guess.
- `akash-v.mp3` — final winner celebration on the results screen.
The other sound effects remain synthesized. The clips respect the in-game sound and volume settings, are precached for offline use, and fall back to the original tones if unavailable.

## Version 0.4 — room communication

- Room chat with live updates, last 80 messages, unread counter, sender names and timestamps.
- Group WebRTC audio call for the 4–7 player room. Join to listen; explicitly enable the microphone (echo cancellation) to talk. Incoming audio can be muted independently.
- Voice and chat controls stay available across lobby, rounds and results; closing the drawer does not end the call.
- Microphone tracks and peer connections stop when a player hangs up or exits the room. Audio is not recorded or stored by the game.
- **Required activation:** publish the updated [Firestore rules](firebase/firestore.rules) to project `raju-rani-police`. Deploying GitHub Pages alone does not change Firestore rules.
- Direct audio uses a public STUN server and does not include a TURN relay. Restrictive mobile networks, VPNs or corporate Wi-Fi can prevent connections. Use a TURN service for guaranteed relay coverage. Firebase Spark quotas still apply. Text messages are stored in Firestore and are not end-to-end encrypted.

## Version 0.3 — mobile and audio update

- Responsive, centered reveal cards, paired final-role outcomes, compact score tables and full-width controls.
- Original synthesized tap, reveal, swap/swipe, correct/incorrect and countdown sound effects; Settings includes mute and volume.
- Four-second automatic round transition; the online host or offline player can advance manually.
- Static, crawlable public landing page, canonical URL, metadata, social preview and project sitemap. Older room invite links continue to work.
- Atomic online round advancement to avoid duplicate deals when a manual action and timer fire together.

## Develop and build

```sh
cd apps/web
npm ci
npm test
npm run dev
npm run build
# Publish the build together with the root landing files:
cp -a dist/. ../../royal/
```

The Pages site serves the repository root on the main branch. The compiled game is in `royal/`. Keep the old hashed assets for clients still using the previous cached version. The static marketing page uses the role artwork exported from the game (`npx vite-node render-landing.tsx` from apps/web).

Tests: Vitest covers scoring, chain behavior and simulated online games. The mobile layout fixture under `apps/web/tests/ui-preview.html` can be checked with `tests/e2e/responsive.py` (install Python Playwright and Chromium, run Vite on port 8813, serve the repository root under /raju-rani/ on port 8812, or override FIXTURE_URL and LANDING_URL). Test fixtures are not included in the public game build.

## Five-minute online lobby lifetime (v0.5.0)

Each new room has five minutes from its Firestore server creation timestamp to start. All players see the countdown. At zero, the expiration screen replaces the lobby and its chat/call controls. Expired invite links open the same screen; create a new room to play. A finished game's host may choose Play Again to open a fresh five-minute lobby. Started games do not expire during play.

Publish the updated `firebase/firestore.rules` for server-authoritative enforcement (including rejecting old clients' attempts to join or start expired rooms). No Cloud Function or paid scheduler is required; expiration is logical and does not delete Firestore documents or chat history. Older rooms with only `createdAt` use that timestamp.

## Firebase setup and limitations

1. Enable Google authentication in Firebase and authorize `kothakula-sagar.github.io`.
2. Publish the rules from `firebase/firestore.rules` in Firestore.
3. Share a six-character room code or direct invitation link. The host starts when 4–7 players are online.

On the free plan the host device deals the cards and referees. The host can see the private deal in Firebase, so it is intended for trusted groups, not cheat-proof competitive play. If the host drops offline long enough, an eligible online player may take over. Keep your device active during play.

The `legacy/` directory preserves the older game. The current game engine lives in `packages/engine` and the frontend in `apps/web`.

## SEO

Submit `https://kothakula-sagar.github.io/raju-rani/sitemap.xml` to Google Search Console using a verified URL-prefix property. The project robots.txt is available in the repository path, but crawler-wide robots rules are controlled by the GitHub Pages origin root. The game is linked from the indexable landing page; live gameplay URLs are marked noindex to avoid indexing room invites.
