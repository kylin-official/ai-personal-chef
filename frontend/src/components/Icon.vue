<script setup lang="ts">
defineProps<{ name: string; size?: number }>()
</script>

<template>
  <svg
    class="icon"
    :width="size ?? 16"
    :height="size ?? 16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'plus'"><path d="M8 3v10M3 8h10" /></template>
    <template v-else-if="name === 'search'"><circle cx="7" cy="7" r="4.2" /><path d="m10.2 10.2 3.3 3.3" /></template>
    <template v-else-if="name === 'trash'"><path d="M2.5 4h11M6.5 4V2.8h3V4M4 4l.7 9.2h6.6L12 4M6.6 6.6v4M9.4 6.6v4" /></template>
    <template v-else-if="name === 'send'"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></template>
    <template v-else-if="name === 'image'"><rect x="2" y="2.8" width="12" height="10.4" rx="1.2" /><circle cx="5.6" cy="6.2" r="1.1" /><path d="m2.4 11 3.4-3 2.6 2.2 2.4-2.6 2.8 3" /></template>
    <template v-else-if="name === 'x'"><path d="m4 4 8 8M12 4l-8 8" /></template>
    <template v-else-if="name === 'stop'"><rect x="4" y="4" width="8" height="8" rx="1" fill="currentColor" stroke="none" /></template>
    <template v-else-if="name === 'copy'"><rect x="5.5" y="5.5" width="8" height="8" rx="1.2" /><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" /></template>
    <template v-else-if="name === 'check'"><path d="m3 8.5 3.2 3.2L13 4.8" /></template>
    <template v-else-if="name === 'menu'"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" /></template>
    <template v-else-if="name === 'down'"><path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" /></template>
    <template v-else-if="name === 'download'"><path d="M8 2.5v8M4.8 7.3 8 10.5l3.2-3.2M2.8 13.2h10.4" /></template>
    <template v-else-if="name === 'alert'"><path d="M8 2.6 14.4 13H1.6L8 2.6zM8 6.6v3M8 11.4v.2" /></template>
    <template v-else-if="name === 'info'"><circle cx="8" cy="8" r="5.6" /><path d="M8 7.4v3.4M8 5.2v.2" /></template>
    <template v-else-if="name === 'refresh'"><path d="M13.2 8a5.2 5.2 0 1 1-1.6-3.8M13.4 2.6v3h-3" /></template>
    <template v-else-if="name === 'edit'"><path d="M11.3 2.9 13.1 4.7 5.4 12.4l-2.6.8.8-2.6 7.7-7.7z" /></template>
    <template v-else-if="name === 'arrow-right'"><path d="M3 8h10M9 4l4 4-4 4" /></template>
    <template v-else-if="name === 'pot'"><path d="M2.5 6.5h11v3.2a3.3 3.3 0 0 1-3.3 3.3H5.8a3.3 3.3 0 0 1-3.3-3.3V6.5zM1.4 6.5h13.2M5 4.6c0-.9.7-1 .7-1.9M8 4.6c0-.9.7-1 .7-1.9M11 4.6c0-.9.7-1 .7-1.9" /></template>
    <template v-else-if="name === 'hat'"><path d="M4.6 9.4c-1.7 0-3-1.3-3-2.9s1.3-2.9 3-2.9c.3-2 2-3.5 4.2-3.5s3.9 1.5 4.2 3.5c1.7 0 3 1.3 3 2.9s-1.3 2.9-3 2.9v3.2H4.6V9.4zM4.6 12.6h8.8" /></template>
    <template v-else-if="name === 'bowl'"><path d="M2.2 7.4h11.6c0 3.2-2.6 5.8-5.8 5.8s-5.8-2.6-5.8-5.8zM5.4 4.8c0-1 .8-1.1.8-2.1M8.6 4.8c0-1 .8-1.1.8-2.1" /></template>
  </svg>
</template>