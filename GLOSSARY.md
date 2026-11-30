# Effect Days 2026 Workshop

The app that runs the Effect Days 2026 workshop. It is also the sandbox where attendees work on exercises.

## Language

### People

**Participant**:
A workshop attendee who has registered with the app. An attendee who hasn't registered yet isn't a **Participant**.
_Avoid_: Attendee (for registered people), student, user, member

**Facilitator**:
One of the people running the **Workshop**. A **Facilitator** signs in with the **Facilitator Secret**, is never a **Participant**, and doesn't need the **Join Code**.
_Avoid_: Instructor, admin, teacher, host

### Registration

**Workshop**:
The full one-day event, morning and afternoon. There is exactly one, and registration covers all of it.
_Avoid_: Event, session (for the whole day)

**Registration**:
An attendee joining the **Workshop** with the **Join Code** and a **Display Name**, which turns them into a **Participant** and starts a session. It happens once per person for the whole **Workshop**, and only while **Registration** is open.
_Avoid_: Sign-up, enrollment

**Transfer Code**:
A short-lived, single-use code a **Participant** generates on a signed-in device to sign in as the same **Participant** on another device.
_Avoid_: Magic link, invite token, recovery key

**Open / Closed Registration**:
Whether new **Registrations** are being accepted right now. A **Facilitator** opens and closes it. Existing **Participants** can still use a **Transfer Code** while **Registration** is closed.
_Avoid_: Registration window, enrollment period

**Display Name**:
The name a **Participant** is shown under. It doesn't have to be unique, so it doesn't identify the **Participant**.
_Avoid_: Username, handle

**Join Code**:
The secret, shared by the whole **Workshop**, that has to be in the join URL for **Registration** to be accepted.
_Avoid_: Invite code, password, access code

**Facilitator Secret**:
The secret from config that lets a **Facilitator** sign in without a **Join Code**.
_Avoid_: Admin password, API key

**Join Screen**:
The page shown on the projector, with the join URL, its QR code, and how many **Participants** have registered.
_Avoid_: Landing page, QR page
