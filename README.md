# Raju Rani Mantri – The Royal Game

**Play:** https://kothakula-sagar.github.io/raju-rani/royal/

## Rules (chain game)
| Players | Chain — each one finds the next |
|---|---|
| 4 | Raju → Rani → Mantri → Donga |
| 5 | Raju → Rani → Mantri → Police → Donga |
| 6 | Raju → Rani → Mantri → Senapathi → Police → Donga |
| 7 | Raju → Rani → Mantri → Senapathi → Vidushakudu → Police → Donga |

- After everyone picks a card, the Raju is announced (3 seconds) and must find the Rani.
- Right guess: that card is revealed and its holder searches next.
- Wrong guess: the guesser and the accused **swap cards**; the accused now holds the guesser's card and searches.
- The last hidden card is revealed automatically. Everyone scores the card they hold:
  Raju 1000, Rani 900, Mantri 800, Senapathi 700, Vidushakudu 600, Police 500, Donga 0.

## Modes
- **Play with Friends (online):** sign in with Google (Gmail name + photo), create a room, share the 6-letter code / link / WhatsApp. The host starts when 4–7 players are in and all are online. Everyone sees picks and card flips live. Each game is saved to every player's history.
- **Play with Computer**, **Local Multiplayer** (pass-and-play), **Practice Mode** — offline.

## Firebase setup (free Spark plan)
1. Authentication → Sign-in method → enable **Google**.
2. Authentication → Settings → Authorized domains → add `kothakula-sagar.github.io`.
3. Firestore Database → Rules → paste `firebase/firestore.rules` → Publish.

On the free plan the host's phone deals the cards and referees. Players only ever receive their own card, but a host who opens the Firebase console could see the deal.
If the host goes offline for 40 seconds, the next online player takes over automatically.

## Develop
```
cd apps/web
npm install
npm run dev     # local dev server
npm test        # 26 engine tests + 7 simulated online games
npm run build   # production build in apps/web/dist → copy to royal/ to publish
```

---

# Raju Rani Mantri Police: Online (Firebase)

Friends sign in, join a room with a **6-letter code**, an **invite link**, **WhatsApp**, or an **email invite**, and play live together.
Every round and every finished game is saved in Firebase.

## What gets saved (Firestore)
| Collection | What it holds |
|---|---|
| `users/{uid}` | Name, email, photo, games played, wins, total points |
| `users/{uid}/games/{roomCode}` | Each finished game: points, rank, winner, date |
| `rooms/{code}` | Room, players, live scores, current round |
| `rooms/{code}/rounds/{n}` | Every round: who had which chit, the Police's guess, points |
| `invites` | Every invite sent (who, to which email, which room, when) |
| `mail` | Email queue for the Trigger Email extension |

## One-time setup (about 15 minutes)

1. **Create the project.** Go to https://console.firebase.google.com and click **Add project**.
2. **Add a web app.** Open **Project settings → General → Your apps** and click the `</>` (Web) icon. Copy the `firebaseConfig` values into **firebase-config.js**.
3. **Turn on sign-in.** Open **Build → Authentication → Get started → Sign-in method** and enable **Google** and **Email/Password**.
4. **Create the database.** Open **Build → Firestore Database → Create database** and choose **production mode** and a location near you (for example `asia-south1`, Mumbai).
5. **Set the rules.** In Firestore, open the **Rules** tab, paste in everything from **firestore.rules**, and click **Publish**.
6. **Email invites (optional).** Open **Extensions** and install **"Trigger Email from Firestore"**.
   - Collection: `mail`
   - SMTP: for Gmail use `smtps://YOUR_GMAIL%40gmail.com@smtp.gmail.com:465` with a Gmail **App Password** (Google Account → Security → App passwords).
   - The extension needs the Blaze (pay-as-you-go) plan, but small use stays free.
   - Without it, the game still records the invite and shows a "Send from your email app" link. Code, link and WhatsApp invites work on the free plan.
7. **Put it online** (needs Node.js from https://nodejs.org). In a terminal opened inside this folder, run:
   ```
   npm install -g firebase-tools
   firebase login
   firebase use --add        (pick your project)
   firebase deploy
   ```
   You get a link like `https://your-project.web.app`. Share it with friends.

### Or host on GitHub Pages (free)
1. On github.com, create a **new public repository**, for example `raju-rani`.
2. Click **Add file → Upload files** and drag in `index.html`, `app.js` and `firebase-config.js`. Click **Commit changes**.
3. Open **Settings → Pages**. Under Source, choose **Deploy from a branch → main → / (root)** and click **Save**.
4. After a minute the game is live at `https://YOUR-USERNAME.github.io/raju-rani/`.
5. **Important:** in Firebase, go to **Authentication → Settings → Authorized domains → Add domain** and add `YOUR-USERNAME.github.io`. Without this, sign-in fails.
6. Firestore rules still have to be pasted in the Firebase console (Firestore → Rules → Publish), because GitHub can't do that part.

> Testing on your own PC: run `firebase serve` and open http://localhost:5000.
> Opening index.html by double-clicking **won't work**, because Firebase sign-in needs a web address.

## How a game runs
1. One player clicks **Create Room**. That player is the **host** (dealer).
2. The others join with the code, the invite link, or an email invite. You need **4 or 5 players**.
3. The host picks the number of rounds and presses **Start**.
4. Every round, each player taps a chit. Raju and Police are revealed, then the Police taps a suspect.
5. Right guess: Police keeps 100. Wrong guess: Police and Chor swap points.
6. After the last round, everyone's record and game history are updated automatically.

Points: Raju 1000 · Rani 900 · Mantri 800 (5 players only) · Police 100 · Chor 0

## Good to know
- Players only ever see their own chit. The host's device does the shuffling, so a host who opens the Firebase console could look at the chits. That's fine for friends. A cheat-proof version would move the dealing into a Cloud Function.
- If someone refreshes or closes the page, they can return using **"Go back to room"** on the home screen.
- The host's device runs the game, so the host should keep the page open until the game ends.
