import type { Movie } from "./rules.ts";

export const lines = [
  "A gravidade pediu demissão.",
  "Os figurantes já sabem a coreografia.",
  "O herói ainda nem tirou os óculos.",
  "Uma explosão em câmera lenta, por favor.",
  "O carro de fuga acabou de decolar.",
];
export const indianEvents = [
  "Entrada em câmera lenta",
  "Carro voador",
  "Dança surpresa",
  "Óculos em destaque",
  "Herói contra dez",
  "Explosão ao fundo",
  "Vilão gargalha",
  "Zoom dramático",
  "Golpe impossível",
  "Vento no cabelo",
  "Mudança de figurino",
  "Perseguição de moto",
  "Salto sem gravidade",
  "Refrão contagiante",
  "Reviravolta familiar",
  "Briga no mercado",
  "Veículo capota",
  "Herói sai ileso",
];
export function spectacle(m: Movie) {
  const text = (m.title + " " + (m.plot || ""))
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  if (
    /\b(superpoderes|superpowers?|super.hero\w*|gravidade|gravity|voadores?|flying|robos?|robots?|mutantes?|vfx|cgi|efeitos especiais|special effects)\b/.test(
      text,
    )
  )
    return "Poderes e efeitos especiais";
  if (
    /\b(explos\w+|perseguicao|chase|stunts?|acrobacias?|lutas?|combat\w*|batalhas?|battles?|martial arts|artes marciais)\b/.test(
      text,
    )
  )
    return "Ação e acrobacias";
  if (
    /Action|Ação|Fantasy|Fantasia|Science Fiction|Ficção científica/.test(
      m.genres,
    )
  )
    return "Ação ou fantasia";
  return "";
}
export function casinoTier(n: number) {
  if (n < 2)
    return {
      label: "Jackpot do caos",
      color: "#ffca57",
      motion: "zoom",
      notes: [294, 330, 370, 440, 587, 740, 880],
    };
  if (n < 3.5)
    return {
      label: "Gravidade em greve",
      color: "#ed9bff",
      motion: "tilt",
      notes: [440, 494, 587, 494, 740],
    };
  if (n <= 4.5)
    return {
      label: "Explosão em câmera lenta",
      color: "#ff975a",
      motion: "drop",
      notes: [294, 370, 440, 588],
    };
  return {
    label: "Sessão masala",
    color: "#ffe395",
    motion: "rise",
    notes: [370, 494, 440, 587],
  };
}
