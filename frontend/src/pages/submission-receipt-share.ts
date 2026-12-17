export const PUBLIC_FAIR_REGISTRATION = "https://uorconnect.space/inscricao";
export const registrationInviteMessage =
  "Já fiz a minha inscrição na Feira da UÓR! Tens um projecto, negócio ou produto para apresentar? Inscreve-te também pelo UÓR Connect.";
type ShareProofFields = { name: string; referenceCode: string; typeLabel: string; createdAt: string };
export function getShareProofFields(r: ShareProofFields): ShareProofFields {
  return { name: r.name, referenceCode: r.referenceCode, typeLabel: r.typeLabel, createdAt: r.createdAt };
}
export function makeProofShareData(file: File): ShareData {
  return { files: [file], text: registrationInviteMessage };
}
const dateFormat = new Intl.DateTimeFormat("pt-PT", {
  timeZone:"Africa/Luanda", day:"2-digit", month:"2-digit", year:"numeric",
  hour:"2-digit", minute:"2-digit", hourCycle:"h23",
});
function applyFont(ctx: CanvasRenderingContext2D, px: number, weight = 600) {
  ctx.font = weight + " " + px + "px Lexend, Arial, sans-serif";
}
function splitMeasured(ctx: CanvasRenderingContext2D, value: string, width: number) {
  const out:string[]=[]; let line="";
  for (const word of value.split(" ")) {
    const next=(line+" "+word).trim();
    if (ctx.measureText(next).width<=width) { line=next; continue; }
    if(line) out.push(line); line="";
    for(const char of Array.from(word)) {
      if(line && ctx.measureText(line+char).width>width) {out.push(line);line=char;}
      else line+=char;
    }
  }
  if(line) out.push(line);
  return out;
}
export function fitProofText(ctx: CanvasRenderingContext2D, raw:string, width:number, maxLines:number, start:number, min:number) {
  const text=Array.from(String(raw ?? "").replace(/\s+/gu," ").trim()).slice(0,320).join("") || "—";
  for(let px=start;px>=min;px-=.5) {
    applyFont(ctx,px);
    const lines=splitMeasured(ctx,text,width);
    if(lines.length<=maxLines) return {px,lines};
  }
  applyFont(ctx,min);
  const lines=splitMeasured(ctx,text,width).slice(0,maxLines);
  const last=Array.from(lines[lines.length-1]||"");
  while(last.length&&ctx.measureText(last.join("").trimEnd()+"…").width>width)last.pop();
  lines[lines.length-1]=last.join("").trimEnd()+"…";
  return {px:min,lines};
}
function draw(ctx:CanvasRenderingContext2D, value:string, x:number, y:number, w:number, lines:number, max:number,min:number,align:CanvasTextAlign="left",color="#14171c") {
  const result=fitProofText(ctx,value,w,lines,max,min);
  ctx.textAlign=align;ctx.fillStyle=color;ctx.textBaseline="alphabetic";
  result.lines.forEach((v,i)=>ctx.fillText(v,x,y+i*(result.px+2)));
}
let background:Promise<HTMLImageElement>|undefined;
function getBackground() {
  return background ??= new Promise((res,rej) => {
    const image = new Image();
    image.onload=()=>res(image);
    image.onerror=()=>{background=undefined;rej(new Error("Não foi possível carregar o talão."));};
    image.src="/bilhete/base-partilha.png";
  });
}
export async function renderShareProof(input:ShareProofFields) {
  const fields=getShareProofFields(input);
  const [asset]=await Promise.all([getBackground(),document.fonts?.load("600 12px Lexend").catch(()=>[])]);
  const canvas=document.createElement("canvas");
  canvas.width=asset.naturalWidth;canvas.height=asset.naturalHeight;
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Não foi possível preparar a imagem.");
  ctx.scale(canvas.width/661,canvas.height/234);
  ctx.drawImage(asset,0,0,661,234);
  draw(ctx,fields.name,21,162,437,3,13,9.5);
  draw(ctx,fields.referenceCode,468,99,143,2,10.5,8,"right");
  draw(ctx,fields.referenceCode,500,174,112,2,9,7.5,"left","#fff8ed");
  const date=new Date(fields.createdAt);
  const when=Number.isNaN(date.getTime())?"—":dateFormat.format(date).replace(", "," · ");
  draw(ctx,when,21,223,146,1,9.5,8);
  draw(ctx,fields.typeLabel,175,223,143,1,9.5,8);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(result=>result?resolve(result):reject(new Error("Não foi possível preparar a imagem.")),"image/png"));
  return new File([blob],"uor-connect-inscricao.png",{type:"image/png"});
}


