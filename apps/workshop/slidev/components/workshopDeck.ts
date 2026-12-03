import { configs } from "@slidev/client"
import { ref, shallowRef } from "vue"
import { type DeckPresentation, decodePresentations } from "./deckPolls"
import type { DeckResults } from "./deckResults"

export const appOrigin: string | null = originOf(
  Reflect.get(configs, "workshopApp")
)

const tokenStorage = `workshop:presenter-token:${appOrigin}`
const presentationStorage = `workshop:presentation:${appOrigin}`

export const presenterToken = ref<string | null>(read(tokenStorage))
export const presentationId = ref<number | null>(
  toId(read(presentationStorage))
)
export const presentations = shallowRef<ReadonlyArray<DeckPresentation> | null>(
  null
)
export const pollStatuses = shallowRef<
  ReadonlyMap<number, DeckResults["status"]>
>(new Map())

export function setPollStatus(pollId: number, status: DeckResults["status"]) {
  if (pollStatuses.value.get(pollId) === status) return
  pollStatuses.value = new Map(pollStatuses.value).set(pollId, status)
}

export const loadError = ref<string | null>(null)

let loading: Promise<void> | null = null

export function loadPresentations(): Promise<void> {
  if (appOrigin === null || presenterToken.value === null) {
    return Promise.resolve()
  }

  loading ??= fetchPresentations(appOrigin, presenterToken.value).finally(
    () => {
      loading = null
    }
  )

  return loading
}

export function saveToken(key: string) {
  write(tokenStorage, key)
  presenterToken.value = key
  presentations.value = null
  loadError.value = null
  void loadPresentations()
}

export function forgetToken() {
  write(tokenStorage, null)
  presenterToken.value = null
  presentations.value = null
  loadError.value = null
}

export function choosePresentation(id: number) {
  write(presentationStorage, String(id))
  presentationId.value = id
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === tokenStorage) {
      presenterToken.value = event.newValue
      presentations.value = null
      loadError.value = null
      void loadPresentations()
    } else if (event.key === presentationStorage) {
      presentationId.value = toId(event.newValue)
    }
  })
}

export function pollStreamUrl(origin: string, pollId: number): string {
  return `${origin}/api/live/polls/${pollId}`
}

export function joinUrl(origin: string, joinCode: string): string {
  return `${origin}/join?code=${encodeURIComponent(joinCode)}`
}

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

export async function closePoll(pollId: number): Promise<string | null> {
  const response = await callEmbed(`/polls/${pollId}/close`, "POST")
  if (typeof response === "string") return response
  if (response.status === 404) {
    return "The Poll is gone. Check the Presentation on the setup slide."
  }
  return response.ok
    ? null
    : `The Poll couldn't be closed (HTTP ${response.status}).`
}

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

async function callEmbed(
  path: string,
  method: "GET" | "POST"
): Promise<Response | string> {
  if (appOrigin === null) return "Set workshopApp in the deck's headmatter."
  if (presenterToken.value === null) {
    return "No Presenter Token yet. Enter it on the setup slide."
  }
  try {
    const response = await fetch(`${appOrigin}/api/embed${path}`, {
      method,
      headers: { authorization: `Bearer ${presenterToken.value}` }
    })
    return response.status === 401
      ? "The Presenter Token is missing, expired or revoked."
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
    if (presenterToken.value !== key) return

    if (response.status === 401) {
      loadError.value = "The Presenter Token is missing, expired or revoked."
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
    if (presenterToken.value === key) {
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
