const modestDevice =
  (navigator.hardwareConcurrency || 8) <= 4 ||
  ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
// Reuse the poster already loaded by the rail. Crossfade at most five times per second.
export function illuminate(rail: HTMLElement, index: number, force = false) {
  if (!force && (modestDevice || document.hidden)) return;
  const light = rail.closest(".stage")?.querySelector<HTMLElement>(".ambient");
  if (
    !light ||
    (!force &&
      (matchMedia("(prefers-reduced-motion: reduce)").matches ||
        performance.now() - Number(light.dataset.last || 0) < 200))
  )
    return;
  const img = rail.children[index]?.querySelector("img");
  if (!img?.naturalWidth) {
    if (force) light.replaceChildren();
    return;
  }
  const src = img.currentSrc;
  if (light.lastElementChild?.getAttribute("src") === src) return;
  light.dataset.last = String(performance.now());
  const layer = new Image();
  layer.alt = "";
  layer.src = src;
  light.appendChild(layer);
  while (light.childElementCount > 2) light.firstElementChild?.remove();
}
