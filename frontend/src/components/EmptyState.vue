<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import { INGREDIENTS, SAMPLE_ORDERS, draft } from '../store'

const emit = defineEmits<{ fill: [text: string] }>()

const INGREDIENT_EMOJI: Record<string, string> = {
  鸡蛋: '🥚', 西红柿: '🍅', 土豆: '🥔', 鸡胸肉: '🍗', 豆腐: '🧈', 青椒: '🫑',
  牛肉: '🥩', 虾仁: '🦐', 西兰花: '🥦', 蘑菇: '🍄', 面条: '🍜', 米饭: '🍚',
  洋葱: '🧅', 胡萝卜: '🥕', 菠菜: '🥬', 茄子: '🍆', 玉米: '🌽', 三文鱼: '🐟',
}

const TAG_CLASS: Record<string, string> = {
  tomato: 't-tomato',
  basil: 't-basil',
  blueberry: 't-blueberry',
}
const TAB_CLASS: Record<string, string> = {
  tomato: 'c-tomato',
  basil: 'c-basil',
  blueberry: 'c-blueberry',
}

const selectedCount = computed(() => INGREDIENTS.filter((name) => isOn(name)).length)

function isOn(name: string): boolean {
  return draft.value.includes(name)
}

function toggle(name: string) {
  if (isOn(name)) {
    draft.value = draft.value
      .replace(new RegExp(`、?${name}`), '')
      .replace(/^、+/, '')
      .replace(/、{2,}/g, '、')
      .trim()
  } else {
    draft.value = draft.value.trim() ? `${draft.value.trim()}、${name}` : name
  }
}

function clearIngredients() {
  let next = draft.value
  for (const name of INGREDIENTS) {
    next = next.replace(new RegExp(`、?${name}`), '')
  }
  draft.value = next.replace(/^、+/, '').replace(/、{2,}/g, '、').trim()
}
</script>

<template>
  <div class="empty">
    <div class="empty-hero">
      <div>
        <div class="empty-kicker">ORDER IN · 把冰箱交给私厨</div>
        <h1>今天<span class="hl">吃什么</span>？</h1>
        <p class="empty-sub">
          报上你手头的食材，或者拍一张冰箱照片。私厨会先检索真实食谱，再按营养、难度、食材匹配度打分，给你端上 TOP 3 推荐。
        </p>
      </div>
      <span class="stamp">先搜索 · 后创作</span>
    </div>

    <div class="prep">
      <div class="prep-head">
        <Icon name="bowl" :size="16" />
        <span class="prep-title">备料台</span>
        <span v-if="selectedCount" class="prep-badge">已选 {{ selectedCount }} 样</span>
        <button v-if="selectedCount" type="button" class="prep-clear" @click="clearIngredients">清空</button>
        <span class="prep-hint">点选食材，自动写进订单</span>
      </div>
      <div class="chips">
        <button
          v-for="name in INGREDIENTS"
          :key="name"
          type="button"
          class="chip"
          :class="{ on: isOn(name) }"
          :aria-pressed="isOn(name)"
          @click="toggle(name)"
        >
          <span class="chip-emoji" aria-hidden="true">{{ INGREDIENT_EMOJI[name] ?? '🥗' }}</span>
          <span>{{ name }}</span>
          <span class="icon"><Icon name="check" :size="12" /></span>
        </button>
      </div>
    </div>

    <p class="orders-label">或者 · 直接照这几单点</p>
    <div class="orders">
      <button
        v-for="o in SAMPLE_ORDERS"
        :key="o.title"
        type="button"
        class="order-card"
        @click="emit('fill', o.prompt)"
      >
        <span class="order-tab" :class="TAB_CLASS[o.color]" />
        <span class="order-body" style="display:block">
          <span class="stamp order-tag" :class="TAG_CLASS[o.color]">{{ o.tag }}</span>
          <span class="order-title" style="display:block">{{ o.title }}</span>
          <span class="order-go">填入订单 <Icon name="arrow-right" :size="12" /></span>
        </span>
      </button>
    </div>
  </div>
</template>