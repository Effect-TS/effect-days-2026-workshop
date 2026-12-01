# Effect Days 2026 Workshop

Live audience polling for the Effect Days 2026 workshop. **Facilitators** put **Polls** to the room during their talks, and **Participants** answer from their phones.

## Language

### People

**Workshop**:
The full one-day event, morning and afternoon. There is exactly one.
_Avoid_: Event, session (for the whole day)

**Facilitator**:
One of the two people running the **Workshop**, who signs in with their own email address and is never a **Participant**. Both **Facilitators** can create, edit and present every **Presentation**.
_Avoid_: Instructor, admin, teacher, host, presenter

**Participant**:
An anonymous member of the audience who has joined with the **Join Code**, identified only by the device they joined from. A **Participant** has no name, email or account.
_Avoid_: Attendee, user, voter, respondent

**Join Code**:
The secret, shared by the whole **Workshop**, that a device needs to join as a **Participant**. The QR code on the **Presenter View** carries it.
_Avoid_: Invite code, password, access code, secret key

### Polling

**Presentation**:
An ordered list of **Polls** for one talk, so a **Facilitator** can step from one **Poll** to the next.
_Avoid_: Deck, activity group, folder

**Poll**:
A single question a **Facilitator** puts to the room, which **Participants** answer with **Responses**.
_Avoid_: Question (for the whole thing), survey, activity

**Multiple Choice Poll**:
A **Poll** with a fixed list of options, where each **Participant** picks exactly one.
_Avoid_: Single-choice, MCQ, vote

**Word Cloud Poll**:
A **Poll** where **Participants** type short free-text answers, shown together as a cloud weighted by how often each answer was given.
_Avoid_: Open-ended poll, text poll

**Response**:
A **Participant**'s answer to one **Poll**. Each **Participant** has at most one **Response** per **Poll**.
_Avoid_: Answer, vote, submission

**Active Poll**:
The one **Poll** currently open for **Responses**, if any. There is at most one in the **Workshop**, and making another **Poll** active closes the current one.
_Avoid_: Live poll, current poll, running poll

**Closed Poll**:
A **Poll** that is not accepting **Responses**. It keeps the **Responses** it has, and a **Facilitator** can reopen it or clear them.
_Avoid_: Finished, ended, archived

**Hidden Results**:
A **Poll** setting that keeps its results off screen until a **Facilitator** reveals them.
_Avoid_: Blind poll, secret results

### Screens

**Presenter View**:
The full-screen page a **Facilitator** projects when a **Poll** isn't embedded in a slide. It steps through one **Presentation**'s **Polls**, showing the **Active Poll** and its live results, and shows the **Join Code** QR code when no **Poll** is active.
_Avoid_: Projector screen, present mode, results page

**Participant View**:
The page a **Participant** keeps open on their phone. It shows the **Active Poll** and their own **Response**, or a waiting screen when no **Poll** is active, and never shows results.
_Avoid_: Response page, voting page, dashboard

**Embed**:
A public, read-only view of one **Poll**'s live results, made to sit inside a slide.
_Avoid_: Widget, iframe (for the concept)

**Embed Key**:
A revocable secret a **Facilitator** creates for one day of presenting. It lets an **Embed** open and close its **Poll** when its slide is shown, and does nothing else.
_Avoid_: Presenter key, API token
