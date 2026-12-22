export const events = [
  "CGI duvidoso",
  "Atuação forçada",
  "Furo no roteiro",
  "Explosão gratuita",
  "Vilão explica o plano",
  "Física impossível",
  "Diálogo vergonhoso",
  "Câmera lenta",
  "Final sem sentido",
  "Grito exagerado",
  "Peruca óbvia",
  "Objeto muda de lugar",
  "Música fora de hora",
  "Susto previsível",
  "Luta mal ensaiada",
  "Romance do nada",
  "Dublê visível",
  "Herói indestrutível",
];
export const tasks = [
  "paga o lanche da próxima sessão",
  "imita a pior atuação do filme",
  "inventa uma sinopse que faça o filme parecer bom",
  "narra um trailer de 20 segundos para esse filme",
  "prepara a pipoca na próxima sessão",
  "dá um discurso de agradecimento pelo prêmio de pior filme",
];
export type Session = {
  cells: number[];
  marks: number[];
  task: number;
  loser?: number;
};
export function newSession(): Session {
  const bag = events.map((_, i) => i);
  return {
    cells: Array.from(
      { length: 9 },
      () => bag.splice(Math.floor(Math.random() * bag.length), 1)[0],
    ),
    marks: [],
    task: Math.floor(Math.random() * tasks.length),
  };
}
const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
export function completed(marks: number[]) {
  return lines.filter((line) => line.every((i) => marks.includes(i)));
}
export function pain(score: number) {
  return Math.min(10, Math.max(0, Math.round((10 - score) * 10) / 10));
}
