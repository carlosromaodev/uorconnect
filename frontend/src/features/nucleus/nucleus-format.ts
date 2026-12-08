const invitationDateFormat = new Intl.DateTimeFormat("pt-AO", {
  day: "numeric",
  month: "short",
  timeZone: "Africa/Luanda",
});

export function formatNucleusDay(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = invitationDateFormat.formatToParts(date);
  const day = parts.find(part => part.type === "day")?.value ?? "";
  const month = parts.find(part => part.type === "month")?.value.replace(".", "") ?? "";
  return `${day} ${month.charAt(0).toUpperCase()}${month.slice(1)}`;
}
