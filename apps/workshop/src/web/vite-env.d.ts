/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "off" leaves telemetry export out of the dev build (`main.ts`). */
  readonly VITE_TELEMETRY?: string
}
