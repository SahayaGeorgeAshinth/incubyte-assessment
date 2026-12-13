# Prompting playbook

This is a write-up of how I directed the AI on this project. It isn't the chat history: the full, unedited
transcripts are in [`prompts/`](../prompts/). Quotes below are copied exactly, typos included, from the project
chat ([`prompts/project-chat-messages.json`](../prompts/project-chat-messages.json)) or, for the opening goal,
from the project's goal field.

## How the work was organised

I used Claude in a Claude Code project. I gave one goal to a coordinating Claude session, which broke it into
four threads that ran in parallel and passed information to each other:

| Thread | Responsibility | Transcript |
| --- | --- | --- |
| Read the brief | Turn the assessment PDF into a requirements checklist | [01-read-the-brief.md](../prompts/01-read-the-brief.md) |
| Backend | Express + Prisma API, built test-first | [02-backend.md](../prompts/02-backend.md) |
| Frontend | React + Tailwind website | [03-frontend.md](../prompts/03-frontend.md) |
| Extras | Sales dashboard, stress tests, security, API docs, Docker, CI, README | [04-extras.md](../prompts/04-extras.md) |

The coordinator's own log is [00-coordinator.md](../prompts/00-coordinator.md).

## 1. The goal

My opening prompt, the goal I gave the project when I created it, set the bar and the loop to follow, not the
implementation:

> "i want this to be done and incubyt emust see my assessment and must take me for thier job vacancy position
> like i must be hired by them, handle all the edge cases test the code and fix bugs and have new more additional
> features and again test and fix bugs until all bugs are fixed"

**Rules it set:** hire-worthy quality, every edge case handled, test → fix → retest until clean, and features
beyond the minimum.

**Why:** the brief grades process as much as output, so I asked for a quality loop instead of a feature list.

## 2. Brief analysis

The first thread read the PDF before any code was written and reported requirements, business rules, edge
cases and deliverables (process rules, `prompts/`, README sections).

**Rules it set:** read only, and nothing is built until the requirements are written down.

**Why:** every later thread worked from the same checklist, so nothing in the brief was missed, including the
non-code rules (visible red/green commits, a Co-authored-by trailer, unedited chat exports).

## 3. Backend, test-first

The backend thread's task was to build the API strictly test-first, covering every rule in the brief.

**Rules it set:**
- A visible `test: ... (red)` commit, then `feat: ... (green)`, then `refactor:` where useful.
- Tests run against a real PostgreSQL database, not mocks.
- Seat booking must be atomic: one conditional `UPDATE ... WHERE seats >= n` inside a transaction, so
  concurrent requests can never oversell.
- A rejected booking leaves the seats unchanged; cancellation is owner-only, before the event starts, and once.
- An API contract shared with the frontend thread ([api-contract](../backend/docs/api.md)).

**Why:** Incubyte grades the TDD history hardest, and overselling is the classic hidden bug in a booking system.

## 4. Frontend UI/UX

The frontend thread built the React + Tailwind app against the shared API contract. Midway, I added a design
constraint:

> "make sure the ui is simple modern and use styling theories and rules for better ui/ux"

**Rules it set:** a simple, modern look following established UI/UX principles; Book disabled with a reason
when an event is sold out or has started; accessible forms and dialogs; responsive layout; tests with Vitest and
Testing Library.

**Why:** reviewers judge the product on first impression, and clear disabled states prevent invalid bookings
before they reach the API.

## 5. Extras

The extras thread was told to wait until the core was committed, build on the same history, and ask me before
pushing, deploying or opening a pull request.

**Rules it set:**
- Admin sales dashboard (seats sold, revenue at booking-time price, occupancy), built red/green.
- Stress tests proving the seat invariant holds under parallel bookings, cancellations and seat additions.
- Helmet headers and rate limiting on login and register.
- OpenAPI docs that a test keeps in sync with the routes.
- One-command Docker Compose, GitHub Actions CI with a coverage report, and a README with screenshots.

**Why:** these show production thinking (concurrency, security, operability) beyond the kata itself. Running
the stack in Docker also caught a real bug: `dotenv` was a dev dependency, so the production image crashed on
start.

## 6. Constraints I added along the way

| What I asked | Effect |
| --- | --- |
| "run the entire code and project completely in claude cloud and once the entire porject is finished and verified you can have a copy in my local storage." | Everything was built and tested in the cloud and copied to my machine only once verified. |
| "you can create a github repo and push this there, name that repo as Incubyte Assessment or as they mentioned in mails and their instructions" | All work landed in `SahayaGeorgeAshinth/incubyte-assessment`. |
| Approved merging PR 1 (on a decision card) after its CI went green | Main only received tested code from the extras branch. |

## What I learned about prompting

- State the outcome and the quality bar, then let the AI propose the plan. Review the plan, not every keystroke.
- Put process rules (test first, atomic writes, ask before pushing) in the prompt itself, because the AI follows
  explicit constraints far more reliably than implied ones.
- Make the AI verify its own work (tests, CI, running the real stack). The one real bug in this project was
  found by running the app, not by reading the code.
