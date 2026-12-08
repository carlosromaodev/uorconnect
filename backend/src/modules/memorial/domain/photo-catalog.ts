/**
 * Event photographs kept in the memorial. Each one was looked at and tied to
 * what it shows: a project stand (by the team shirts and banners), a talk,
 * the audience or the organisation. `submissionId` links a photo to its
 * project; photos without it belong to the event as a whole.
 * The files are served by the frontend from /memorial/<key>.jpeg.
 */
export type MemorialMoment = "ABERTURA" | "PALESTRAS" | "STANDS" | "EQUIPAS" | "VISITANTES" | "AUDITÓRIO" | "PROTOCOLO" | "CULTURA";

export type MemorialPhoto = {
  key: string;
  caption: string;
  detail: string;
  moment: MemorialMoment;
  submissionId?: number;
  /** The photo that stands in front of its project (cards, deck, project page). */
  cover?: boolean;
  orientation: "portrait" | "landscape";
};

export const memorialPhotos: readonly MemorialPhoto[] = [
  { key: "f23", caption: "UNITIC recebe a comitiva", detail: "Equipa da UNITIC com os convidados de honra, à entrada do edifício.", moment: "EQUIPAS", submissionId: 20, orientation: "landscape" },
  { key: "f02", caption: "Equipa Ecopower Angola", detail: "A equipa junto da maqueta da casa sustentável, no stand da feira.", moment: "STANDS", submissionId: 26, cover: true, orientation: "landscape" },
  { key: "f11", caption: "Abertura oficial", detail: "Intervenção de abertura no auditório da Universidade Óscar Ribas.", moment: "ABERTURA", orientation: "portrait" },
  { key: "f05", caption: "Visita ao stand Undjami Digital", detail: "Convidados e equipa Undjami Digital: conectar talentos ao futuro.", moment: "STANDS", submissionId: 22, orientation: "portrait" },
  { key: "f27", caption: "Equipa UNITIC", detail: "A equipa da UNITIC no seu stand, com o tutor de inteligência artificial.", moment: "EQUIPAS", submissionId: 20, cover: true, orientation: "landscape" },
  { key: "f21", caption: "Demonstração no stand Eleven", detail: "A equipa Eleven apresenta a solução a um convidado.", moment: "STANDS", submissionId: 56, cover: true, orientation: "landscape" },
  { key: "f01", caption: "Palestra no auditório", detail: "Uma das oradoras convidadas durante a sua intervenção.", moment: "PALESTRAS", orientation: "portrait" },
  { key: "f08", caption: "Equipa Undjami Digital", detail: "A equipa completa da Undjami Digital diante do seu stand.", moment: "EQUIPAS", submissionId: 22, cover: true, orientation: "landscape" },
  { key: "f20", caption: "Visita ao stand ILUDUS TECH", detail: "Convidados conhecem as soluções web e apps da ILUDUS TECH.", moment: "STANDS", submissionId: 35, cover: true, orientation: "landscape" },
  { key: "f09", caption: "Auditório cheio", detail: "Estudantes e convidados acompanham as sessões do workshop.", moment: "AUDITÓRIO", orientation: "landscape" },
  { key: "f12", caption: "Palestra no auditório", detail: "Oradora convidada partilha a sua experiência com os estudantes.", moment: "PALESTRAS", orientation: "portrait" },
  { key: "f22", caption: "Stand UNITIC", detail: "Membros da UNITIC recebem os visitantes no stand.", moment: "STANDS", submissionId: 20, orientation: "landscape" },
  { key: "f13", caption: "Undjami Digital com convidado", detail: "A equipa Undjami Digital acompanha um convidado na visita ao stand.", moment: "STANDS", submissionId: 22, orientation: "landscape" },
  { key: "f04", caption: "Convidados de honra", detail: "Fotografia de grupo com os convidados e a organização.", moment: "ABERTURA", orientation: "landscape" },
  { key: "f29", caption: "Stand J9B Entertainment", detail: "Agenciamento de artistas e gestão de carreiras, presente na feira.", moment: "STANDS", orientation: "landscape" },
  { key: "f16", caption: "Conversa no stand Eleven", detail: "Visitantes conversam com a equipa Eleven junto ao painel do projeto.", moment: "STANDS", submissionId: 56, orientation: "landscape" },
  { key: "f25", caption: "Abertura oficial", detail: "Discurso no púlpito da Universidade Óscar Ribas.", moment: "ABERTURA", orientation: "portrait" },
  { key: "f06", caption: "Equipa Undjami Digital", detail: "Membros da Undjami Digital no stand, entre visitas.", moment: "EQUIPAS", submissionId: 22, orientation: "landscape" },
  { key: "f28", caption: "Entrevista na feira", detail: "A equipa Eleven entrevista um expositor da J9B Entertainment.", moment: "VISITANTES", submissionId: 56, orientation: "portrait" },
  { key: "f18", caption: "Plateia do workshop", detail: "Convidados e estudantes na primeira fila do auditório.", moment: "AUDITÓRIO", orientation: "portrait" },
  { key: "f26", caption: "Momento cultural", detail: "Atuação musical durante o programa no auditório.", moment: "CULTURA", orientation: "portrait" },
  { key: "f19", caption: "Visitantes na feira", detail: "Estudantes percorrem os stands durante a exposição.", moment: "VISITANTES", orientation: "landscape" },
  { key: "f15", caption: "Undjami Digital com convidado", detail: "Mais um momento da visita ao stand Undjami Digital.", moment: "STANDS", submissionId: 22, orientation: "landscape" },
  { key: "f14", caption: "Equipa de logística e protocolo", detail: "A equipa que acolheu convidados e participantes.", moment: "PROTOCOLO", orientation: "portrait" },
  { key: "f07", caption: "Participantes do workshop", detail: "Estudantes com a camisola do workshop, entre os stands.", moment: "VISITANTES", orientation: "landscape" },
  { key: "f24", caption: "Encontros na feira", detail: "Participantes à entrada da exposição.", moment: "VISITANTES", orientation: "portrait" },
  { key: "f17", caption: "Equipa de protocolo", detail: "Membro da equipa de protocolo na zona dos stands.", moment: "PROTOCOLO", orientation: "portrait" },
  { key: "f03", caption: "No auditório", detail: "Participante acompanha uma das sessões.", moment: "AUDITÓRIO", orientation: "portrait" },
  { key: "f10", caption: "No auditório", detail: "Participantes atentos durante as apresentações.", moment: "AUDITÓRIO", orientation: "landscape" },
  { key: "f30", caption: "No auditório", detail: "Uma participante sorri entre duas sessões.", moment: "AUDITÓRIO", orientation: "portrait" },
];
