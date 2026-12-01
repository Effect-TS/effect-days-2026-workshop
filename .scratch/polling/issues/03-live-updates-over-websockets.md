# 03: Live updates over WebSockets

**What to build:** Pages update by themselves. The Participant View switches to the Active Poll (or the waiting screen) without a refresh, and Dashboard results update within a second of a Response. Each page opens one WebSocket that the Durable Object keeps with the hibernation API and uses to push the same snapshots the HTTP endpoints return. See the spec's Snapshots and live updates section.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The Worker forwards WebSocket upgrades to the Durable Object, which tags each socket with its role (Participant, a Presentation's Presenter View, or a Poll's results view) and the Participant id where relevant
- [ ] Sockets use the hibernation API, and ping/pong is answered without waking the object
- [ ] Each socket gets its role's full snapshot on connect and after relevant changes; results broadcasts are batched to at most a few per second; Participant sockets only get messages when the Active Poll or their own Response changes
- [ ] Clients reconnect with jittered backoff, also on coming back online or the tab becoming visible, and ignore snapshots older than the one they have
- [ ] The Participant View and the Dashboard results page use the live snapshots
- [ ] Checked by running the app: two browsers as Participants and one as a Facilitator see changes live, and a dropped connection recovers
