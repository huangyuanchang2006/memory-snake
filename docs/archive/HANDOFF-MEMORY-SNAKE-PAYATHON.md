# Memory Snake × PAYATHON — Research Handoff

**Created:** 2026-12-01  
**Status:** Research hypothesis; no product direction, track, pricing, or build scope has been approved  
**Working language:** Chinese, retaining precise English product terminology

## 1. Objective

Conduct evidence-based market research on whether a nostalgic Snake-style AI self-care product can become a product people will pay for, and determine whether it is strategically and technically suitable for PAYATHON 2026.

Do not build the product yet. First establish whether the problem, buyer, differentiation, payment unit, distribution path, and competition-track fit are credible.

## 2. Product Origin and Current Concept

The project began as a polished Nokia 6230-style Snake web game. The concept was later reframed from a toy into a lightweight self-care product for young professionals whose minds feel noisy at the end of the day.

Current leading concept: **Memory Snake**.

> Your days become the snake. A short daily reflection becomes a permanent segment of a growing, playable timeline.

Proposed experience:

1. The user writes one sentence or records up to one minute of voice.
2. AI creates an editable short title, topic, and emotional color.
3. The entry becomes an apple; the snake eats it and permanently grows one memory segment.
4. Playing is optional. Journaling must never require winning a game.
5. Past body segments can be opened to revisit the corresponding entry.
6. Seven-day and monthly reviews may identify recurring themes, energy sources, and pressure sources using dated evidence from the user's own writing.

Candidate extensions:

- **Worry Eater:** turn a messy thought dump into facts, feelings, controllable items, and one small next step.
- **Pattern Snake:** identify recurring themes across entries; likely candidate for paid value.
- **Shed the Skin:** a monthly ritual that summarizes a phase and helps the user choose what to carry forward.
- **Habit Snake / Sleep Snake:** secondary concepts only; do not expand scope without evidence.

## 3. Decisions Already Made in Discovery

- Initial target user: young professionals who feel mentally noisy and do not want to write long-form journals.
- Primary value: help users record and gradually understand themselves.
- First emotional hook: the snake is the user's timeline, not merely a chatbot or decorative pet.
- Game role: playable but optional; utility must not be gated behind gameplay.
- Product framing: reflection, decompression, ritual, and emotional companionship—not diagnosis or therapy.
- AI must ground observations in user-provided entries and dates, disclose insufficient evidence, and avoid personality labels or clinical claims.

These are working product decisions for research, not validated market facts.

## 4. Existing Market Signals

Prior research identified adjacent paid products:

- Finch uses a growing virtual companion to make self-care feel desirable rather than burdensome; paid Plus exists.
- Habitica turns habits and tasks into RPG progression.
- Rosebud sells AI-assisted journaling and personalized reflection.
- Daylio and similar mood journals demonstrate demand for low-friction tracking, but their exact fit and current pricing require fresh verification.

These products establish commercial supply in adjacent categories; they do **not** prove willingness to pay for Memory Snake.

Initial monetization hypothesis:

- Free: daily text entry, basic playable timeline, limited history, simple seven-day recap.
- Paid: unlimited history, evidence-grounded weekly/monthly patterns, voice journaling, cross-device sync, search, export, and additional retro environments.
- Previous unvalidated price hypothesis: CNY 28–48/month or CNY 198–298/year.

Research must challenge this pricing and determine the most defensible payment unit: subscription, usage pack, one-time purchase, paid report, or another model.

## 5. PAYATHON Context

Source project: **PAYATHON 2026**. The original kickoff handoff was dated 2026-11-30 and must be treated as historical context; all deadline, track, payment, and submission claims must be rechecked against current official sources.

Official links inherited from the PAYATHON handoff:

- Event: https://aipay.alipay.com/community/events/payathon-2026
- Rules: https://render.alipay.com/p/yuyan/180022670000190962/index.html
- Registration/submission tutorial: https://study.watcha.cn/aichashou/payathon

Known competition framing from the handoff:

