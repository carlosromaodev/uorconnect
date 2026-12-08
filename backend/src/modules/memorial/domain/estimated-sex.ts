/**
 * The student record has no sex field, so the memorial estimates it from the
 * first name. Portuguese and Angolan first names ending in "a" are mostly
 * female; the lists below hold the common exceptions seen in the event data.
 * The result is always presented as an estimate, never as a recorded fact.
 */
export type EstimatedSex = "F" | "M";

const MALE_ENDING_IN_A = new Set([
  "luca", "joshua", "mussa", "nzinga", "garcia", "kiala", "kianda", "ngola", "jonatha", "elia",
  "andrea", "nicola", "sasha", "zacaria", "akira", "jamba", "kalunga", "massanga", "bwanga",
]);

const FEMALE_NOT_ENDING_IN_A = new Set([
  "isabel", "alice", "eliane", "aline", "adelaide", "ester", "esther", "ruth", "rute", "etiene", "mirian", "miriam",
  "simone", "winnie", "elizabeth", "elisabeth", "suzete", "suzeth", "leonor", "abigail", "kelly", "beatriz",
  "deise", "janice", "joice", "conceição", "conceicao", "denise", "karen", "lurdes", "judith", "judite",
  "darlene", "anair", "margareth", "neide", "raquel", "irene", "graziele", "arlete", "naomi", "nelisse",
  "nayole", "amy", "elaine", "lidjane", "déborah", "deborah", "kailane", "juliane", "adjane", "cleo",
  "kiniany", "rosimer", "rosário", "rosario", "inês", "ines", "carmen", "mercedes", "ivone", "yolanda",
  "noémia", "noemi", "evelyn", "jaqueline", "jacqueline", "michele", "michelle", "rachel", "solange",
  "daniele", "danielle", "gabriele", "gabrielle", "pamela", "nicole", "caroline", "christine", "emmanuelle",
  "yasmin", "jasmin", "nadine", "leonilde", "matilde", "clotilde", "isaura", "lucrécia", "glória", "gloria",
  "socorro", "fátima", "fatima", "luz", "liz", "beth", "ingrid", "astrid", "maryse", "annie", "jenny", "betty",
]);

const FEMALE_SUFFIXES = ["iane", "ane", "ete", "eth", "ith", "ine", "elle", "ise"];
const MALE_EXCEPTIONS_TO_FEMALE_SUFFIXES = new Set(["eliseu", "denilson", "aristide", "dione"]);

export function firstNameOf(name?: string | null) {
  return (name ?? "").trim().split(/\s+/)[0]?.toLocaleLowerCase("pt") ?? "";
}

export function estimateSexFromName(name?: string | null): EstimatedSex | null {
  const first = firstNameOf(name).replace(/[^\p{L}]/gu, "");
  if (first.length < 2) return null;
  if (FEMALE_NOT_ENDING_IN_A.has(first)) return "F";
  if (MALE_ENDING_IN_A.has(first)) return "M";
  if (first.endsWith("a")) return "F";
  if (!MALE_EXCEPTIONS_TO_FEMALE_SUFFIXES.has(first) && FEMALE_SUFFIXES.some((suffix) => first.endsWith(suffix))) return "F";
  return "M";
}

export type SexSplit = { female: number; male: number; unknown: number };

export function countBySex(names: Iterable<string | null | undefined>): SexSplit {
  const split: SexSplit = { female: 0, male: 0, unknown: 0 };
  for (const name of names) {
    const sex = estimateSexFromName(name);
    if (sex === "F") split.female += 1;
    else if (sex === "M") split.male += 1;
    else split.unknown += 1;
  }
  return split;
}
