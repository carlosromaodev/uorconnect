export const PUBLIC_FAIR_REGISTRATION = "https://uorconnect.space/inscricao";

export const registrationInviteMessage =
  "Já fiz a minha inscrição na Feira da UÓR! Tens um projecto, negócio ou produto para apresentar? " +
  "Inscreve-te também pelo UOR Connect: " + PUBLIC_FAIR_REGISTRATION;

export const whatsappRegistrationShare = "https://wa.me/?text=" + encodeURIComponent(registrationInviteMessage);

type ShareProofFields = {
  name: string;
  referenceCode: string;
  typeLabel: string;
  createdAt: string;
};

export function getShareProofFields(receipt: ShareProofFields): ShareProofFields {
  return {
    name: receipt.name,
    referenceCode: receipt.referenceCode,
    typeLabel: receipt.typeLabel,
    createdAt: receipt.createdAt,
  };
}

const dateFormat = new Intl.DateTimeFormat("pt-AO", {
  timeZone: "Africa/Luanda", day: "2-digit", month: "long", year: "numeric",
});

function capText(context: CanvasRenderingContext2D, text: string, width: number) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (context.measureText(normalized).width <= width) return normalized;
  const chars = Array.from(normalized);
  while (chars.length && context.measureText(chars.join("") + "…").width > width) chars.pop();
  return chars.join("").trimEnd() + "…";
}

export async function renderShareProof(fields: ShareProofFields) {
  const { name, referenceCode, typeLabel, createdAt } = getShareProofFields(fields);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 680;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível preparar a imagem.");

  ctx.fillStyle = "#f7f4ef";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fffdfa";
  ctx.fillRect(48, 48, 984, 584);
  ctx.strokeStyle = "#e3ded6";
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, 984, 584);
  ctx.fillStyle = "#994927";
  ctx.fillRect(48, 48, 984, 9);
  ctx.font = "600 25px Lexend, sans-serif";
  ctx.fillText("UOR CONNECT  ·  FEIRA DA UÓR", 88, 111);
  ctx.fillStyle = "#14171c";
  ctx.font = "600 51px Lexend, sans-serif";
  ctx.fillText("Inscrição registada", 88, 200);
  ctx.fillStyle = "#5d6570";
  ctx.font = "400 25px Lexend, sans-serif";
  ctx.fillText(capText(ctx, typeLabel, 872), 88, 251);
  ctx.fillStyle = "#14171c";
  ctx.font = "500 40px Lexend, sans-serif";
  ctx.fillText(capText(ctx, name, 902), 88, 312);
  ctx.strokeStyle = "#e3ded6";
  ctx.beginPath();
  ctx.moveTo(88, 356);
  ctx.lineTo(992, 356);
  ctx.stroke();
  ctx.fillStyle = "#5d6570";
  ctx.font = "400 23px Lexend, sans-serif";
  ctx.fillText("Referência", 88, 410);
  ctx.fillText("Data da inscrição", 562, 410);
  ctx.fillStyle = "#14171c";
  ctx.font = "600 27px Lexend, sans-serif";
  ctx.fillText(capText(ctx, referenceCode, 450), 88, 453);
  const date = new Date(createdAt);
  ctx.fillText(Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date), 562, 453);
  ctx.fillStyle = "#994927";
  ctx.font = "500 26px Lexend, sans-serif";
  ctx.fillText("Inscreve-te em uorconnect.space/inscricao", 88, 541);
  ctx.fillStyle = "#5d6570";
  ctx.font = "400 19px Lexend, sans-serif";
  ctx.fillText("Resumo para partilha. Não substitui o comprovativo oficial em PDF.", 88, 585);

  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
    (result) => result ? resolve(result) : reject(new Error("Não foi possível preparar a imagem.")),
    "image/png",
  ));
  const ref = referenceCode.toLowerCase().replace(/[^a-z0-9-]/g, "") || "feira";
  return new File([blob], "inscricao-" + ref + ".png", { type: "image/png" });
}

