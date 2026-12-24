const categories = {
  flatrate: "Assinatura",
  free: "Grátis",
  ads: "Grátis com anúncios",
  rent: "Aluguel",
  buy: "Compra",
};
type Service = { provider_name: string; logo_path?: string };
export function offers(
  br?: Partial<Record<keyof typeof categories, Service[]>>,
) {
  return Object.entries(categories).flatMap(([key, label]) => {
    const rows = br?.[key as keyof typeof categories] ?? [];
    const unique = new Map(
      rows
        .filter((row) => row.provider_name)
        .map((row) => [row.provider_name, row]),
    );
    return unique.size ? [{ label, services: [...unique.values()] }] : [];
  });
}
export function unanimous(
  players: Record<string, string>,
  votes: Record<string, boolean>,
) {
  const ids = Object.keys(players);
  return ids.length > 0 && ids.every((id) => votes[id] === true);
}

// A split majority only closes once every current player has voted.
// The server alone settles ties and early rejection.
export function approved(
  players: Record<string, string>,
  votes: Record<string, boolean>,
  tie: boolean | null | undefined,
) {
  if (tie != null) return tie;
  const ids = Object.keys(players);
  return (
    ids.every((id) => typeof votes[id] === "boolean") &&
    ids.filter((id) => votes[id] === true).length * 2 > ids.length
  );
}
