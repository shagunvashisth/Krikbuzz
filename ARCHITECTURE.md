# Architecture

```mermaid
flowchart LR
  B[Browser] -- REST --> A[Express API]
  B <-- WebSocket --> H[Hub]
  S[Simulator, one ball every 3 s] --> D[(Postgres)]
  S --> C[Commentary] --> H
  A --> D
  A --> L[LLM]
  C -. batch refill .-> L
```

## Data model

- `users`: email, bcrypt hash, name, role (fan or admin)
- `matches`: id, teams, status
- `balls`: primary key (match_id, seq), plus cycle, innings, over, runs, extras, wicket, running totals, commentary
- `predictions`: unique (user_id, match_id, cycle, innings, over_no)
- `chat_messages`: match, user, text, time

## Key decisions

- **Replay:** every ball has an increasing `seq`. A client reconnects with its last `seq` and receives what it missed.
- **Locking:** a prediction is inserted only if no ball of that over exists; the unique constraint blocks duplicates.
- **Scoring:** points are computed from stored balls on read, so an over cannot be scored twice.
- **Grounded answers:** the model only picks a question type. Code runs the query and writes every number.

## Trade-offs and what breaks first

- One Node process holds every socket and runs the simulator. At 100,000 fans this is the first limit. Next step: several WebSocket servers behind Redis pub/sub, one simulator, recent balls cached in memory.
- The chat rate limit is kept in memory, so it resets on restart.
- Pausing the simulator when idle saves database hours but means the match does not advance with no visitors.
