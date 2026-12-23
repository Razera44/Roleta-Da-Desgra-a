// Estimate server time at the midpoint of the shortest request.
let offset = 0;
export const roomNow = () => Date.now() + offset;
export const startDelay = 350;
export const pickDuration = startDelay + 3100;

export async function calibrate(read: () => Promise<number | null>) {
  let best = Infinity;
  for (let i = 0; i < 2; i++) {
    const before = Date.now();
    const server = await read().catch(() => null);
    const after = Date.now();
    if (server === null || !Number.isFinite(server)) continue;
    if (after - before < best) {
      best = after - before;
      offset = server - (before + after) / 2;
    }
  }
}
