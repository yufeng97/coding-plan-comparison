<script setup lang="ts">
import type { Question } from "@domain/picker/first-question";
defineProps<{ question: Question; step: number; total: number; selected?: number; editing?: boolean }>();
defineEmits<{ choose: [number]; back: [] }>();
</script>
<template>
  <section class="interview" aria-labelledby="routineTitle">
    <div class="interview-step">
      <span>{{ editing ? '修改回答' : step === 5 ? '补充问题' : '第 ' + (step + 1) + ' / ' + total + ' 题' }}</span>
      <i v-for="n in total" :key="n" :class="{ done: n <= step + 1 }" />
    </div>
    <h2 id="routineTitle" tabindex="-1">{{ question.title }}</h2>
    <div class="answers">
      <button v-for="([title, detail, icon], index) in question.options" :id="'answer' + (index+1)" :key="title"
        type="button" :aria-pressed="selected === index + 1" @click="$emit('choose', index + 1)">
        <svg v-if="icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="icon" /></svg>
        <span><strong>{{ title }}</strong>{{ detail }}</span>
      </button>
    </div>
    <div class="question-actions">
      <button v-if="step || editing" type="button" @click="$emit('back')">← {{ editing ? '取消修改' : '上一步' }}</button>
      <button v-else type="button" @click="$emit('choose', -1)">直接选预算和工具</button>
      <button type="button" @click="$emit('choose', 0)">不确定，跳过 →</button>
    </div>
  </section>
</template>
