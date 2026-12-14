# StreakGuard 🛡️

Keep every streak alive.

StreakGuard tracks daily check-ins across testnet, quest, and airdrop sites,
sorts them by urgency, and warns you when a streak dies tonight if you skip
it. It does not check in for you, on purpose: it tracks and warns, you still
visit each site yourself.

## How it works

- Add each site once, with its check-in page link and a short note.
- Cards sort themselves: at risk tonight first, already done last.
- Every card shows your current streak, best streak, last check-in, and the
  last seven days as dots.
- Filters for all, pending today, and at risk. A progress bar up top.
- Sample sites are built in, so you can poke around before adding real ones.

## Your data

Local-first. Your list lives in your browser's localStorage and the app works
fully offline, no account needed. You can export or import it as JSON any
time.

Optional cloud backup runs on **Netlify Database**. Click "Create recovery
code & back up" and the app generates a random recovery code in your browser
and stores your list in the database under a SHA-256 hash of that code. The
raw code is never stored on the server. On another device, paste the code
into "Restore from cloud" and your list comes back, no sign-up.

Honest trade-offs: anyone who has your recovery code can restore and
overwrite that backup, so keep it in a password manager. The backup data is
stored as plain JSON, this is not end-to-end encryption. Lose the code and
the cloud backup cannot be recovered.

## Stack

One static HTML file plus one Netlify Function (`netlify/functions/sync.mjs`)
talking to Netlify Database. Schema in `netlify/database/migrations/`.
Deployed on Netlify.
