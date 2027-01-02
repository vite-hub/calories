<script setup lang="ts">
const props = defineProps<{ src: string; title: string }>();

const failed = ref(false);
// Mounted only while a photo is open: one dialog per photo is most of the page's components.
const dialogMounted = ref(false);
const trigger = useTemplateRef("trigger");
const size = ref<{ height: number; width: number }>();

function onLoad(event: Event) {
  const image = event.currentTarget;
  if (!(image instanceof HTMLImageElement)) return;
  size.value = { height: image.naturalHeight, width: image.naturalWidth };
}

function onClosed() {
  dialogMounted.value = false;
  trigger.value?.$el.focus();
}

watch(() => props.src, () => {
  failed.value = false;
  size.value = undefined;
});
</script>

<template>
  <div
    v-if="failed"
    role="img"
    :aria-label="`Photo of ${title} is unavailable`"
    class="flex aspect-[2/1] w-full items-center justify-center gap-2 rounded-xl bg-elevated text-xs text-muted sm:aspect-[3/1]"
  >
    <UIcon name="i-lucide-image-off" class="size-4" />
    Photo unavailable
  </div>

  <div v-else>
    <UButton
      ref="trigger"
      color="neutral"
      variant="ghost"
      class="block w-full overflow-hidden rounded-xl p-0"
      aria-haspopup="dialog"
      :aria-label="`Open photo of ${title}`"
      @click="dialogMounted = true"
    >
      <img
        :src
        :alt="`Photo of ${title}`"
        loading="lazy"
        decoding="async"
        class="aspect-[2/1] w-full bg-elevated object-cover sm:aspect-[3/1]"
        @load="onLoad"
        @error="failed = true"
      >
    </UButton>

    <UModal v-if="dialogMounted" default-open :title :ui="{ content: 'sm:max-w-3xl', body: 'p-2 sm:p-3' }" @after:leave="onClosed">
      <template #body>
        <img
          :src
          :alt="`Photo of ${title}`"
          :width="size?.width"
          :height="size?.height"
          decoding="async"
          class="mx-auto max-h-[calc(100dvh-10rem)] w-auto rounded-md object-contain"
          @error="failed = true"
        >
      </template>
    </UModal>
  </div>
</template>
