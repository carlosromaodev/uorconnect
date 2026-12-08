const months = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const luandaOffsetMs = 60 * 60 * 1000;

/** "14 Dez" in Luanda time, independent of the browser's locale data. */
export function formatNucleusDay(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const luanda = new Date(date.getTime() + luandaOffsetMs);
  return `${luanda.getUTCDate()} ${months[luanda.getUTCMonth()]}`;
}

/** "14 Dez, 09:12" in Luanda time. */
export function formatNucleusMoment(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const luanda = new Date(date.getTime() + luandaOffsetMs);
  const time = `${String(luanda.getUTCHours()).padStart(2, "0")}:${String(luanda.getUTCMinutes()).padStart(2, "0")}`;
  return `${formatNucleusDay(value)}, ${time}`;
}
