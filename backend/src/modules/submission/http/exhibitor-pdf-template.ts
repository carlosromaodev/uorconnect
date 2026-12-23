import { escapeHtml, formatDateLabel } from "../../reports/http/pdf-report.utils";
import type { ExhibitorPdfData, ExhibitorPdfPassRender, ExhibitorPassTheme } from "./exhibitor-pdf";
import { DM_SANS_WOFF2_BASE64 } from "./exhibitor-pdf-fonts";

/*
 * Manual do expositor (A4) + passes CR-80 frente/verso.
 * Identidade UOR Connect: verde-petróleo #223d42, laranja #fd8305, verde #4aa391,
 * DM Sans embutida no documento (não depende de internet no servidor).
 */

const BRAND = {
  ink: "#10242a",
  teal: "#223d42",
  tealDeep: "#14292d",
  green: "#4aa391",
  orange: "#fd8305",
  orangeSoft: "#fff3e3",
  greenSoft: "#e9f5f2",
  muted: "#5b6b72",
  line: "#e2e9e7",
  soft: "#f4f7f6",
};

type IconName =
  | "calendar" | "pin" | "clock" | "check" | "users" | "qr" | "phone" | "message" | "star" | "printer"
  | "scissors" | "alert" | "bolt" | "laptop" | "badge" | "trophy" | "smile" | "vote" | "flag" | "mic"
  | "eye" | "flame" | "globe" | "book" | "shield" | "link" | "box" | "id";

const ICONS: Record<IconName, string> = {
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h1M20 14h1"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  star: '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
  printer: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/>',
  alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/>',
  bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  laptop: '<rect x="4" y="4" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
  badge: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8 17c.8-1.6 2.2-2.4 4-2.4s3.2.8 4 2.4M10 3v2h4V3"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  vote: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m8 12 3 3 5-6"/>',
  flag: '<path d="M4 22V4M4 4h12l-2 4 2 4H4"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  flame: '<path d="M12 2c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  id: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2.5"/><path d="M14 10h5M14 14h3"/>',
};

