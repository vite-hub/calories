<script setup lang="ts">
import { defaultDocument } from "@vueuse/core";

definePageMeta({
  scrollToTop: (to) => !to.query.meal,
});

const route = useRoute();
const selectedMealId = computed(() => Array.isArray(route.query.meal)
  ? route.query.meal[0]
  : route.query.meal ?? undefined);
const journalNow = useNow({ scheduler: callback => useIntervalFn(callback, 60_000) });
const {
  canLoadMore,
  days,
  error: loadError,
  hasMore,
  loading,
  loadMore,
  recentDays,
  retry,
  searching,
} = useMealJournal(selectedMealId, journalNow);
const { goals, saveGoals } = useDailyGoals();

// About two phone screens before the end, so older meals usually arrive before the reader does.
useInfiniteScroll(defaultDocument, async () => {
  await loadMore();
}, {
  canLoadMore: () => canLoadMore.value,
  distance: 2_000,
});

function goalDelta(value: number | undefined, goal: number, unit: string): string {
  if (value === undefined) return "Partly loaded";
  const difference = goal - value;
  return difference >= 0
    ? `${difference.toLocaleString()} ${unit} left`
    : `${Math.abs(difference).toLocaleString()} ${unit} over`;
}

function isRelativeDay(label: string): boolean {
  return label === "Today" || label === "Yesterday";
}

// A partial day has no totals to show yet.
function dayMetrics(day: { calories: number; partial: boolean; protein: number }) {
  return [
    { color: "primary", dot: "bg-primary", goal: goals.value.calories, label: "Calories", unit: "kcal", value: day.partial ? undefined : day.calories },
    { color: "secondary", dot: "bg-secondary", goal: goals.value.protein, label: "Protein", unit: "g", value: day.partial ? undefined : day.protein },
  ] as const;
}
</script>

<template>
  <div class="min-h-dvh">
    <AppHeader :goals @save="saveGoals" />

    <main class="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
      <div class="pt-10 pb-8 sm:pt-14">
        <h1 class="font-display text-5xl leading-none text-highlighted sm:text-6xl">Meal journal</h1>
        <p class="mt-3 text-base text-muted">Calories and protein from your saved meals.</p>

        <nav
          v-if="days.length"
          class="-mx-4 mt-6 flex gap-2.5 overflow-x-auto px-4 pb-1.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
          aria-label="Jump to a day"
        >
          <UButton
            v-for="day in recentDays"
            :key="day.key"
            class="shrink-0 rounded-lg font-semibold ring-2 ring-(--line) aria-[current=location]:bg-primary aria-[current=location]:text-inverted aria-[current=location]:ring-primary"
            color="neutral"
            exact-hash
            :aria-current="route.hash === `#day-${day.key}` ? 'location' : undefined"
            size="sm"
            :to="`#day-${day.key}`"
            variant="outline"
          >
            <template v-if="isRelativeDay(day.label)">{{ day.label }}</template>
            <NuxtTime v-else :datetime="day.date" day="numeric" month="short" weekday="short" />
          </UButton>
        </nav>
      </div>

      <!-- Contained, so the browser does not lay out every loaded day again when older meals arrive. -->
      <section
        v-for="day in days"
        :id="`day-${day.key}`"
        :key="day.key"
        class="scroll-mt-24 border-t-2 border-default py-8 contain-layout"
        :aria-labelledby="`day-${day.key}-title`"
      >
        <header class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 :id="`day-${day.key}-title`" class="font-display text-2xl text-highlighted">
            <template v-if="isRelativeDay(day.label)">
              {{ day.label }}
              <NuxtTime class="ms-1.5 font-sans text-base font-medium text-muted" :datetime="day.date" day="numeric" month="long" weekday="long" :year="day.year" />
            </template>
            <NuxtTime v-else :datetime="day.date" day="numeric" month="long" weekday="long" :year="day.year" />
          </h2>
          <p class="text-sm font-medium text-muted tabular-nums">{{ day.meals.length }} {{ day.meals.length === 1 ? "meal" : "meals" }}{{ day.partial ? " loaded" : "" }}</p>
        </header>

        <UCard
          class="sticker mt-4 rounded-[1.25rem] ring-0"
          :ui="{ body: 'grid grid-cols-2 divide-x-2 divide-default p-0 sm:p-0' }"
        >
          <div v-for="metric in dayMetrics(day)" :key="metric.label" class="min-w-0 p-4 sm:p-5">
            <p class="flex items-center gap-1.5 text-sm font-semibold text-muted">
              <span class="size-2 rounded-full" :class="metric.dot" aria-hidden="true" />
              {{ metric.label }}
            </p>
            <p class="mt-1.5 tabular-nums">
              <span class="font-display text-3xl text-highlighted">{{ metric.value?.toLocaleString() ?? "–" }}</span>
              <span class="ms-1.5 text-sm text-muted">of {{ metric.goal.toLocaleString() }} {{ metric.unit }}</span>
            </p>
            <!-- The text around the bar states the same values for assistive technology. -->
            <UProgress
              aria-hidden="true"
              class="mt-3"
              :color="(metric.value ?? 0) > metric.goal ? 'warning' : metric.color"
              :max="metric.goal"
              :model-value="Math.min(metric.value ?? 0, metric.goal)"
              size="md"
            />
            <p
              class="mt-2 text-sm tabular-nums"
              :class="(metric.value ?? 0) > metric.goal ? 'font-medium text-highlighted' : 'text-muted'"
            >
              {{ goalDelta(metric.value, metric.goal, metric.unit) }}
            </p>
          </div>
        </UCard>

        <div class="mt-6 grid gap-6">
          <MealAnalysis
            v-for="meal in day.meals"
            :id="`meal-${meal.id}`"
            :key="meal.id"
            :meal
            :selected="meal.id === selectedMealId"
          />
        </div>
      </section>

      <div v-if="searching || (loading && !days.length)" role="status" class="grid gap-3 border-t border-default py-6">
        <span class="sr-only">Loading meals</span>
        <USkeleton class="h-5 w-48 motion-reduce:animate-none" />
        <USkeleton class="h-32 w-full rounded-lg motion-reduce:animate-none" />
        <USkeleton class="h-28 w-full rounded-lg motion-reduce:animate-none" />
      </div>
      <UAlert
        v-else-if="loadError"
        role="alert"
        class="sticky bottom-4 z-10 bg-default"
        color="error"
        icon="i-lucide-circle-alert"
        :title="days.length ? 'Older meals could not be loaded' : 'Meals could not be loaded'"
        description="The journal could not reach the server. Check the connection, then try again."
        variant="outline"
        :actions="[{ label: 'Try again', color: 'error', variant: 'outline', onClick: () => retry() }]"
      />
      <div v-else-if="hasMore" class="flex justify-center py-6">
        <UButton color="neutral" variant="ghost" @click="loadMore()">{{ loading ? "Loading older meals…" : "Load older meals" }}</UButton>
      </div>
      <p v-else-if="days.length" class="border-t-2 border-default py-6 text-center text-sm text-muted">This is the start of your journal.</p>
      <UEmpty
        v-else
        icon="i-lucide-utensils"
        title="No meals yet"
        description="Send a meal as text, a photo, or a voice note to your private chat. It appears here after it is saved."
        variant="outline"
      />
    </main>
  </div>
</template>
