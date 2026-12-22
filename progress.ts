import type { Movie } from "./rules.ts";
export const tiers = [
  {
    label: "Obra-prima",
    color: "#ffda69",
    notes: [523, 659, 784, 1046],
    motion: "rise",
  },
  {
    label: "Cinema absoluto",
    color: "#ff994b",
    notes: [392, 494, 784],
    motion: "zoom",
  },
  { label: "Filmaço", color: "#72e5aa", notes: [440, 660], motion: "slide" },
  {
    label: "Questionável",
    color: "#d39aff",
    notes: [330, 311, 330],
    motion: "tilt",
  },
  {
    label: "Crime cinematográfico",
    color: "#ff6464",
    notes: [196, 147, 98],
    motion: "shake",
  },
  {
    label: "Atentado à humanidade",
    color: "#bbc1d4",
    notes: [147, 139, 110, 73],
    motion: "drop",
  },
];
export function rarity(n: number) {
  if (!(n > 0 && n <= 10)) return;
  return n >= 8.5
    ? tiers[0]
    : n >= 8
      ? tiers[1]
      : n >= 7.5
        ? tiers[2]
        : n > 4.5
          ? undefined
          : n >= 3.5
            ? tiers[3]
            : n >= 2
              ? tiers[4]
              : tiers[5];
}
export function stats(d: {
  seen: Movie[];
  history: Movie[];
  ratings: Record<string, string>;
  unlocked: string[];
}) {
  const bad = d.seen.filter((m) => m.score > 0 && m.score <= 4.5);
  const minutes = bad.reduce((sum, m) => sum + (m.minutes || 0), 0);
  const byFilm = new Map<string, number[]>();
  for (const [key, value] of Object.entries(d.ratings)) {
    if (value === "") continue;
    const id = key.split("-")[0];
    if (!byFilm.has(id)) byFilm.set(id, []);
    byFilm.get(id)!.push(Number(value));
  }
  const pairs = d.seen
    .flatMap((m) => {
      const scores = byFilm.get(String(m.id)) || [];
      return scores.length >= 2
        ? [{ title: m.title, gap: Math.max(...scores) - Math.min(...scores) }]
        : [];
    })
    .sort((a, b) => b.gap - a.gap);
  const badges = [
    ["Estreia", "Sorteiem o primeiro filme", d.history.length > 0],
    ["Sessão dupla", "Avaliem o mesmo filme", pairs.length > 0],
    ["Gosto duvidoso", "Assistam a três filmes de Sofrimento", bad.length >= 3],
    [
      "Crítica dividida",
      "Deem notas com pelo menos 5 pontos de diferença",
      (pairs[0]?.gap ?? 0) >= 5,
    ],
    [
      "Sobreviventes",
      "Assistam a um filme com nota abaixo de 2",
      bad.some((m) => m.score < 2),
    ],
    [
      "Tapete vermelho",
      "Assistam a uma obra-prima",
      d.seen.some((m) => m.score >= 8.5),
    ],
    ["Na sorte", "Joguem a Roleta Russa", d.history.some((m) => m.russian)],
  ] as const;
  const unlocked = [
    ...new Set([...d.unlocked, ...badges.filter((b) => b[2]).map((b) => b[0])]),
  ];
  return { minutes, bad: bad.length, split: pairs[0], badges, unlocked };
}
