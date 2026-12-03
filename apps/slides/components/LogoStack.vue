<script setup lang="ts">
// The official Effect logomark as three separately animatable layers. The top diamond
// and middle layer share one path in the brand asset, so they are split along their
// seam with two clip polygons; the bottom chevron is its own path.
import { useId } from "vue"

// `core` is a shaded, exploded variant (layers `spread` apart) for the orbit's centre.
const props = defineProps<
  { state: "idle" | "land" | "draw" | "still" | "core"; spread?: number }
>()
const id = useId()
const layer = (n: number) =>
  props.state === "core"
    ? {
      fill: `url(#${id}-shade-${n})`,
      transform: `translateY(${-(props.spread ?? 0) * (n - 1)}px)`
    }
    : undefined
const TOP_MID =
  "M160.058 47.1308C160.128 49.3649 159.201 51.3522 157.094 52.5262L136.298 64.1042L155.187 74.7413C157.319 75.9412 158.453 78.2081 158.275 80.4716C158.44 82.8041 157.547 84.9018 155.393 86.1173L83.99 126.323C82.4992 127.163 80.8003 127.324 79.268 126.903C78.5653 126.789 77.8713 126.551 77.2195 126.183L5.81948 85.9774C3.6881 84.7775 2.55464 82.5071 2.73248 80.2437C2.56759 77.9111 3.45934 75.8169 5.61403 74.6014L24.711 63.8487L4.12232 52.3846C3.50941 52.0428 2.97937 51.618 2.53479 51.1312C2.34228 50.9464 2.16532 50.7479 2.00734 50.5355C1.84332 50.3163 1.69916 50.0849 1.5783 49.8397C1.5196 49.6861 1.46521 49.5324 1.41428 49.3788L1.30465 49.0991L1.22782 48.8746C1.19156 48.7624 1.15962 48.6484 1.13027 48.5328L1.08193 48.3256C0.978336 47.8491 0.933447 47.3587 0.948986 46.8667C0.879062 44.6326 1.80534 42.6454 3.91255 41.4713L76.9372 0.813633C77.5501 0.471783 78.1976 0.242156 78.8545 0.116121C79.8317 -0.0720692 80.8296 -0.0289064 81.7671 0.226618C82.4854 0.344021 83.195 0.584006 83.8623 0.955207L156.884 41.6129C156.994 41.6733 157.1 41.7372 157.204 41.8045C157.302 41.8667 157.398 41.9306 157.491 41.9962C157.578 42.0583 157.662 42.1222 157.744 42.1878C158.008 42.3967 158.252 42.6246 158.474 42.8681C158.645 43.0338 158.803 43.2082 158.948 43.3929C159.133 43.6312 159.295 43.8867 159.428 44.1578C159.487 44.3114 159.541 44.4634 159.592 44.617C159.924 45.4095 160.085 46.2676 160.058 47.1308ZM20.2221 80.2471L80.5033 114.89L140.785 80.4716L124.112 70.8894L84.0694 93.1839C82.5441 94.0333 80.8072 94.1974 79.2395 93.7709C78.5213 93.6535 77.8117 93.4135 77.1444 93.0423L36.9796 70.6788L20.2221 80.2471Z"
const BOTTOM =
  "M6.15788 112.795C7.7998 110.029 11.4307 109.095 14.2682 110.675L80.5033 148.311L146.934 110.81C149.771 109.228 153.769 110.345 155.044 112.93C156.25 116.091 155.685 119.247 152.839 120.832L83.8709 159.232C82.431 160.035 80.7899 160.188 79.3094 159.786C79.1273 159.757 78.946 159.719 78.7656 159.672C78.2744 159.546 77.7918 159.354 77.3317 159.099L8.36523 120.699C5.51648 119.113 4.51251 115.575 6.15788 112.795Z"
</script>

<template>
  <svg
    class="logo-stack"
    :class="state"
    viewBox="-6 -6 172 172"
    aria-hidden="true"
  >
    <defs>
      <clipPath :id="`${id}-top`">
        <polygon points="-10,-10 170,-10 170,47 136.3,64.1 80.5,94.5 24.7,63.85 -10,47" />
      </clipPath>
      <clipPath :id="`${id}-mid`">
        <polygon points="-10,47 24.7,63.85 80.5,94.5 136.3,64.1 170,47 170,170 -10,170" />
      </clipPath>
      <template v-if="state === 'core'">
        <linearGradient
          :id="`${id}-shade-3`"
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="0"
          y2="95"
        >
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="1" stop-color="#c4c4cc" />
        </linearGradient>
        <linearGradient
          :id="`${id}-shade-2`"
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="64"
          x2="0"
          y2="128"
        >
          <stop offset="0" stop-color="#d4d4d8" />
          <stop offset="1" stop-color="#7c7c86" />
        </linearGradient>
        <linearGradient
          :id="`${id}-shade-1`"
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="108"
          x2="0"
          y2="160"
        >
          <stop offset="0" stop-color="#a1a1aa" />
          <stop offset="1" stop-color="#52525b" />
        </linearGradient>
      </template>
    </defs>
    <g class="layer layer-1" :style="layer(1)">
      <path :d="BOTTOM" pathLength="1" />
    </g>
    <g class="layer layer-2" :style="layer(2)">
      <path
        :d="TOP_MID"
        fill-rule="evenodd"
        pathLength="1"
        :clip-path="`url(#${id}-mid)`"
      />
    </g>
    <g class="layer layer-3" :style="layer(3)">
      <path
        :d="TOP_MID"
        fill-rule="evenodd"
        pathLength="1"
        :clip-path="`url(#${id}-top)`"
      />
    </g>
  </svg>
</template>
