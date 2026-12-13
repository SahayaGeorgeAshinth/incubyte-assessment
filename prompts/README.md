# AI chat history

Transcripts of every Claude session in the project that built this repository, taken from the
Claude Code cloud data export. The `.json` files are the export records; the `.md` files render the same
records as readable Markdown, with nothing added or reworded.

Because this repository is public, a few things were taken out of the 13 Dec 2026 export, and each spot is
marked `[removed from the public copy: ...]`: tool results that showed my private mailbox, my memory notes or
other chats, one API key I pasted by mistake (it has since been replaced), and my account email address.
Chats from my main assistant that were about unrelated work are left out; the assessment prompts I gave
there are in `11-main-chat-assessment-messages.json`.

| Session | What it did | Files |
| --- | --- | --- |
| Project coordinator | Read the brief with me, planned the work and started the threads below | [md](00-coordinator.md) · [json](00-coordinator.json) |
| Read the brief | Summarised the assessment PDF into a requirements checklist | [md](01-read-the-brief.md) · [json](01-read-the-brief.json) |
| Backend | Built the Express + Prisma API test-first | [md](02-backend.md) · [json](02-backend.json) |
| Frontend | Built the React + Tailwind website | [md](03-frontend.md) · [json](03-frontend.json) |
| Extras | Sales dashboard, concurrency tests, security, API docs, Docker, CI, README | [md](04-extras.md) · [json](04-extras.json) |
| Check against the brief | Thread in the second assessment chat: checked the repo against the brief | [md](05-check-against-the-brief.md) · [json](05-check-against-the-brief.json) |
| Finish the assessment | Thread in my main assistant chat: finished the remaining assessment work | [md](06-finish-the-assessment.md) · [json](06-finish-the-assessment.json) |
| Advanced features and polish | Thread in the second assessment chat: added advanced features and polished the repo | [md](07-advanced-features-and-polish.md) · [json](07-advanced-features-and-polish.json) |
| Project coordinator, later session | Took over the first project chat after the coordinator above was replaced | [md](08-coordinator-later-session.md) · [json](08-coordinator-later-session.json) |
| Final retest and fixes | Thread in my main assistant chat: retested everything, fixed the bugs, added real email and the features page | [md](09-final-retest-and-fixes.md) · [json](09-final-retest-and-fixes.json) |

[project-chat-messages.json](project-chat-messages.json) holds the project chat itself: my messages and the
coordinator's replies, in order. [10-assessment-channel-messages.json](10-assessment-channel-messages.json) holds
the second assessment chat, and [11-main-chat-assessment-messages.json](11-main-chat-assessment-messages.json) holds
the assessment messages from my main assistant chat, including the final retest.
