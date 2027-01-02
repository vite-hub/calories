const dayButtons = 7;

/** Meals by day, newest first. Older pages load when `loadMore` is called, or on their own while the page cannot do without them. */
export function useMealJournal(linkedMealId: Ref<string | null | undefined>, now: Ref<Date>) {
  const { error, hasMore, items: meals, loadMore, pending: loading, refresh } = useCollection("meals", { limit: 50 });
  const canLoadMore = computed(() => hasMore.value && !loading.value && !error.value);

  // The days stay hidden until a linked older meal arrives, so the reader lands on it instead of being moved to it.
  const searching = computed(() => Boolean(linkedMealId.value)
    && hasMore.value
    && !error.value
    && !meals.value.some(meal => meal.id === linkedMealId.value));

  const days = computed(() => searching.value
    ? []
    : groupMealsByDay(meals.value, now.value.getTime()).map((day, index, all) => ({
        ...day,
        // The next page can hold more meals of the oldest loaded day.
        partial: hasMore.value && index === all.length - 1,
      })));
  const recentDays = computed(() => days.value.slice(0, dayButtons));

  watch(() => canLoadMore.value && recentDays.value.length < dayButtons, (needed) => {
    if (needed) void loadMore();
  });

  return {
    canLoadMore,
    days,
    error,
    hasMore,
    loading,
    loadMore,
    recentDays,
    retry: () => hasMore.value ? loadMore() : refresh(),
    searching,
  };
}
