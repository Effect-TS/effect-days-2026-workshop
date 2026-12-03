/**
 * The deck's connection to the Workshop app, shared by `<WorkshopSetup>`,
 * `<LivePoll>` and `<JoinQr>` (ADR 0005).
 *
 * The app's URL comes from the deck's headmatter (`workshopApp:`). The Embed
 * Key and the chosen Presentation are entered once, on the setup slide, and
 * kept in this browser's localStorage per app origin, never in the deck
 * source. The presenter and audience windows share them through `storage`
 * events.
 *
 * The deck talks to the app's API directly; there are no iframes. The Embed
 * control endpoints (`/api/embed/*`) take the Embed Key as a bearer token, and
 * a Poll's live results stream (`/api/live/polls/:pollId`) is public. Both
 * answer CORS requests from any origin.
 */
import { configs } from "@slidev/client"
import { ref, shallowRef } from "vue"
import { type DeckPresentation, decodePresentations } from "./deckPolls"

/** The app's origin from `workshopApp:` in the headmatter, or null when it is missing or not a URL. */
export const appOrigin: string | null = originOf(
  Reflect.get(configs, "workshopApp")
)

const keyStorage = `workshop:embed-key:${appOrigin}`
const presentationStorage = `workshop:presentation:${appOrigin}`

export const embedKey = ref<string | null>(read(keyStorage))
export const presentationId = ref<number | null>(
  toId(read(presentationStorage))
)
/** Every Presentation the Embed Key can see, or null before the first load. */
export const presentations = shallowRef<ReadonlyArray<DeckPresentation> | null>(
  null
)
/** Why the last load failed, or null. */
export const loadError = ref<string | null>(null)

let loading: Promise<void> | null = null

/** Reads the Presentations again. Concurrent calls share one request. */
export function loadPresentations(): Promise<void> {
  if (appOrigin === null || embedKey.value === null) return Promise.resolve()

  loading ??= fetchPresentations(appOrigin, embedKey.value).finally(() => {
    loading = null
  })

  return loading
}

export function saveKey(key: string) {
  write(keyStorage, key)
  embedKey.value = key
  presentations.value = null
  loadError.value = null
  void loadPresentations()
}

export function forgetKey() {
  write(keyStorage, null)
  embedKey.value = null
  presentations.value = null
  loadError.value = null
}

export function choosePresentation(id: number) {
  write(presentationStorage, String(id))
  presentationId.value = id
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === keyStorage) {
      embedKey.value = event.newValue
      presentations.value = null
      loadError.value = null
      void loadPresentations()
    } else if (event.key === presentationStorage) {
      presentationId.value = toId(event.newValue)
    }
  })
}

/** Where `<LivePoll>` follows a Poll's live results (Server-Sent Events, see `deckResults.ts`). */
export function pollStreamUrl(origin: string, pollId: number): string {
  return `${origin}/api/live/polls/${pollId}`
}

/** The URL behind the join QR code, as the app builds it. */
export function joinUrl(origin: string, joinCode: string): string {
  return `${origin}/join?code=${encodeURIComponent(joinCode)}`
}

/** Makes the Poll the Active Poll. Idempotent. Resolves to why it failed, or null. */
export async function activatePoll(pollId: number): Promise<string | null> {
  const response = await callEmbed(`/polls/${pollId}/activate`, "POST")
  if (typeof response === "string") return response
  if (response.status === 404) {
    return "The Poll is gone. Check the Presentation on the setup slide."
  }
  return response.ok
    ? null
    : `The Poll couldn't be activated (HTTP ${response.status}).`
}

/** The Workshop's current Join Code, or why it couldn't be read. */
export async function loadJoinCode(): Promise<
  { readonly joinCode: string } | { readonly error: string }
> {
  const response = await callEmbed("/join", "GET")
  if (typeof response === "string") return { error: response }
  if (!response.ok) {
    return {
      error: `The Join Code couldn't be loaded (HTTP ${response.status}).`
    }
  }
  const body: unknown = await response.json().catch(() => null)
  const joinCode: unknown = typeof body === "object" && body !== null
    ? Reflect.get(body, "joinCode")
    : undefined
  return typeof joinCode === "string"
    ? { joinCode }
    : { error: "The Workshop app answered with something unexpected." }
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** Calls an Embed control endpoint with the Embed Key. Resolves to the response, or why there is none. */
async function callEmbed(
  path: string,
  method: "GET" | "POST"
): Promise<Response | string> {
  if (appOrigin === null) return "Set workshopApp in the deck's headmatter."
  if (embedKey.value === null) {
    return "No Embed Key yet. Enter it on the setup slide."
  }
  try {
    const response = await fetch(`${appOrigin}/api/embed${path}`, {
      method,
      headers: { authorization: `Bearer ${embedKey.value}` }
    })
    return response.status === 401
      ? "The Embed Key is missing, expired or revoked."
      : response
  } catch {
    return "The Workshop app couldn't be reached."
  }
}

async function fetchPresentations(origin: string, key: string) {
  try {
    const response = await fetch(`${origin}/api/embed/presentations`, {
      headers: { authorization: `Bearer ${key}` }
    })
    if (embedKey.value !== key) return

    if (response.status === 401) {
      loadError.value = "The Embed Key is missing, expired or revoked."
      return
    }

    if (!response.ok) {
      loadError.value =
        `The Presentations couldn't be loaded (HTTP ${response.status}).`
      return
    }

    const decoded = decodePresentations(await response.json())
    if (decoded === null) {
      loadError.value = "The Workshop app answered with something unexpected."
      return
    }

    presentations.value = decoded
    loadError.value = null
  } catch {
    if (embedKey.value === key) {
      loadError.value = "The Workshop app couldn't be reached."
    }
  }
}

function originOf(url: unknown): string | null {
  if (typeof url !== "string") return null
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

function toId(value: string | null): number | null {
  const id = Number(value)
  return value !== null && value !== "" && Number.isInteger(id) ? id : null
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {}
}