- Goal: combine an AI product with a real payment loop and demonstrate commercial viability.
- Tracks previously summarized as Vibe Pay, Skill Pay, Machine Pay, Token Pay, and Agent Pay. These summaries are not substitutes for official definitions.
- Prior research indicated that Vibe Pay and Skill Pay submissions may require a real completed transaction identifier and payee account; sandbox success may not be enough. Reverify this.
- PAYATHON decisions—including final idea, track, pricing, external release, registration, submission, and real payments—remain with the user/team.

PAYATHON's provisional idea-evaluation matrix:

| Dimension | Weight |
|---|---:|
| User Problem & Demand | 20% |
| Technical Feasibility | 20% |
| Competition Fit | 15% |
| Payment & Monetization | 15% |
| Differentiation | 10% |
| Distribution & User Acquisition | 10% |
| Long-term Potential | 10% |

Score 1–5 and attach an Evidence Confidence rating. Do not mechanically choose by total score if a hard constraint exists.

## 6. Research Questions

### Market and customer

1. What exact job is urgent enough for the target user to pay for: unloading thoughts, preserving memories, discovering patterns, habit accountability, or another job?
2. How frequently does this problem occur, what do users use today, and what is the cost of leaving it unsolved?
3. Which segment has the strongest combination of pain, frequency, accessibility, and willingness to pay?
4. Does the nostalgic Snake mechanic reduce friction and create attachment, or does it trivialize private emotional reflection?
5. What prevents a user from substituting ChatGPT, Apple Journal, Day One, Finch, Rosebud, Daylio, Habitica, or a notes app?

### Business model

1. What outcome can be sold, rather than merely selling AI access or decoration?
2. What is the best payment unit and why?
3. What should be free to establish the habit, and what durable value belongs behind payment?
4. What are likely AI, speech, storage, moderation, privacy, and support costs?
5. Can an MVP generate a credible real transaction within the competition window without manipulative dark patterns?

### PAYATHON fit

1. Verify current rules, dates, track definitions, judging criteria, payment-integration requirements, real-order requirements, and eligibility constraints.
2. Evaluate Memory Snake against all tracks, not only Vibe Pay or Token Pay.
3. Identify the most natural track and one fallback; explain required product changes for each.
4. Determine whether recurring AI reflection is a genuine subscription service or an artificial attempt to fit Token Pay.
5. Identify legal, privacy, mental-health-claim, data-residency, payment, and platform risks relevant to submission.

## 7. Required Deliverables

Save concise, source-linked reports in this workspace:

1. `MARKET-RESEARCH.md`
   - target segments and jobs-to-be-done
   - competitor and substitute analysis
   - evidence for and against demand
   - business-model options and unit economics assumptions
   - recommended validation experiments
2. `PAYATHON-FIT.md`
   - verified rule summary with dates and source links
   - track-by-track fit analysis
   - weighted evaluation matrix with Evidence Confidence
   - recommended track and fallback
   - hard constraints, risks, and go/no-go conditions
3. A short executive recommendation in chat:
   - strongest version of the concept
   - strongest objection
   - recommended payment experiment
   - competition demo concept
   - go, pivot, or stop recommendation

## 8. Research Standards

- Use current web research and prioritize official/primary sources for PAYATHON rules and product pricing.
- Separate **Fact**, **Inference**, **Hypothesis**, and **Decision Needed**.
- Do not treat app-store popularity, competitor existence, or a price page as proof of demand.
- Challenge the concept from supporter, skeptic, product, engineering, privacy, and competition-judge perspectives.
- Avoid broad “mental wellness market is growing” statistics unless they change a concrete decision.
- Do not implement code, create external accounts, submit the competition entry, or initiate real payments.
- End with the smallest high-information validation test that can be run before building a full product.

## 9. Known Unknowns

- Registration and submission status of the PAYATHON team.
- Current team roster, engineering capability, and available development time.
- Whether the project owner has production payment eligibility.
- Whether PAYATHON dates or requirements have changed since the 2026-11-30 handoff.
- Whether users will trust a game-like product with emotionally sensitive data.
- Whether pattern summaries are accurate and valuable enough to sustain payment.

