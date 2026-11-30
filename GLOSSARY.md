# Effect Days 2026 Workshop

The app that runs the Effect Days 2026 workshop. It is also the sandbox where attendees work on exercises.

## Language

### People

**Participant**:
A workshop attendee who has registered with the app. An attendee who hasn't registered yet isn't a **Participant**.
_Avoid_: Attendee (for registered people), student, user, member

**Facilitator**:
One of the people running the **Workshop**. A **Facilitator** signs in but is never a **Participant** and doesn't need the **Join Code**.
_Avoid_: Instructor, admin, teacher, host

### Registration

**Workshop**:
The full one-day event, morning and afternoon. There is exactly one, and registration covers all of it.
_Avoid_: Event, session (for the whole day)

**Registration**:
An attendee's first **Sign-in**, which turns them into a **Participant**. It happens once per person for the whole **Workshop**, and only while **Registration** is open.
_Avoid_: Sign-up, enrollment

**Sign-in**:
Proving who you are to the app through a **Sign-in Method**. The first one is the **Registration**. Later ones return you to the **Participant** you already are.
_Avoid_: Login, authentication (in domain talk)

**Sign-in Method**:
A way to prove who you are, such as a GitHub account or a Google account. Two different **Sign-in Methods** used by one person count as two people.
_Avoid_: Provider, identity, account

**Open / Closed Registration**:
Whether new **Registrations** are being accepted right now. A **Facilitator** opens and closes it. Existing **Participants** can always **Sign-in** again.
_Avoid_: Registration window, enrollment period

**Display Name**:
The name a **Participant** is shown under. It doesn't have to be unique, so it doesn't identify the **Participant**.
_Avoid_: Username, handle

**Join Code**:
The secret, shared by the whole **Workshop**, that has to be in the join URL for **Registration** to be accepted.
_Avoid_: Invite code, password, access code

**Join Screen**:
The page shown on the projector, with the join URL, its QR code and how many **Participants** have registered.
_Avoid_: Landing page, QR page
