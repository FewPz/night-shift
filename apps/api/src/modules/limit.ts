/**
 * Says whether somebody may do something once more: no more than `most` times in `per` milliseconds. It is only kept in memory, so
 * it begins again when the api does.
 */
export function createLimit({ most, per }: { most: number; per: number }, now: () => number = Date.now) {
  /** In the order in which their time is up, because that is the same for all. */
  const all = new Map<string, { count: number; until: number }>();
  return (id: string): boolean => {
    const time = now();
    for (const [other, { until }] of all) {
      if (until > time) break;
      all.delete(other);
    }
    const asked = all.get(id) ?? { count: 0, until: time + per };
    all.set(id, asked);
    asked.count++;
    return asked.count <= most;
  };
}
