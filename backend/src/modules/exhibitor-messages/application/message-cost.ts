/** Regras puras do preço das mensagens pagas dos expositores. O cliente mostra, o servidor decide. */
export type MessageChannel = "SMS" | "WHATSAPP";

const GSM = /^[@£$¥èéùìòÇ\nØøÅå_ÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà]*$/;

export type MessagePerson = { name?: string | null; course?: string | null; classCode?: string | null };

export function renderExhibitorMessage(template: string, person: MessagePerson) {
  const first = (person.name ?? "").trim().split(/\s+/)[0] || "estudante";
  return template
    .replace(/\{nome\}/gi, first)
    .replace(/\{curso\}/gi, person.course?.trim() || "o teu curso")
    .replace(/\{turma\}/gi, person.classCode?.trim() || "a tua turma")
    .trim();
}

/** Número de SMS que um texto ocupa. Um texto com acentos fora do alfabeto GSM leva 70 letras. */
export function smsParts(text: string) {
  const gsm = GSM.test(text);
  const length = text.length;
  if (length <= (gsm ? 160 : 70)) return 1;
  return Math.ceil(length / (gsm ? 153 : 67));
}

/** O preço soma as partes de cada pessoa, porque o nome e o curso mudam o tamanho do texto. */
export function quoteMessage(input: {
  channel: MessageChannel;
  message: string;
  people: MessagePerson[];
  unitPrice: number;
}) {
  const units = input.people.reduce(
    (sum, person) => sum + (input.channel === "SMS" ? smsParts(renderExhibitorMessage(input.message, person)) : 1),
    0,
  );
  return { recipients: input.people.length, units, total: units * input.unitPrice };
}

/** Telefone angolano em formato 9XXXXXXXX, ou null. */
export function normalizeAngolanPhone(value?: string | null) {
  let digits = (value ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (digits.length === 12 && digits.startsWith("244")) digits = digits.slice(3);
  return /^9\d{8}$/.test(digits) ? digits : null;
}

export type AudienceGroup = { course: string; classCode?: string | null };

export function matchesAudience(person: MessagePerson, groups: AudienceGroup[]) {
  const course = (person.course ?? "").trim();
  const classCode = (person.classCode ?? "").trim();
  return groups.some((group) => group.course === course
    && (group.classCode === undefined || group.classCode === null || group.classCode === classCode));
}
