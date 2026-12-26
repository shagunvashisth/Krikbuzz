# Krikbuzz Live

A live cricket match centre with AI: ball-by-ball feed over WebSockets, over predictions, leaderboard, fan chat and "Ask the match".

Live: https://krikbuzz-w5kq.onrender.com

## Setup

Node.js and a Postgres database (we use Neon).

    npm install
    cp .env.example .env    # fill in the values
    node server.js          # http://localhost:3000
    npm test                # unit tests for scoring
    node load-test.js       # 50 WebSocket clients (server must be running)

## Test logins

| Role | Email | Password |
|---|---|---|
| Fan | fan@krikbuzz.test | fanpass123 |
| Admin | admin@krikbuzz.test | adminpass123 |

## Feature status

| Item | Status |
|---|---|
| M1 Auth and roles | Done |
| M2 Sequenced live feed and scorecard | Done |
| M3 WebSocket fan-out and replay with `since` | Done |
| M4 Predictions and leaderboard | Done |
| M5 Chat, rate limit, moderation | Done |
| M6 Commentary and Ask the match | Done, see notes |
| M7 Mobile-first UI | Done |
| Bonus: voice Ask | Done (browsers with speech recognition) |
| G1 Redis scaling, G2 innings summary | Not built |
| Bonus: push notifications, offline PWA | Not built |

## Notes and limits

- Overs are numbered from 0 in the API, as in the ball feed. The UI shows them from 1 in the prediction box.
- Commentary: free LLM limits do not allow one call per ball. The LLM writes a batch of lines with placeholders and each ball fills one from its own data. A plain template is used until a batch exists.
- If the LLM is unavailable, moderation falls back to a word list and Ask uses keyword matching.
- To save free database hours, the simulator pauses after 10 minutes with no visitor and resumes on the next request.
- The free host may take about a minute to wake after being idle.

## AI usage log

- Claude wrote much of the code: chat, predictions, Ask, commentary, the web UI, these documents and several fixes.
- I ran it on my machine, wired the files together, tested the features and deployed.
- At runtime the app calls a Gemini model for commentary lines, question classification and moderation.
