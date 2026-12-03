/**
 * Data for the web app's Stories, Scenes and Plays: what the queries would
 * have loaded. Only tests import this module.
 */
import {
  type EmbedKey,
  EmbedKeyId,
  ParticipantId,
  type ParticipantSnapshot,
  type ParticipantSummary,
  type Poll,
  PollId,
  PollOptionId,
  type Presentation,
  PresentationId,
  type PresenterSnapshot,
  type ResultsSnapshot
} from "@workshop/domain"

export const presentationId = PresentationId.make(1)
export const otherPresentationId = PresentationId.make(2)

export const favouriteId = PollId.make(10)
export const wordsId = PollId.make(11)

export const yesId = PollOptionId.make(100)
export const noId = PollOptionId.make(101)

/** A Multiple Choice Poll in the first Presentation. */
export const favourite: Poll = {
  id: favouriteId,
  presentationId,
  kind: "multipleChoice",
  question: "Do you use Effect at work?",
  options: [{ id: yesId, label: "Yes" }, { id: noId, label: "No" }],
  status: "draft",
  responseCount: 0,
  resultsVisibility: "shown"
}

/** A Word Cloud Poll in the first Presentation. */
export const words: Poll = {
  id: wordsId,
  presentationId,
  kind: "wordCloud",
  question: "One word for Effect?",
  options: [],
  status: "draft",
  responseCount: 0,
  resultsVisibility: "shown"
}

export const presentation: Presentation = {
  id: presentationId,
  title: "Effect Days 2026",
  polls: [favourite, words]
}

export const otherPresentation: Presentation = {
  id: otherPresentationId,
  title: "Lightning talks",
  polls: []
}

export const results = (
  overrides: Partial<ResultsSnapshot> = {}
): ResultsSnapshot => ({
  pollId: favouriteId,
  status: "active",
  kind: "multipleChoice",
  question: favourite.question,
  hidden: false,
  options: [{ id: yesId, label: "Yes", count: 3 }, {
    id: noId,
    label: "No",
    count: 1
  }],
  entries: [],
  total: 4,
  revision: 5,
  ...overrides
})

export const wordResults = (
  overrides: Partial<ResultsSnapshot> = {}
): ResultsSnapshot => ({
  pollId: wordsId,
  status: "active",
  kind: "wordCloud",
  question: words.question,
  hidden: false,
  options: [],
  entries: [{ text: "typed", count: 2 }, { text: "fun", count: 1 }],
  total: 3,
  revision: 6,
  ...overrides
})

export const presenter = (
  overrides: Partial<PresenterSnapshot> = {}
): PresenterSnapshot => ({
  presentationId,
  joinCode: "effect-days",
  activePoll: null,
  revision: 4,
  ...overrides
})

/** A Participant's snapshot with `favourite` active and no answer yet. */
export const participantSnapshot = (
  overrides: Partial<ParticipantSnapshot> = {}
): ParticipantSnapshot => ({
  activePoll: {
    id: favouriteId,
    kind: "multipleChoice",
    question: favourite.question,
    options: favourite.options
  },
  response: null,
  revision: 5,
  ...overrides
})

export const participantA: ParticipantSummary = {
  id: ParticipantId.make("a1b2c3d4-0000-4000-8000-000000000001"),
  responseCount: 3,
  lastActiveAt: 1_000_000
}

export const participantB: ParticipantSummary = {
  id: ParticipantId.make("e5f6a7b8-0000-4000-8000-000000000002"),
  responseCount: 1,
  lastActiveAt: 1_060_000
}

/** One minute after `participantB` was last active. */
export const now = 1_120_000

export const activeKey: EmbedKey = {
  id: EmbedKeyId.make(7),
  createdAt: now - 60_000,
  expiresAt: now + 24 * 60 * 60_000,
  revokedAt: null
}

export const revokedKey: EmbedKey = {
  id: EmbedKeyId.make(6),
  createdAt: now - 120_000,
  expiresAt: now + 24 * 60 * 60_000,
  revokedAt: now - 30_000
}
