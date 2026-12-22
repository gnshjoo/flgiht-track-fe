// Top-down plane silhouette (nose up)
export const PLANE_PATH =
  "M16 2 C 15.4 2 14.8 2.7 14.6 4 L 14 10 L 2 15.5 L 2 17.5 L 14 15 L 13.7 22 L 9.5 24 L 9.5 25.5 L 16 24 L 22.5 25.5 L 22.5 24 L 18.3 22 L 18 15 L 30 17.5 L 30 15.5 L 18 10 L 17.4 4 C 17.2 2.7 16.6 2 16 2 Z";

export type AircraftKind = "heavy" | "jet" | "regional" | "prop" | "light" | "heli";

// Silhouettes in a 32×32 box, nose up. `scale` sizes them against the jet so a 747 reads bigger than a Cessna.
export const SHAPES: Record<AircraftKind, { path: string; scale: number }> = {
  heavy: {
    path: "M16 1c-.9 0-1.6 1-1.8 2.6L14 10 1.5 17v2.2L14 16l-.3 7.5L9 26v1.8l7-1.5 7 1.5V26l-4.7-2.5L18 16l12.5 3.2V17L18 10l-.2-6.4C17.6 2 16.9 1 16 1Z",
    scale: 1.25,
  },
  jet: { path: PLANE_PATH, scale: 1 },
  regional: {
    path: "M16 2c-.6 0-1.1.7-1.3 2L14.4 11 4 15.5V17.3L14.4 15l.1 6.2H12.4v3.2h1.9l-.1 1.2L9 27v1.6l7-1 7 1V27l-5.2-1.4-.1-1.2h1.9v-3.2h-2.1l.1-6.2L28 17.3v-1.8L17.6 11l-.3-7C17.1 2.7 16.6 2 16 2Z",
    scale: 0.85,
  },
  prop: {
    path: "M16 2c.9 0 1.5 1 1.5 2.5V11H29v3H17.5v10l4.5 1v2.5L16 26.5l-6 1V25l4.5-1V14H3v-3h11.5V4.5C14.5 3 15.1 2 16 2ZM8 7.5h2V11H8zM22 7.5h2V11h-2z",
    scale: 0.95,
  },
  light: {
    path: "M16 4c.9 0 1.4.8 1.4 2v5H28v2.6H17.4V23l3.6.8V26H11v-2.2l3.6-.8v-9.4H4V11h10.6V6c0-1.2.5-2 1.4-2ZM12.5 2.6h7v1.2h-7z",
    scale: 0.75,
  },
  heli: {
    path: "M5 4 28 27l-1 1L4 5zM27 4l1 1L5 28l-1-1zM16 8.5c2.5 0 4 2.6 4 6s-1.5 6-4 6-4-2.6-4-6 1.5-6 4-6ZM15.2 20h1.6v8.5h-1.6zM12.5 27.5h7v1.5h-7z",
    scale: 0.95,
  },
};

const KIND_BY_TYPE: [RegExp, AircraftKind][] = [
  [/^(A30|A310|A33|A34|A35|A38|B74|B76|B77|B78|IL96|MD11|DC10|L101|A124|A225|C5)/, "heavy"],
  [/^(CRJ|E1[3-9]\d|E75|E17|E19|E29|E35|E45|SU95|RJ\d|B46|F70|F100|BCS)/, "regional"],
  [/^(AT[4-7]|DH8|DHC|SF34|JS[34]|D328|B190|BE[129]|C208|PC12|PC6|AN2[4-8]|L410|SW4|E120|F50|C130|Y12|MA60|TBM)/, "prop"],
  [/^(H\d|EC\d|AS\d|S7\d|S6\d|S9\d|B0[56]|B4\d|R22|R44|R66|A1[0-9]\d|AW\d|MI\d|KA\d|BK17|NH90|UH|CH\d|AH\d)/, "heli"],
  [/^(C1\d\d|C2[0-2]\d|PA\d|SR2|DA[2-6]|P28|M20|BE3|BE[56]|G1|TOBA|DR40|C42|AC11)/, "light"],
];

export const aircraftKind = (typeCode: string | null | undefined): AircraftKind =>
  KIND_BY_TYPE.find(([re]) => typeCode && re.test(typeCode))?.[1] ?? "jet";
