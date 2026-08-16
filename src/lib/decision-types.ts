/**
 * Pure constants for the decision log, safe to import from client components.
 * Anything that touches the database lives in `decisions.ts`.
 */
export const VERDICTS = ["measuring", "worked", "failed", "reforecast"] as const;
export type Verdict = (typeof VERDICTS)[number];

export const VERDICT_LABELS: Record<Verdict, string> = {
  measuring: "Still measuring",
  worked: "Worked — kept",
  failed: "Did not work",
  reforecast: "Reforecast",
};

export const VERDICT_CHIP: Record<Verdict, string> = {
  measuring: "n",
  worked: "g",
  failed: "c",
  reforecast: "w",
};