function icon(name: IconName, className = "ico") {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

function e(value: string | null | undefined) {
  return escapeHtml(value ?? "");
}

function shortUrl(value: string) {
  try {
    const url = new URL(value);
    return `${url.hostname.replace(/^www\./i, "")}${url.pathname}`.replace(/\/$/, "");
  } catch {
    return value.replace(/^https?:\/\//i, "").replace(/\/$/, "");
  }
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "U";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}

function brandMark(logoDataUri: string | null, variant: "light" | "dark" = "light") {
  if (logoDataUri) {
    return `<span class="brand-chip ${variant === "dark" ? "brand-chip-dark" : ""}"><img src="${logoDataUri}" alt="UOR Connect" /></span>`;
  }
  return `<span class="brand-fallback ${variant === "dark" ? "on-dark" : ""}"><b>UOR</b><span>UOR Connect<small>Universidade Óscar Ribas</small></span></span>`;
}

function bullets(items: string[]) {
  return `<ul class="bullets">${items.map((item) => `<li>${icon("check", "ico tick")}<span>${e(item)}</span></li>`).join("")}</ul>`;
}

type PageChrome = {
  data: ExhibitorPdfData;
  logoDataUri: string | null;
  pageNumber: number;
  totalPages: number;
  section: string;
};

function pageHeader(chrome: PageChrome) {
  return `
    <header class="pg-header">
      ${brandMark(chrome.logoDataUri)}
      <div class="pg-header-meta">
        <strong>${e(chrome.section)}</strong>
        <span>${e(chrome.data.evento)} · Manual do Expositor</span>
      </div>
    </header>`;
}

function pageFooter(chrome: PageChrome) {
  return `
    <footer class="pg-footer">
      <span><b>UOR Connect</b> · ${e(chrome.data.titulo)} · ${e(chrome.data.referencia)}</span>
      <span class="pg-num">${String(chrome.pageNumber).padStart(2, "0")} <i>/</i> ${String(chrome.totalPages).padStart(2, "0")}</span>
    </footer>`;
}

function sectionIntro(params: { kicker: string; title: string; lead: string; aside?: string }) {
  return `
    <div class="intro">
      <div>
        <p class="kicker">${e(params.kicker)}</p>
        <h1>${e(params.title)}</h1>
        <p class="lead">${e(params.lead)}</p>
      </div>
      ${params.aside ? `<p class="intro-aside">${params.aside}</p>` : ""}
    </div>`;
}

/* ----------------------------------------------------------------------------------------------
 * Página 1 — Capa
 * -------------------------------------------------------------------------------------------- */
function coverPage(params: BuildParams, chrome: PageChrome, toc: Array<{ label: string; page: number }>) {
  const d = params.data;
  const members = d.membros.length > 0 ? d.membros.join(", ") : "Participação individual";
  const needs = d.necessidades.length > 0 ? d.necessidades.join(", ") : "Sem requisitos adicionais registados";
  const facts: Array<[string, string]> = [
    ["Representante", d.nome],
    ["Número de estudante", d.numero],
    ["Curso", d.curso],
    ["Tipo / Área", `${d.tipo} · ${d.area}`],
    ["Equipa", members],
    ["Requisitos do stand", needs],
  ];

  return `
  <section class="page cover">
    <div class="cover-band">
      <div class="cover-dots"></div>
      <div class="cover-top">
        ${brandMark(params.logoDataUri)}
        <span class="cover-doc">${icon("badge", "ico")} Manual do Expositor</span>
      </div>
      <div class="cover-event">
        <p class="cover-event-name">${e(d.evento)}</p>
        <div class="cover-event-meta">
          <span>${icon("calendar")} ${e(d.dataEvento)}</span>
          <span>${icon("pin")} ${e(d.localEvento)}</span>
        </div>
      </div>
      <div class="cover-hero">
        <p class="cover-eyebrow">${e(d.approvedLabel)}</p>
        <h1>${e(d.titulo)}</h1>
        <p class="cover-by">Apresentado por <b>${e(d.nome)}</b></p>
      </div>
    </div>

    <div class="cover-body">
      <div class="cover-facts">
        <p class="label-strong">${e(d.coverEyebrow)}</p>
        <dl>
          ${facts.map(([label, value]) => `<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`).join("")}
        </dl>
        <p class="cover-about"><b>Sobre o ${e(d.subjectLabel)}.</b> ${e(d.description)}</p>
      </div>

      <aside class="qr-card">
                <span class="qr-scissors">${icon("scissors")}</span>
        <div class="qr-card-inner">
          <div class="qr-card-head">
            <span>${icon("qr")}</span>
            <div><strong>${e(d.qrLabel)}</strong><small>${e(d.referencia)}</small></div>
          </div>
          <div class="qr-frame"><img src="${params.qrDataUri}" alt="${e(d.qrLabel)}" /></div>
          <p class="qr-purpose">${e(d.qrPurpose)}</p>
          <p class="qr-url">${e(shortUrl(d.link))}</p>
        </div>
      </aside>
    </div>

    <div class="cover-bottom">
      <div class="toc">
        <p class="label-strong">Neste manual</p>
        <ol>
          ${toc.map((item) => `<li><span>${e(item.label)}</span><i></i><b>${String(item.page).padStart(2, "0")}</b></li>`).join("")}
        </ol>
      </div>
      <div class="cover-howto">
        <p class="label-strong">Como usar o cartão</p>
        <div class="howto-steps">
          <div>${icon("printer")}<span>Imprime a cores, em escala 100%.</span></div>
          <div>${icon("scissors")}<span>Recorta pela linha tracejada, sem tocar no código.</span></div>
          <div>${icon("eye")}<span>Deixa-o visível na mesa durante toda a exposição.</span></div>
        </div>
      </div>
    </div>

    <footer class="pg-footer cover-footer">
      <span>Documento oficial do expositor · gerado em ${e(formatDateLabel(params.generatedAt))}</span>
      <span class="pg-num">01 <i>/</i> ${String(chrome.totalPages).padStart(2, "0")}</span>
    </footer>
  </section>`;
}

/* ----------------------------------------------------------------------------------------------
 * Página 2 — Plano do dia
 * -------------------------------------------------------------------------------------------- */
function planPage(params: BuildParams, chrome: PageChrome) {
  const d = params.data;
  const needs = d.necessidades.length > 0 ? d.necessidades.join(", ") : "mesa e painel";
  const phases: Array<{ icon: IconName; tag: string; title: string; items: string[] }> = [
    {
      icon: "calendar",
      tag: "Antes da feira",
      title: "Preparar",
      items: [
        "Confirmar todos os membros da equipa na Minha Área.",
        "Criar a pergunta do desafio e enviá-la para aprovação da organização.",
        "Imprimir o cartão QR e os passes deste manual e testar a leitura.",
      ],
    },
    {
      icon: "pin",
      tag: "Na chegada",
      title: "Montar",
      items: [
        "Chegar com antecedência para validar a presença.",
        "Levar identificação académica ou o número de estudante.",
        `Confirmar com a organização: ${needs}.`,
      ],
    },
    {
      icon: "users",
      tag: "Durante a exposição",
      title: "Apresentar",
      items: [
        "Manter o QR Code sempre visível e a mesa organizada.",
        `Receber ${d.technicalUsageAudience} com clareza e cordialidade.`,
        "Encerrar cada conversa com o convite para ler o QR.",
      ],
    },
    {
      icon: "flag",
      tag: "No fecho",
      title: "Encerrar",
      items: [
        "Não deixar a bancada sem ninguém em períodos de maior movimento.",
        "Comunicar falhas técnicas à organização assim que aconteçam.",
        "Deixar o espaço limpo e arrumado.",
      ],
    },
  ];

  const kit: Array<{ icon: IconName; label: string }> = [
    { icon: "bolt", label: "Carregadores, cabos e adaptadores" },
    { icon: "laptop", label: "Protótipo, demonstração ou materiais de apoio" },
    { icon: "qr", label: "Cartão QR impresso e testado" },
    { icon: "badge", label: "Passes da equipa, recortados" },
    { icon: "id", label: "Identificação académica" },
  ];

  return `
  <section class="page">
    ${pageHeader(chrome)}
    ${sectionIntro({
      kicker: "Plano do dia",
      title: "Do planeamento ao fecho do stand",
      lead: "Quatro momentos, por ordem. Se cada um estiver cumprido, a equipa chega à feira sem bloqueios e concentra-se no que interessa: apresentar o trabalho.",
    })}
    <div class="plan-grid">
      <ol class="timeline">
        ${phases.map((phase, index) => `
          <li class="phase">
            <div class="phase-marker"><span>${icon(phase.icon)}</span>${index < phases.length - 1 ? "<i></i>" : ""}</div>
            <div class="phase-card">
              <p class="phase-tag">${String(index + 1).padStart(2, "0")} · ${e(phase.tag)}</p>
              <h2>${e(phase.title)}</h2>
              ${bullets(phase.items)}
            </div>
          </li>`).join("")}
      </ol>

      <aside class="plan-side">
        <div class="panel">
          <h3>${icon("box")} Leva contigo</h3>
          <ul class="kit">
            ${kit.map((item) => `<li><span>${icon(item.icon)}</span>${e(item.label)}</li>`).join("")}
          </ul>
        </div>
        <div class="panel panel-alert">
          <h3>${icon("alert")} ${e(d.alertTitle)}</h3>
          <p>${e(d.alertText)}</p>
        </div>
        <div class="panel panel-teal">
          <h3>${icon("star")} Postura do expositor</h3>
          ${bullets([
            "Cordial, objetivo e profissional.",
            "Representar a equipa e o curso com rigor.",
            "Linguagem simples e exemplos concretos.",
          ])}
        </div>
      </aside>
    </div>
    ${pageFooter(chrome)}
  </section>`;
}

/* ----------------------------------------------------------------------------------------------
 * Página 3 — A visita ao stand (fluxo + pitch + planta do stand)
 * -------------------------------------------------------------------------------------------- */
function standLayoutSvg() {
  const o = BRAND.orange;
  const t = BRAND.teal;
  const g = BRAND.green;
  return `
  <svg class="stand-svg" viewBox="0 0 320 210" role="img" aria-label="Planta sugerida do stand">
    <defs>
      <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0 0 10 5 0 10z" fill="${BRAND.muted}"/>
      </marker>
    </defs>
    <rect x="0" y="0" width="320" height="210" rx="12" fill="${BRAND.soft}"/>
    <!-- painel -->
    <rect x="40" y="18" width="240" height="14" rx="4" fill="${t}"/>
    <text x="160" y="28" text-anchor="middle" font-size="8" fill="#fff" font-weight="700" letter-spacing=".6">PAINEL / BANNER DO PROJETO</text>
    <!-- equipa -->
    <circle cx="110" cy="56" r="10" fill="${g}" opacity=".9"/><circle cx="210" cy="56" r="10" fill="${g}" opacity=".9"/>
    <text x="160" y="47" text-anchor="middle" font-size="8" fill="${BRAND.muted}">equipa atrás da mesa</text>
    <!-- mesa -->
    <rect x="50" y="76" width="220" height="62" rx="6" fill="#fff" stroke="${t}" stroke-width="1.5"/>
    <rect x="135" y="88" width="50" height="32" rx="3" fill="${BRAND.greenSoft}" stroke="${g}"/>
    <text x="160" y="107" text-anchor="middle" font-size="8" fill="${t}" font-weight="700">demo</text>
    <!-- cartão QR -->
    <rect x="66" y="112" width="30" height="20" rx="2" fill="${o}"/>
    <rect x="71" y="116" width="12" height="12" fill="#fff"/>
    <text x="81" y="152" text-anchor="middle" font-size="8" fill="${o}" font-weight="700">cartão QR</text>
    <line x1="81" y1="144" x2="81" y2="134" stroke="${o}" stroke-width="1" marker-end="url(#arr)"/>
    <!-- visitante -->
    <circle cx="160" cy="186" r="10" fill="${o}" opacity=".9"/>
    <text x="178" y="190" font-size="8" fill="${BRAND.muted}">visitante</text>
    <line x1="160" y1="174" x2="160" y2="142" stroke="${BRAND.muted}" stroke-width="1" stroke-dasharray="3 3" marker-end="url(#arr)"/>
    <!-- distância de leitura -->
    <line x1="232" y1="142" x2="232" y2="182" stroke="${BRAND.muted}" stroke-width="1" marker-start="url(#arr)" marker-end="url(#arr)"/>
    <text x="240" y="166" font-size="8" fill="${BRAND.ink}" font-weight="700">30–80 cm</text>
    <text x="240" y="176" font-size="7" fill="${BRAND.muted}">leitura do QR</text>
  </svg>`;
}

function visitPage(params: BuildParams, chrome: PageChrome) {
  const d = params.data;
  const steps: Array<{ icon: IconName; title: string; text: string }> = [
    { icon: "smile", title: "Acolher", text: "Cumprimenta e pergunta o curso de quem chega." },
    { icon: "mic", title: "Apresentar", text: "Problema, solução e impacto em cerca de um minuto." },
    { icon: "laptop", title: "Demonstrar", text: "Mostra o que já funciona, não o que falta fazer." },
    d.competitionEligible
      ? { icon: "vote", title: "Converter", text: "No fim, mostra o QR de votação no telemóvel." }
      : { icon: "qr", title: "Ligar", text: "Convida a ler o QR para ver a página do expositor." },
    { icon: "message", title: "Desafio", text: "O estudante responde à pergunta e soma pontos." },
  ];
  const pitch = [
    { time: "0–15 s", title: "O problema", text: "Que situação real o projeto resolve e para quem." },
    { time: "15–40 s", title: "A solução", text: "Como funciona, mostrada na demonstração." },
    { time: "40–60 s", title: "O impacto", text: "O que muda para quem usa, e o convite ao QR." },
  ];

  return `
  <section class="page">
    ${pageHeader(chrome)}
    ${sectionIntro({
      kicker: "No stand",
      title: "Como conduzir uma visita",
      lead: "Cada visita segue o mesmo percurso curto. Repetir este ritmo deixa a apresentação clara para quem chega e transforma o interesse em interação registada no UOR Connect.",
    })}

    <ol class="flow">
      ${steps.map((step, index) => `
        <li>
          <span class="flow-icon">${icon(step.icon)}<b>${index + 1}</b></span>
          <strong>${e(step.title)}</strong>
          <p>${e(step.text)}</p>
        </li>`).join("")}
    </ol>

    <div class="visit-grid">
      <div class="panel">
        <h3>${icon("mic")} Pitch de 60 segundos</h3>
        <div class="pitch">
          ${pitch.map((item) => `
            <div class="pitch-row">
              <span class="pitch-time">${e(item.time)}</span>
              <div><strong>${e(item.title)}</strong><p>${e(item.text)}</p></div>
            </div>`).join("")}
        </div>
        <p class="hint">Prepara a pergunta do desafio a partir do que explicas aqui: quem ouviu a apresentação deve conseguir responder.</p>
      </div>
      <div class="panel">
        <h3>${icon("pin")} Planta sugerida do stand</h3>
        ${standLayoutSvg()}
        <p class="hint">O cartão QR fica na frente da mesa, do lado do visitante, sem objetos à volta.</p>
      </div>
    </div>

    <div class="do-dont">
      <div class="panel panel-do">
        <h3>${icon("check")} Fazer</h3>
        ${bullets([
          "Explicar problema, solução e impacto.",
          "Usar exemplos concretos do curso.",
          "Mostrar o QR só no fim da explicação.",
        ])}
      </div>
      <div class="panel panel-dont">
        <h3>${icon("alert")} Evitar</h3>
        ${bullets([
          "Esconder o QR com objetos ou reflexos.",
          "Deixar a bancada abandonada.",
          "Pedir votos sem apresentar o projeto.",
        ])}
      </div>
    </div>
    ${pageFooter(chrome)}
  </section>`;
}

/* ----------------------------------------------------------------------------------------------
 * Página 4 — Minha Área no telemóvel (ilustrações)
 * -------------------------------------------------------------------------------------------- */
function phone(params: { tab: string; badge: string; body: string; note: string }) {
  return `
    <div class="phone">
      <div class="phone-notch"></div>
      <div class="phone-screen">
        <div class="phone-bar"><span>Minha Área<b>${e(params.tab)}</b></span><em>${e(params.badge)}</em></div>
        ${params.body}
        <p class="phone-note">${icon("alert", "ico")} ${e(params.note)}</p>
      </div>
    </div>`;
}

function appPage(params: BuildParams, chrome: PageChrome) {
  const d = params.data;
  const team = [d.nome, ...d.membros.filter((member) => member !== d.nome)].slice(0, 3);

  const first = d.competitionEligible
    ? {
      title: "QR de votação",
      text: "Gera o QR que leva o estudante diretamente à confirmação do voto.",
      steps: ["Abre a Minha Área no separador Início.", "Toca em Gerar QR de votação.", "Mostra o ecrã ao estudante no fim da explicação."],
      screen: phone({
        tab: "Início",
        badge: "QR",
        body: `
          <div class="m-card m-green">
            <p class="m-title">${icon("vote", "ico m-ico")} QR de votação</p>
            <div class="m-qr"><img src="${params.voteQrDataUri}" alt="QR de votação" /></div>
            <span class="m-btn">Gerar QR de votação</span>
            <p class="m-url">${e(shortUrl(d.voteQrLink))}</p>
          </div>`,
        note: "Mostra este QR só quando o estudante estiver pronto para votar.",
      }),
    }
    : {
      title: "Página pública",
      text: "Mantém a descrição e os links atualizados: é o que o visitante vê ao ler o QR.",
      steps: ["Abre a Minha Área no separador Projeto.", "Atualiza a descrição e os links.", "Toca em Guardar detalhes públicos."],
      screen: phone({
        tab: "Projeto",
        badge: "Editar",
        body: `
          <div class="m-card m-green">
            <p class="m-title">${icon("link", "ico m-ico")} Detalhes públicos</p>
            <p class="m-label">Descrição</p>
            <div class="m-field m-field-tall">${e(d.description)}</div>
            <span class="m-btn">Guardar detalhes públicos</span>
          </div>`,
        note: "Editar estes dados não reabre a submissão.",
      }),
    };

  const columns = [
    first,
    {
      title: "Equipa",
      text: "Todos os membros têm de confirmar o convite antes da feira.",
      steps: ["Abre o separador Projeto › Equipa.", "Adiciona o nome e o número de estudante.", "Partilha o convite com quem estiver pendente."],
      screen: phone({
        tab: "Projeto",
        badge: "Equipa",
        body: `
          <div class="m-card">
            <p class="m-title">${icon("users", "ico m-ico")} Confirmação da equipa</p>
            ${team.map((member, index) => `
              <div class="m-member">
                <span class="m-avatar">${e(initials(member))}</span>
                <div><strong>${e(member)}</strong><small>${index === 0 ? "Responsável" : "Membro"}</small></div>
                <em>${icon("check", "ico m-ok")}</em>
              </div>`).join("")}
            <div class="m-dashed">Outra universidade ou instituto médio? Instituição e telefone geram acesso temporário.</div>
          </div>`,
        note: "O responsável fica protegido; os restantes podem ser removidos antes da confirmação final.",
      }),
    },
    {
      title: "Desafio",
      text: "Uma pergunta objetiva sobre o projeto, aprovada pela organização.",
      steps: ["Escreve a pergunta ligada à demonstração.", "Adiciona as opções e marca a correta.", "Envia para aprovação e corrige se voltar com nota."],
      screen: phone({
        tab: "Projeto",
        badge: "Desafio",
        body: `
          <div class="m-card m-violet">
            <p class="m-title">${icon("message", "ico m-ico")} Desafio do expositor</p>
            <div class="m-status"><span>Pendente</span><span class="on">Aprovado</span><span>Rejeitado</span></div>
            <p class="m-label">Pergunta</p>
            <div class="m-field">Que problema principal resolve este projeto?</div>
            <p class="m-label">Opções</p>
            <div class="m-options"><span>Opção A</span><span class="on">Opção B ✓</span><span>Opção C</span></div>
            <span class="m-btn">Enviar para aprovação</span>
          </div>`,
        note: "Só dá pontos depois de aprovado pela organização.",
      }),
    },
  ];

  return `
  <section class="page">
    ${pageHeader(chrome)}
    ${sectionIntro({
      kicker: "Na aplicação",
      title: "A Minha Área no telemóvel",
      lead: "Tudo o que o responsável precisa no dia está no telemóvel. As ilustrações abaixo mostram os três ecrãs mais usados e os passos para cada um.",
      aside: "Ilustração da aplicação. Os ecrãs reais podem ter pequenas diferenças visuais.",
    })}
    <div class="app-grid">
      ${columns.map((column, index) => `
        <div class="app-col">
          ${column.screen}
          <div class="app-copy">
            <p class="phase-tag">${String(index + 1).padStart(2, "0")}</p>
            <h2>${e(column.title)}</h2>
            <p>${e(column.text)}</p>
            <ol class="steps">${column.steps.map((step) => `<li>${e(step)}</li>`).join("")}</ol>
          </div>
        </div>`).join("")}
    </div>
    ${pageFooter(chrome)}
  </section>`;
}

/* ----------------------------------------------------------------------------------------------
 * Página 5 — Pontos (concorrentes) ou Passaporte Digital (expositores sem votação)
 * -------------------------------------------------------------------------------------------- */
function scoringPage(params: BuildParams, chrome: PageChrome) {
  const d = params.data;

  if (!d.competitionEligible) {
    return `
    <section class="page">
      ${pageHeader(chrome)}
      ${sectionIntro({
        kicker: "Participação expositiva",
        title: "Desafio e Passaporte Digital",
        lead: "Esta categoria apresenta um produto ou negócio ao público e não concorre à votação de projetos. A interação acontece pelo desafio: o visitante aprende sobre o expositor e ganha pontos no seu próprio passaporte.",
      })}
      <ol class="flow flow-3">
        <li><span class="flow-icon">${icon("qr")}<b>1</b></span><strong>Ler o QR</strong><p>O estudante lê o QR do desafio no passe do expositor.</p></li>
        <li><span class="flow-icon">${icon("message")}<b>2</b></span><strong>Responder</strong><p>Responde à pergunta aprovada pela organização.</p></li>
        <li><span class="flow-icon">${icon("star")}<b>3</b></span><strong>Somar pontos</strong><p>Acertando dentro das tentativas, recebe pontos no Passaporte Digital.</p></li>
      </ol>
      <div class="visit-grid">
        <div class="panel panel-teal"><h3>${icon("link")} ${e(d.publicPageLabel)}</h3><p>Quem lê o QR da frente do passe ou do cartão chega a esta página. Mantém a descrição e os links atualizados na Minha Área.</p><p class="mono-link" style="margin-top:3mm">${e(shortUrl(d.link))}</p></div>
        <div class="panel"><h3>${icon("check")} Boa pergunta de desafio</h3>${bullets([
          "Liga-se ao que é explicado no stand.",
          "Tem uma única resposta correta e opções claras.",
          "Evita detalhes que só a equipa conhece.",
        ])}</div>
      </div>
      ${pageFooter(chrome)}
    </section>`;
  }

  const groups: Array<{ icon: IconName; title: string; rows: Array<[string, string]> }> = [
    { icon: "vote", title: "Votos válidos", rows: [["Primeiro voto válido", "+1"], ["5 votos válidos", "+5"], ["10 votos válidos", "+10"]] },
    { icon: "book", title: "Diversidade de cursos", rows: [["Primeiro curso novo alcançado", "+3"], ["3 cursos alcançados", "+9"], ["5 cursos alcançados", "+15"]] },
    { icon: "globe", title: "Outras instituições", rows: [["Voto de outra universidade ou instituto", "+3"], ["3 votos externos", "+9"]] },
    { icon: "message", title: "Feedback", rows: [["Feedback qualificado aprovado", "+2"], ["5 feedbacks qualificados", "+10"]] },
    { icon: "users", title: "Stand e embaixadores", rows: [["Stand ativo (2 expositores na ronda)", "+5"], ["Conversor Rápido", "+8"], ["Embaixador Completo", "+12"], ["Stand consistente (3 rondas)", "+15"]] },
    { icon: "shield", title: "Conduta", rows: [["Zero Penalizações", "+10"], ["Fecho limpo", "+10"]] },
  ];

  return `
  <section class="page">
    ${pageHeader(chrome)}
    ${sectionIntro({
      kicker: "Passaporte do Expositor",
      title: "Como a equipa ganha pontos",
      lead: "Os pontos nascem de interações reais: votos válidos de estudantes autenticados, alcance de cursos e instituições diferentes, feedback útil e um stand ativo. O progresso aparece no Início da Minha Área.",
      aside: "Valores de referência do sistema. A organização pode ajustar regras e multiplicadores das rondas durante a feira.",
    })}
    <div class="score-grid">
      ${groups.map((group) => `
        <div class="score-card">
          <h3>${icon(group.icon)} ${e(group.title)}</h3>
          <table>${group.rows.map(([label, value]) => `<tr><td>${e(label)}</td><td><b>${e(value)}</b></td></tr>`).join("")}</table>
        </div>`).join("")}
    </div>
    <div class="score-bottom">
      <div class="panel panel-teal">
        <h3>${icon("trophy")} Avaliação do júri</h3>
        <p>A avaliação oficial do júri tem o maior peso no passaporte. Um stand ativo no momento da avaliação também desbloqueia o bónus Apresentação Perfeita.</p>
      </div>
      <div class="panel">
        <h3>${icon("clock")} Rondas</h3>
        <p>A atividade divide-se em rondas (início, meio e fim). Consulta o Início antes de cada uma: algumas ações valem mais em rondas com multiplicador.</p>
      </div>
      <div class="panel panel-dont">
        <h3>${icon("alert")} Penalizações</h3>
        <p>Infrações validadas pela organização retiram pontos e anulam os bónus de conduta.</p>
      </div>
    </div>
    ${pageFooter(chrome)}
  </section>`;
}

/* ----------------------------------------------------------------------------------------------
 * Passes CR-80 (frente e verso em páginas seguidas, para impressão frente e verso)
 * -------------------------------------------------------------------------------------------- */
function passSheet(params: {
  side: "front" | "back";
  pass: ExhibitorPdfPassRender;
  index: number;
  total: number;
  build: BuildParams;
  chrome: PageChrome;
}) {
  const { pass, build } = params;
  const d = build.data;
  const theme = build.passTheme;
  const roleLabel = pass.role === "Representante" ? "Representante" : "Membro da equipa";
  const passLabel = `Passe ${params.index + 1} de ${params.total}`;
  const card = params.side === "front"
    ? `
      <div class="pass pass-front">
        <div class="pass-head">
          <div class="pass-row">
            <span class="pass-brand">UOR Connect</span>
            <span class="pass-pill">${e(d.evento)}</span>
          </div>
          <p class="pass-cat">Expositor</p>
          <p class="pass-sub">${e(theme.footerLabel)}</p>
        </div>
        <div class="pass-body">
          <div class="pass-avatar">${e(initials(pass.name))}</div>
          <p class="pass-name">${e(pass.name)}</p>
          <p class="pass-role">${e(roleLabel)}${pass.studentNumber ? ` · ${e(pass.studentNumber)}` : ""}</p>
          <p class="pass-project">${e(d.titulo)}</p>
          <div class="pass-qr-row">
            <div class="pass-qr"><img src="${build.projectQrDataUri}" alt="QR do projeto" /></div>
            <p><b>Ler para ver o ${e(d.subjectLabel)}</b>${e(shortUrl(d.link))}</p>
          </div>
        </div>
        <div class="pass-foot"><span>${e(d.localEvento)}</span><span>${e(d.dataEvento)}</span></div>
      </div>`
    : `
      <div class="pass pass-back">
        <div class="pass-head pass-head-slim">
          <div class="pass-row">
            <span class="pass-brand">UOR Connect</span>
            <span class="pass-pill">Desafio</span>
          </div>
        </div>
        <div class="pass-body">
          <p class="pass-back-title">Desafio do expositor</p>
          <p class="pass-back-text">Lê o código, responde à pergunta e soma pontos no teu Passaporte Digital.</p>
          <div class="pass-qr pass-qr-big"><img src="${build.challengeQrDataUri}" alt="QR do desafio" /></div>
          <dl class="pass-facts">
            <div><dt>Titular</dt><dd>${e(pass.name)}</dd></div>
            <div><dt>Nº estudante</dt><dd>${e(pass.studentNumber ?? "—")}</dd></div>
            <div><dt>Referência</dt><dd>${e(d.referencia)}</dd></div>
            <div><dt>Função</dt><dd>${e(roleLabel)}</dd></div>
          </dl>
        </div>
        <div class="pass-foot"><span>${e(d.evento)}</span><span>${e(passLabel)}</span></div>
      </div>`;

  return `
  <section class="page pass-page">
    ${pageHeader({ ...params.chrome, section: `${params.side === "front" ? "Passe · frente" : "Passe · verso"} · ${pass.name}` })}
    <div class="pass-guide">
      <span>${icon("printer")} ${params.side === "front"
        ? "Imprime esta página e a seguinte em frente e verso, virando pela margem longa, em escala 100%."
        : "Verso do passe. Confirma que fica alinhado com a frente antes de recortar."}</span>
      <span class="pass-size">Formato CR-80 · 85,6 × 54 mm · ${e(passLabel)}</span>
    </div>
    <div class="pass-stage">
      <span class="pc t l"></span><span class="pc t r"></span><span class="pc b l"></span><span class="pc b r"></span>
      ${card}
    </div>
    ${params.side === "front" ? `
    <div class="pass-tips">
      <div>${icon("scissors")}<span>Recorta pelas marcas de canto. A margem branca à volta do cartão não é necessária.</span></div>
      <div>${icon("badge")}<span>Usa o passe visível durante a feira. Plastificação mate não afeta a leitura; brilho forte pode afetar.</span></div>
      <div>${icon("qr")}<span>Frente: página do ${e(d.subjectLabel)}. Verso: desafio para os visitantes.</span></div>
    </div>` : ""}
    ${pageFooter(params.chrome)}
  </section>`;
}

/* ----------------------------------------------------------------------------------------------
 * Última página — Impressão, montagem e checklist
 * -------------------------------------------------------------------------------------------- */
function printPage(params: BuildParams, chrome: PageChrome) {
  const d = params.data;
  const links = [
    { label: "Website", value: d.websiteUrl },
    { label: "Repositório", value: d.repoUrl },
    { label: "GitHub", value: d.githubUrl },
    { label: "Instagram", value: d.instagramUrl },
    { label: "Facebook", value: d.facebookUrl },
    { label: "LinkedIn", value: d.linkedinUrl },
  ].filter((link): link is { label: string; value: string } => Boolean(link.value));
  const checklist = [
    "QR do cartão testado com um telemóvel",
    "Passes impressos e recortados",
    "Equipa toda confirmada",
    "Desafio aprovado",
    "Demonstração pronta",
    "Organização avisada dos requisitos",
  ];

  return `
  <section class="page">
    ${pageHeader(chrome)}
    ${sectionIntro({
      kicker: "Instrução técnica",
      title: "Impressão e verificação final",
      lead: d.technicalIntro,
    })}
    <div class="print-grid">
      <div class="panel">
        <h3>${icon("printer")} Definições de impressão</h3>
        <table class="spec">
          <tr><td>Papel</td><td>A4, de preferência papel firme ou cartolina leve</td></tr>
          <tr><td>Escala</td><td>100% (desativar “ajustar à página”)</td></tr>
          <tr><td>Cor</td><td>A cores, sem modo de poupança de tinta</td></tr>
          <tr><td>Passes</td><td>Frente e verso, virar pela margem longa</td></tr>
        </table>
      </div>
      <div class="panel">
        <h3>${icon("eye")} Leitura do QR</h3>
        <div class="qr-rules">
          <div><b>Margem</b><span>Espaço branco à volta do código.</span></div>
          <div><b>Contraste</b><span>Fundo claro e código escuro, sem textura.</span></div>
          <div><b>Fixação</b><span>Fita, suporte acrílico ou base rígida.</span></div>
          <div><b>Teste</b><span>Leitura a 30–80 cm antes da feira.</span></div>
        </div>
      </div>
    </div>

    <div class="print-grid">
      <div class="panel">
        <h3>${icon("check")} Checklist final</h3>
        <ul class="checklist">${checklist.map((item) => `<li><span class="box"></span>${e(item)}</li>`).join("")}</ul>
      </div>
      <div class="panel panel-teal">
        <h3>${icon("link")} ${e(d.publicPageLabel)}</h3>
        <p class="mono-link">${e(shortUrl(d.link))}</p>
        ${links.length > 0
          ? `<dl class="links">${links.map((link) => `<div><dt>${e(link.label)}</dt><dd>${e(shortUrl(link.value))}</dd></div>`).join("")}</dl>`
          : `<p class="muted-note">Ainda sem links públicos. Podes adicioná-los na Minha Área, em Projeto › Detalhes públicos.</p>`}
      </div>
    </div>

    <div class="closing">
      <div>
        <p class="label-strong">${e(d.evento)}</p>
        <p>${e(d.dataEvento)} · ${e(d.localEvento)}</p>
      </div>
      <p>${e(d.technicalFooter.charAt(0).toUpperCase() + d.technicalFooter.slice(1))}. Bom trabalho na feira.</p>
    </div>
    ${pageFooter(chrome)}
  </section>`;
}

/* ----------------------------------------------------------------------------------------------
 * Estilos
 * -------------------------------------------------------------------------------------------- */
function styles(theme: ExhibitorPassTheme) {
  return `
  @font-face { font-family: "DM Sans"; src: url(data:font/woff2;base64,${DM_SANS_WOFF2_BASE64}) format("woff2"); font-weight: 100 1000; font-style: normal; }
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body {
    color: ${BRAND.ink};
    font-family: "DM Sans", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    font-size: 10.5px;
    line-height: 1.5;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  h1, h2, h3, p, ul, ol, dl, dd { margin: 0; padding: 0; }
  h1, h2, h3, .sora { font-family: "DM Sans", "Segoe UI", "Helvetica Neue", Arial, sans-serif; letter-spacing: -.01em; }
  .ico { width: 1em; height: 1em; flex: none; vertical-align: -.14em; }

  .page {
    width: 210mm; height: 297mm; padding: 13mm 15mm 0; position: relative; overflow: hidden;
    display: flex; flex-direction: column; page-break-after: always; break-after: page; background: #fff;
  }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .page::before { content: ""; position: absolute; inset: 0 0 auto 0; height: 2.2mm; background: linear-gradient(90deg, ${BRAND.orange}, ${BRAND.teal} 70%, ${BRAND.green}); }

  /* cabeçalho / rodapé */
  .pg-header { display: flex; align-items: center; justify-content: space-between; padding-bottom: 4mm; border-bottom: 1px solid ${BRAND.line}; }
  .pg-header-meta { text-align: right; }
  .pg-header-meta strong { display: block; font-size: 9.5px; color: ${BRAND.ink}; }
  .pg-header-meta span { font-size: 8.5px; color: ${BRAND.muted}; }
  .pg-footer {
    margin-top: auto; height: 13mm; display: flex; align-items: center; justify-content: space-between;
    border-top: 1px solid ${BRAND.line}; color: ${BRAND.muted}; font-size: 8px;
  }
  .pg-footer b { color: ${BRAND.ink}; }
  .pg-num { font-family: "DM Sans", Arial, sans-serif; font-weight: 700; color: ${BRAND.ink}; font-size: 9px; }
  .pg-num i { font-style: normal; color: ${BRAND.orange}; padding: 0 .6mm; }

  .brand-chip { display: inline-flex; align-items: center; height: 10mm; padding: 1.6mm 3mm; border-radius: 2.6mm; background: #fff; }
  .brand-chip img { height: 100%; width: auto; display: block; }
  .brand-fallback { display: inline-flex; align-items: center; gap: 2.4mm; }
  .brand-fallback b { width: 9mm; height: 9mm; border-radius: 2.4mm; display: grid; place-items: center; background: ${BRAND.teal}; color: #fff; font-size: 8px; font-family: "DM Sans", Arial, sans-serif; }
  .brand-fallback span { font-family: "DM Sans", Arial, sans-serif; font-weight: 700; font-size: 10.5px; color: ${BRAND.ink}; line-height: 1.2; }
  .brand-fallback small { display: block; font-family: "DM Sans", Arial, sans-serif; font-weight: 400; font-size: 7.5px; color: ${BRAND.muted}; }
  .brand-fallback.on-dark span { color: #fff; }

  /* blocos comuns */
  .intro { display: grid; grid-template-columns: 1fr 52mm; gap: 8mm; align-items: end; margin: 10mm 0 8mm; }
  .intro:not(:has(.intro-aside)) { grid-template-columns: 1fr; }
  .kicker { color: ${BRAND.orange}; font-weight: 700; font-size: 8.5px; letter-spacing: .14em; text-transform: uppercase; margin-bottom: 2mm; }
  .intro h1 { font-size: 27px; line-height: 1.12; font-weight: 800; color: ${BRAND.ink}; max-width: 135mm; }
  .lead { margin-top: 3.5mm; font-size: 12px; line-height: 1.55; color: ${BRAND.muted}; max-width: 135mm; }
  .intro-aside { font-size: 9.5px; color: ${BRAND.muted}; border-left: 2px solid ${BRAND.orange}; padding-left: 3mm; }
  .label-strong { font-size: 8px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: ${BRAND.teal}; margin-bottom: 2.5mm; }
  .panel { border: 1px solid ${BRAND.line}; border-radius: 3.5mm; padding: 6mm 6mm; background: #fff; }
  .panel h3 { display: flex; align-items: center; gap: 2.2mm; font-size: 13px; font-weight: 700; margin-bottom: 3.6mm; color: ${BRAND.ink}; }
  .panel h3 .ico { color: ${BRAND.orange}; width: 15px; height: 15px; }
  .panel p { color: ${BRAND.muted}; font-size: 10.5px; line-height: 1.6; }
  .panel-alert { background: ${BRAND.orangeSoft}; border-color: #fbd7ab; }
  .panel-alert p { color: #5c3b12; }
  .panel-teal { background: ${BRAND.greenSoft}; border-color: #cbe6df; }
  .panel-teal h3 .ico { color: ${BRAND.teal}; }
  .panel-do h3 .ico { color: ${BRAND.green}; }
  .panel-dont { background: #fff6f4; border-color: #f6d3cb; }
  .panel-dont h3 .ico { color: #d0472b; }
  .hint { margin-top: 4mm; padding-top: 3mm; border-top: 1px dashed ${BRAND.line}; font-size: 9.5px !important; }
  .bullets { list-style: none; display: grid; gap: 2.4mm; }
  .bullets li { display: flex; gap: 2.2mm; align-items: flex-start; font-size: 10.5px; line-height: 1.5; color: ${BRAND.ink}; }
  .bullets .tick { width: 12px; height: 12px; margin-top: .5mm; color: ${BRAND.green}; stroke-width: 2.6; }
  .panel-dont .bullets .tick { color: #d0472b; }
  .phase-tag { font-size: 8.5px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: ${BRAND.orange}; }

  /* capa */
  .cover { padding: 0; }
  .cover::before { height: 2.6mm; z-index: 2; }
  .cover-band {
    position: relative; height: 128mm; padding: 13mm 15mm 0; color: #fff; overflow: hidden;
    background: radial-gradient(120% 90% at 100% 0%, #2f5a5c 0%, ${BRAND.teal} 45%, ${BRAND.tealDeep} 100%);
  }
  .cover-dots { position: absolute; right: -10mm; top: 18mm; width: 95mm; height: 95mm; border-radius: 50%;
    background-image: radial-gradient(rgba(255,255,255,.16) 1px, transparent 1.2px); background-size: 4mm 4mm; }
  .cover-band::after { content: ""; position: absolute; left: 15mm; bottom: 0; width: 34mm; height: 1.6mm; background: ${BRAND.orange}; }
  .cover-top { position: relative; display: flex; justify-content: space-between; align-items: center; }
  .cover-doc { display: inline-flex; align-items: center; gap: 1.6mm; font-size: 8.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase;
    padding: 1.6mm 3.2mm; border-radius: 99px; background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.25); }
  .cover-event { position: relative; margin-top: 14mm; }
  .cover-event-name { font-family: "DM Sans", Arial, sans-serif; font-weight: 700; font-size: 14px; color: #ffd3a1; }
  .cover-event-meta { display: flex; gap: 5mm; margin-top: 2mm; font-size: 9.5px; color: rgba(255,255,255,.82); }
  .cover-event-meta span { display: inline-flex; align-items: center; gap: 1.4mm; }
  .cover-hero { position: relative; margin-top: 12mm; max-width: 100mm; }
  .cover-eyebrow { font-size: 8.5px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: ${BRAND.orange}; }
  .cover-hero h1 { margin-top: 2.5mm; font-size: 30px; line-height: 1.08; font-weight: 800; color: #fff; overflow-wrap: anywhere; }
  .cover-by { margin-top: 3.5mm; font-size: 11px; color: rgba(255,255,255,.8); }
  .cover-by b { color: #fff; }

  .cover-body { position: relative; display: grid; grid-template-columns: 1fr 72mm; gap: 8mm; padding: 0 15mm; }
  .cover-facts { padding-top: 9mm; }
  .cover-facts dl { display: grid; grid-template-columns: 1fr 1fr; column-gap: 6mm; }
  .cover-facts dl div { padding: 3mm 0; border-bottom: 1px solid ${BRAND.line}; }
  .cover-facts dt { font-size: 7.5px; color: ${BRAND.muted}; text-transform: uppercase; letter-spacing: .08em; font-weight: 700; }
  .cover-facts dd { margin-top: 1mm; font-size: 11px; font-weight: 700; color: ${BRAND.ink}; overflow-wrap: anywhere; }

  .qr-card { align-self: start; position: relative; margin-top: -64mm; padding: 6mm 5.5mm; border: 1.2px dashed #8ea5a1; border-radius: 4mm; background: #fff; box-shadow: 0 6mm 14mm rgba(16,36,42,.16); text-align: center; }
  .qr-card-inner { }
  .cover-about { margin-top: 5mm; font-size: 10px; line-height: 1.6; color: ${BRAND.muted}; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
  .cover-about b { color: ${BRAND.ink}; }
  .qr-card-head { display: flex; align-items: center; gap: 2.4mm; text-align: left; }
  .qr-card-head > span { width: 8mm; height: 8mm; border-radius: 2mm; display: grid; place-items: center; background: ${BRAND.orange}; color: #fff; }
  .qr-card-head > span .ico { width: 14px; height: 14px; }
  .qr-card-head strong { display: block; font-family: "DM Sans", Arial, sans-serif; font-size: 10px; }
  .qr-card-head small { font-family: "Liberation Mono", Consolas, monospace; font-size: 7.5px; color: ${BRAND.muted}; }
  .qr-frame { margin: 5mm auto 0; width: 54mm; height: 54mm; padding: 2mm; border-radius: 2.4mm; background: #fff; border: 1px solid ${BRAND.line}; }
  .qr-frame img { width: 100%; height: 100%; display: block; }
  .qr-purpose { margin-top: 3.5mm; font-size: 8.5px; color: ${BRAND.muted}; line-height: 1.45; }
  .qr-url { margin-top: 2.4mm; padding-top: 2.4mm; border-top: 1px solid ${BRAND.line}; font-family: "Liberation Mono", Consolas, monospace; font-size: 7px; color: ${BRAND.teal}; overflow-wrap: anywhere; }
  .crop { position: absolute; width: 4mm; height: 4mm; border-color: ${BRAND.ink}; border-style: solid; border-width: 0; }
  .c1 { left: -1.5mm; top: -1.5mm; border-left-width: 1px; border-top-width: 1px; }
  .c2 { right: -1.5mm; top: -1.5mm; border-right-width: 1px; border-top-width: 1px; }
  .c3 { left: -1.5mm; bottom: -1.5mm; border-left-width: 1px; border-bottom-width: 1px; }
  .c4 { right: -1.5mm; bottom: -1.5mm; border-right-width: 1px; border-bottom-width: 1px; }
  .qr-scissors { position: absolute; top: -2.4mm; left: 8mm; background: #fff; padding: 0 1mm; color: ${BRAND.muted}; }
  .qr-scissors .ico { width: 11px; height: 11px; transform: rotate(90deg); }

  .cover-bottom { display: grid; grid-template-columns: 1fr 72mm; gap: 8mm; padding: 10mm 15mm 0; }
  .toc ol { list-style: none; display: grid; gap: 2.4mm; }
  .toc li { display: flex; align-items: baseline; gap: 2mm; font-size: 10.5px; }
  .toc li i { flex: 1; border-bottom: 1px dotted #b9c6c3; transform: translateY(-1mm); }
  .toc li b { font-family: "DM Sans", Arial, sans-serif; color: ${BRAND.orange}; font-size: 9px; }
  .howto-steps { display: grid; gap: 3mm; }
  .howto-steps div { display: flex; gap: 2.6mm; align-items: center; font-size: 9.5px; color: ${BRAND.muted}; }
  .howto-steps .ico { width: 7mm; height: 7mm; padding: 1.5mm; border-radius: 2mm; background: ${BRAND.soft}; color: ${BRAND.teal}; }
  .cover-footer { margin: auto 15mm 0; }

  /* plano do dia */
  .plan-grid { display: grid; grid-template-columns: 1fr 66mm; gap: 6mm; }
  .timeline { list-style: none; display: grid; gap: 5mm; }
  .phase { display: grid; grid-template-columns: 12mm 1fr; gap: 4mm; }
  .phase-marker { position: relative; display: flex; flex-direction: column; align-items: center; }
  .phase-marker span { width: 12mm; height: 12mm; border-radius: 50%; display: grid; place-items: center; background: ${BRAND.teal}; color: #fff; position: relative; z-index: 1; }
  .phase-marker span .ico { width: 18px; height: 18px; }
  .phase-marker i { position: absolute; top: 12mm; bottom: -5mm; width: 0; border-left: 1.5px dashed #b9c6c3; }
  .phase-card { border: 1px solid ${BRAND.line}; border-radius: 3.5mm; padding: 5mm 6mm; }
  .phase-card h2 { font-size: 15px; font-weight: 700; margin: .8mm 0 3mm; }
  .plan-side { display: grid; gap: 5mm; align-content: start; }
  .kit { list-style: none; display: grid; gap: 2.6mm; }
  .kit li { display: flex; align-items: center; gap: 2.6mm; font-size: 10.5px; }
  .kit li span { width: 8mm; height: 8mm; border-radius: 2mm; display: grid; place-items: center; background: ${BRAND.orangeSoft}; color: ${BRAND.orange}; flex: none; }
  .kit li span .ico { width: 12px; height: 12px; }

  /* fluxo da visita */
  .flow { list-style: none; display: grid; grid-template-columns: repeat(5, 1fr); gap: 3mm; position: relative; margin: 2mm 0 9mm; }
  .flow-3 { grid-template-columns: repeat(3, 1fr); }
  .flow::before { content: ""; position: absolute; left: 10%; right: 10%; top: 9mm; border-top: 1.5px dashed #b9c6c3; }
  .flow li { position: relative; text-align: center; }
  .flow-icon { position: relative; width: 18mm; height: 18mm; margin: 0 auto 3mm; border-radius: 50%; display: grid; place-items: center; background: #fff; border: 1.5px solid ${BRAND.teal}; color: ${BRAND.teal}; }
  .flow-icon .ico { width: 26px; height: 26px; }
  .flow-icon b { position: absolute; top: -1mm; right: -1mm; width: 5mm; height: 5mm; border-radius: 50%; background: ${BRAND.orange}; color: #fff; font-size: 7.5px; display: grid; place-items: center; font-family: "DM Sans", Arial, sans-serif; }
  .flow strong { display: block; font-family: "DM Sans", Arial, sans-serif; font-size: 12.5px; }
  .flow p { margin-top: 1.2mm; font-size: 9.5px; color: ${BRAND.muted}; line-height: 1.4; padding: 0 1mm; }
  .visit-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
  .pitch { display: grid; gap: 4mm; }
  .pitch-row { display: grid; grid-template-columns: 17mm 1fr; gap: 3mm; align-items: start; }
  .pitch-time { font-family: "Liberation Mono", Consolas, monospace; font-size: 9px; font-weight: 500; text-align: center; padding: 1.2mm 0; border-radius: 1.6mm; background: ${BRAND.teal}; color: #fff; }
  .pitch-row strong { font-size: 11px; }
  .pitch-row p { margin-top: .4mm; }
  .stand-svg { width: 100%; height: auto; display: block; font-family: "DM Sans", Arial, sans-serif; }
  .do-dont { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin-top: 6mm; }

  /* telemóvel */
  .app-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
  .app-col { display: flex; flex-direction: column; align-items: center; }
  .phone { position: relative; width: 54mm; height: 108mm; border-radius: 7mm; background: #13252a; padding: 2.2mm; box-shadow: 0 5mm 12mm rgba(16,36,42,.18); }
  .phone-notch { position: absolute; top: 3.2mm; left: 50%; transform: translateX(-50%); width: 13mm; height: 2.4mm; border-radius: 99px; background: #13252a; z-index: 2; }
  .phone-screen { height: 100%; border-radius: 5.2mm; background: #f6f8f8; padding: 7mm 2.6mm 2.6mm; overflow: hidden; display: flex; flex-direction: column; }
  .phone-note { margin-top: auto; display: flex; gap: 1.2mm; align-items: flex-start; padding: 2mm; border-radius: 2mm; background: #fff; border: 1px solid ${BRAND.line}; font-size: 6px; line-height: 1.4; color: ${BRAND.muted}; }
  .phone-note .ico { width: 8px; height: 8px; color: ${BRAND.orange}; margin-top: .2mm; }
  .phone-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2.4mm; }
  .phone-bar span { font-size: 5.5px; text-transform: uppercase; letter-spacing: .1em; color: ${BRAND.muted}; }
  .phone-bar b { display: block; font-family: "DM Sans", Arial, sans-serif; text-transform: none; letter-spacing: 0; font-size: 9px; color: ${BRAND.ink}; }
  .phone-bar em { font-style: normal; font-size: 6px; font-weight: 700; padding: .8mm 2mm; border-radius: 99px; background: #fff; border: 1px solid ${BRAND.line}; }
  .m-card { background: #fff; border: 1px solid ${BRAND.line}; border-radius: 3mm; padding: 2.6mm; }
  .m-green { border-color: #bfe3da; }
  .m-violet { border-color: #ddd3f6; }
  .m-title { display: flex; align-items: center; gap: 1.2mm; font-family: "DM Sans", Arial, sans-serif; font-size: 7.5px; font-weight: 700; margin-bottom: 2mm; }
  .m-ico { width: 9px; height: 9px; color: ${BRAND.orange}; }
  .m-qr { width: 32mm; height: 32mm; margin: 0 auto; padding: 1.5mm; border: 1px solid ${BRAND.line}; border-radius: 2mm; background: #fff; }
  .m-qr img { width: 100%; height: 100%; display: block; }
  .m-btn { display: block; margin-top: 2.4mm; padding: 1.8mm; border-radius: 99px; background: ${BRAND.teal}; color: #fff; text-align: center; font-size: 6.5px; font-weight: 700; }
  .m-url { margin-top: 1.6mm; font-family: "Liberation Mono", Consolas, monospace; font-size: 5px; color: ${BRAND.muted}; text-align: center; overflow-wrap: anywhere; }
  .m-label { font-size: 5.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .1em; color: ${BRAND.muted}; margin: 2mm 0 1mm; }
  .m-field { font-size: 6.5px; padding: 1.8mm; border-radius: 1.6mm; border: 1px solid ${BRAND.line}; background: #fbfcfc; }
  .m-field-tall { height: 22mm; overflow: hidden; }
  .m-member { display: flex; align-items: center; gap: 1.6mm; padding: 1.6mm 0; border-bottom: 1px solid ${BRAND.line}; }
  .m-member div { flex: 1; min-width: 0; }
  .m-member strong { display: block; font-size: 6.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .m-member small { font-size: 5.5px; color: ${BRAND.muted}; }
  .m-avatar { width: 5.5mm; height: 5.5mm; border-radius: 50%; display: grid; place-items: center; background: ${BRAND.greenSoft}; color: ${BRAND.teal}; font-size: 5.5px; font-weight: 700; flex: none; }
  .m-ok { width: 8px; height: 8px; color: ${BRAND.green}; stroke-width: 3; }
  .m-member em { font-style: normal; }
  .m-dashed { margin-top: 2mm; padding: 1.8mm; border: 1px dashed #b9c6c3; border-radius: 1.6mm; font-size: 5.8px; color: ${BRAND.muted}; }
  .m-status, .m-options { display: flex; flex-wrap: wrap; gap: 1mm; }
  .m-status span, .m-options span { font-size: 5.5px; padding: .7mm 1.6mm; border-radius: 99px; background: ${BRAND.soft}; color: ${BRAND.muted}; font-weight: 700; }
  .m-status span.on { background: ${BRAND.greenSoft}; color: ${BRAND.teal}; }
  .m-options span.on { background: #efe9fd; color: #5b3cc4; }
  .app-copy { margin-top: 7mm; width: 100%; }
  .app-copy h2 { font-size: 15px; font-weight: 700; margin: .6mm 0 1.2mm; }
  .app-copy > p { font-size: 10.5px; color: ${BRAND.muted}; }
  .steps { margin-top: 3.5mm; list-style: none; counter-reset: s; display: grid; gap: 2.4mm; }
  .steps li { counter-increment: s; display: grid; grid-template-columns: 5.5mm 1fr; gap: 1.8mm; font-size: 10px; align-items: start; }
  .steps li::before { content: counter(s); width: 5mm; height: 5mm; border-radius: 50%; display: grid; place-items: center; background: ${BRAND.teal}; color: #fff; font-size: 7px; font-weight: 700; }

  /* pontos */
  .score-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
  .score-card { border: 1px solid ${BRAND.line}; border-radius: 3.5mm; padding: 5.5mm 5mm; }
  .score-card h3 { display: flex; align-items: center; gap: 2mm; font-size: 12px; font-weight: 700; margin-bottom: 2.4mm; }
  .score-card h3 .ico { width: 12px; height: 12px; color: ${BRAND.orange}; }
  .score-card table { width: 100%; border-collapse: collapse; }
  .score-card td { padding: 2.4mm 0; border-top: 1px solid ${BRAND.line}; font-size: 10px; vertical-align: top; }
  .score-card td:last-child { text-align: right; white-space: nowrap; padding-left: 2mm; }
  .score-card td b { font-family: "DM Sans", Arial, sans-serif; color: ${BRAND.teal}; }
  .score-bottom { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; margin-top: 6mm; }

  /* passes */
  .pass-guide { display: flex; justify-content: space-between; gap: 6mm; margin-top: 6mm; padding: 3mm 4mm; border-radius: 2.6mm; background: ${BRAND.soft}; font-size: 8.5px; color: ${BRAND.muted}; }
  .pass-guide span { display: inline-flex; align-items: center; gap: 1.6mm; }
  .pass-guide .ico { color: ${BRAND.teal}; }
  .pass-size { font-family: "Liberation Mono", Consolas, monospace; font-size: 7.5px; white-space: nowrap; }
  .pass-stage { position: relative; width: 54mm; height: 85.6mm; margin: 34mm auto 0; }
  .pc { position: absolute; width: 6mm; height: 6mm; border-color: ${BRAND.ink}; border-style: solid; border-width: 0; }
  .pc.t { top: -3mm; } .pc.b { bottom: -3mm; } .pc.l { left: -3mm; } .pc.r { right: -3mm; }
  .pc.t.l { border-top-width: .25mm; border-left-width: .25mm; }
  .pc.t.r { border-top-width: .25mm; border-right-width: .25mm; }
  .pc.b.l { border-bottom-width: .25mm; border-left-width: .25mm; }
  .pc.b.r { border-bottom-width: .25mm; border-right-width: .25mm; }
  .pass { width: 54mm; height: 85.6mm; border-radius: 3.2mm; overflow: hidden; background: #fff; display: flex; flex-direction: column; box-shadow: 0 0 0 .2mm rgba(16,36,42,.18); }
  .pass-head { position: relative; padding: 3.4mm 3.6mm 7mm; color: #fff; background: linear-gradient(150deg, ${theme.primary} 0%, ${theme.primary} 55%, ${theme.accent} 140%); }
  .pass-head::after { content: ""; position: absolute; right: -6mm; top: -6mm; width: 24mm; height: 24mm; border-radius: 50%; border: 3mm solid rgba(255,255,255,.07); }
  .pass-head-slim { padding-bottom: 3.2mm; }
  .pass-row { position: relative; display: flex; justify-content: space-between; align-items: center; gap: 1.6mm; }
  .pass-brand { font-family: "DM Sans", Arial, sans-serif; font-size: 5.6px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; white-space: nowrap; }
  .pass-pill { font-size: 4.6px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #fff; background: rgba(255,255,255,.18); border: .2mm solid rgba(255,255,255,.45); border-radius: 99px; padding: .7mm 1.6mm; text-align: right; line-height: 1.2; }
  .pass-cat { position: relative; margin-top: 4.4mm; font-family: "DM Sans", Arial, sans-serif; font-size: 15px; font-weight: 800; letter-spacing: .02em; text-transform: uppercase; line-height: 1; }
  .pass-sub { position: relative; margin-top: 1mm; font-size: 5.8px; color: rgba(255,255,255,.85); letter-spacing: .06em; text-transform: uppercase; }
  .pass-body { position: relative; flex: 1; padding: 0 3.6mm; display: flex; flex-direction: column; background: ${theme.light}; }
  .pass-avatar { width: 10mm; height: 10mm; margin-top: -5mm; border-radius: 50%; display: grid; place-items: center; background: #fff; color: ${theme.primary}; border: .5mm solid ${theme.light}; box-shadow: 0 .6mm 1.6mm rgba(0,0,0,.12); font-family: "DM Sans", Arial, sans-serif; font-weight: 800; font-size: 8px; }
  .pass-name { margin-top: 2mm; font-family: "DM Sans", Arial, sans-serif; font-weight: 800; font-size: 10.5px; line-height: 1.15; color: ${BRAND.ink}; overflow-wrap: anywhere; }
  .pass-role { margin-top: .8mm; font-size: 6.2px; color: ${BRAND.muted}; }
  .pass-project { margin-top: 1.6mm; align-self: flex-start; max-width: 100%; font-size: 5.4px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: ${theme.primary}; background: #fff; border: .2mm solid ${theme.accent}66; border-radius: 99px; padding: .7mm 1.8mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pass-qr-row { margin-top: auto; margin-bottom: 2.4mm; display: flex; align-items: center; gap: 2.4mm; padding: 1.6mm; border-radius: 2mm; background: #fff; border: .2mm solid ${BRAND.line}; }
  .pass-qr { width: 19mm; height: 19mm; flex: none; background: #fff; }
  .pass-qr img { width: 100%; height: 100%; display: block; }
  .pass-qr-row p { font-size: 4.6px; color: ${BRAND.muted}; line-height: 1.35; overflow-wrap: anywhere; font-family: "Liberation Mono", Consolas, monospace; }
  .pass-qr-row p b { display: block; margin-bottom: .6mm; font-family: "DM Sans", Arial, sans-serif; font-size: 5.6px; color: ${BRAND.ink}; }
  .pass-foot { display: flex; justify-content: space-between; gap: 2mm; padding: 1.6mm 3.6mm; background: ${theme.primary}; color: rgba(255,255,255,.9); font-size: 4.6px; letter-spacing: .06em; text-transform: uppercase; }
  .pass-back-title { margin-top: 3.4mm; font-family: "DM Sans", Arial, sans-serif; font-weight: 800; font-size: 9px; color: ${BRAND.ink}; text-align: center; }
  .pass-back-text { margin-top: .8mm; font-size: 5.6px; color: ${BRAND.muted}; text-align: center; line-height: 1.4; }
  .pass-qr-big { width: 29mm; height: 29mm; margin: 2.6mm auto 0; padding: 1.4mm; border-radius: 2mm; border: .2mm solid ${BRAND.line}; }
  .pass-facts { margin-top: auto; margin-bottom: 2.4mm; display: grid; grid-template-columns: 1fr 1fr; gap: 1mm; }
  .pass-facts div { background: #fff; border-radius: 1.4mm; padding: 1mm 1.4mm; border: .2mm solid ${BRAND.line}; min-width: 0; }
  .pass-facts dt { font-size: 4px; letter-spacing: .1em; text-transform: uppercase; color: ${BRAND.muted}; font-weight: 700; }
  .pass-facts dd { font-size: 5.4px; font-weight: 700; color: ${BRAND.ink}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pass-tips { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; margin-top: 34mm; }
  .pass-tips div { display: flex; gap: 2.6mm; align-items: flex-start; font-size: 9.5px; color: ${BRAND.muted}; }
  .pass-tips .ico { width: 7mm; height: 7mm; padding: 1.5mm; border-radius: 2mm; background: ${BRAND.soft}; color: ${BRAND.teal}; }

  /* impressão */
  .print-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin-bottom: 6mm; }
  .spec { width: 100%; border-collapse: collapse; }
  .spec td { padding: 2.6mm 0; border-top: 1px solid ${BRAND.line}; font-size: 10.5px; vertical-align: top; }
  .spec td:first-child { width: 18mm; font-weight: 700; color: ${BRAND.ink}; }
  .spec td:last-child { color: ${BRAND.muted}; }
  .qr-rules { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; }
  .qr-rules div { padding: 3.4mm; border-radius: 2mm; background: ${BRAND.soft}; }
  .qr-rules b { display: block; font-size: 10.5px; }
  .qr-rules span { font-size: 9.5px; color: ${BRAND.muted}; }
  .checklist { list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: 3.6mm 4mm; }
  .checklist li { display: flex; align-items: center; gap: 2.2mm; font-size: 10px; }
  .checklist .box { width: 3.6mm; height: 3.6mm; border: 1.2px solid ${BRAND.teal}; border-radius: .8mm; flex: none; }
  .mono-link { font-family: "Liberation Mono", Consolas, monospace; font-size: 8.5px !important; color: ${BRAND.teal} !important; overflow-wrap: anywhere; }
  .links { margin-top: 2.6mm; display: grid; gap: 1.4mm; }
  .links div { display: grid; grid-template-columns: 20mm 1fr; font-size: 8.5px; }
  .links dt { font-weight: 700; }
  .links dd { color: ${BRAND.muted}; overflow-wrap: anywhere; }
  .muted-note { margin-top: 2.4mm; }
  .closing { margin-top: 4mm; display: flex; justify-content: space-between; align-items: center; gap: 6mm; padding: 5mm 6mm; border-radius: 3.5mm; color: #fff;
    background: linear-gradient(120deg, ${BRAND.tealDeep}, ${BRAND.teal} 60%, #2f5a5c); }
  .closing .label-strong { color: #ffd3a1; margin-bottom: 1mm; }
  .closing p { font-size: 10.5px; color: rgba(255,255,255,.85); }
  .closing > p { max-width: 80mm; text-align: right; }
  `;
}

/* ----------------------------------------------------------------------------------------------
 * Documento
 * -------------------------------------------------------------------------------------------- */
type BuildParams = {
  submissionId: number;
  data: ExhibitorPdfData;
  passRenderItems: ExhibitorPdfPassRender[];
  passTheme: ExhibitorPassTheme;
  qrDataUri: string;
  voteQrDataUri: string;
  projectQrDataUri: string;
  challengeQrDataUri: string;
  logoDataUri: string | null;
  generatedAt: Date;
  pdfUrl: string | null;
};

export function buildExhibitorPdfHtml(params: BuildParams) {
  const passes = params.passRenderItems;
  const fixedBefore = 5;
  const passStart = fixedBefore + 1;
  const printPageNumber = fixedBefore + passes.length * 2 + 1;
  const totalPages = printPageNumber;
  const chrome = (pageNumber: number, section: string): PageChrome => ({
    data: params.data,
    logoDataUri: params.logoDataUri,
    pageNumber,
    totalPages,
    section,
  });

  const toc = [
    { label: "Plano do dia", page: 2 },
    { label: "Como conduzir uma visita", page: 3 },
    { label: "A Minha Área no telemóvel", page: 4 },
    { label: params.data.competitionEligible ? "Como a equipa ganha pontos" : "Desafio e Passaporte Digital", page: 5 },
    ...(passes.length > 0 ? [{ label: passes.length === 1 ? "Passe do expositor" : `Passes da equipa (${passes.length})`, page: passStart }] : []),
    { label: "Impressão e verificação final", page: printPageNumber },
  ];

  const passPages = passes.map((pass, index) => {
    const frontPage = passStart + index * 2;
    return [
      passSheet({ side: "front", pass, index, total: passes.length, build: params, chrome: chrome(frontPage, "Passe") }),
      passSheet({ side: "back", pass, index, total: passes.length, build: params, chrome: chrome(frontPage + 1, "Passe") }),
    ].join("");
  }).join("");

  return `<!doctype html>
<html lang="pt">
<head>
<meta charset="utf-8" />
<title>${e(params.data.evento)} · Manual do Expositor · ${e(params.data.nome)}</title>
<style>${styles(params.passTheme)}</style>
</head>
<body>
  ${coverPage(params, chrome(1, "Capa"), toc)}
  ${planPage(params, chrome(2, "Plano do dia"))}
  ${visitPage(params, chrome(3, "Como conduzir uma visita"))}
  ${appPage(params, chrome(4, "A Minha Área no telemóvel"))}
  ${scoringPage(params, chrome(5, params.data.competitionEligible ? "Pontos e ranking" : "Desafio e Passaporte Digital"))}
  ${passPages}
  ${printPage(params, chrome(printPageNumber, "Impressão e verificação final"))}
</body>
</html>`;
}
