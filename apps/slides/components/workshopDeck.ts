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
 * The Presentations are read straight from `GET /api/embed/presentations`
 * with the Embed Key as a bearer token; that endpoint answers CORS requests.
 */
import { configs } from "@slidev/client"
import { ref, shallowRef } from "vue"
import { decodePresentations, type DeckPresentation } from "./deckPolls"

/** The app's origin from `workshopApp:` in the headmatter, or null when it is missing or not a URL. */
export const appOrigin: string | null = originOf(Reflect.get(configs, "workshopApp"))

const keyStorage = `workshop:embed-key:${appOrigin}`
const presentationStorage = `workshop:presentation:${appOrigin}`

export const embedKey = ref<string | null>(read(keyStorage))
export const presentationId = ref<number | null>(toId(read(presentationStorage)))
/** Every Presentation the Embed Key can see, or null before the first load. */
export const presentations = shallowRef<ReadonlyArray<DeckPresentation> | null>(null)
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

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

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
      loadError.value = `The Presentations couldn't be loaded (HTTP ${response.status}).`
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
    if (embedKey.value === key) loadError.value = "The Workshop app couldn't be reached."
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
