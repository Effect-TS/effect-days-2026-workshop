<script setup lang="ts">
import { useSlideContext } from "@slidev/client"
import EffectLogo from "../components/EffectLogo.vue"

const { $page, $nav } = useSlideContext()
</script>

<template>
  <div class="slidev-layout frame">
    <div class="frame-rails" aria-hidden="true"></div>
    <div class="cover-columns" aria-hidden="true">
      <i></i><i></i><i></i><i></i><i></i><i></i>
    </div>
    <div class="cover-glow" aria-hidden="true"></div>
    <header class="frame-header">
      <EffectLogo />
      <span class="frame-title"
      >Effect Days 2026 <span>·</span> Afternoon Workshop</span>
      <span class="frame-page">{{ String($page).padStart(2, "0") }}<span>
          / {{ String($nav.total).padStart(2, "0") }}</span></span>
    </header>
    <main class="frame-body"><slot /></main>
  </div>
</template>
