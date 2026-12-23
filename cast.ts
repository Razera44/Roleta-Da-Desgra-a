export type Cast = {
  names: string[];
  inactive: number[];
  director: number | null;
};
export function activeIds(c: Cast) {
  const absent = new Set(c.inactive);
  return c.names.map((_, i) => i).filter((i) => !absent.has(i));
}
export function nameOf(c: Cast, id: number) {
  return c.names[id]?.trim() || "Amigo " + (id + 1);
}
export function drawPlan(ids: number[]) {
  const winner = ids[Math.floor(Math.random() * ids.length)];
  const steps = 22 + Math.floor(Math.random() * 12);
  const roster = [...ids];
  for (let i = roster.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [roster[i], roster[j]] = [roster[j], roster[i]];
  }
  return { winner, steps, slots: nameSlots(roster, winner, steps) };
}

// The first row sits above the window, so row 1 starts in the center.
export function nameSlots<T>(roster: T[], winner: T, steps: number) {
  const at = roster.indexOf(winner);
  return Array.from(
    { length: steps + 3 },
    (_, i) =>
      roster[
        (((at + i - steps - 1) % roster.length) + roster.length) % roster.length
      ],
  );
}
