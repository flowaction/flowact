<script setup lang="ts">
import { Prose } from '@flowact/ui-vue';
import { onMounted, useTemplateRef, watch } from 'vue';
import { drawAnswer } from './answer.ts';
import './answer.css';

const props = defineProps<{ text: string; done: boolean }>();
const el = useTemplateRef<HTMLElement>('el');
const draw = () => drawAnswer(el.value!, props.text, props.done);
onMounted(draw);
watch(() => [props.text, props.done], draw, { flush: 'post' });
</script>

<template>
  <Prose ref="el" />
</template>
