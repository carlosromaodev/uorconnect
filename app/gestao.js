"use strict";
/* Áreas da administração desta app. O que cada lista mostra e grava está em admin.js. */
const TY={DEBATE:"Mesa de debate",EXPO:"Exposição",WORKSHOP:"Workshop",PANEL:"Painel",PRESENTATION:"Apresentação",NET:"Networking",CEREMONY:"Cerimónia",BREAK:"Momento cultural"};
window.G={
  grupos:[["Dia da feira",["hoje","aprovar","votacao","entradas","vencedores"]],["Conteúdo",["evento","agenda","palestrantes","perguntas","memorial","cursos"]],["Participação",["comentarios","desafios","certificados"]],["Pessoas",["estudantes","juri","acessos"]],["Mensagens",["enviar","pedidos","precos"]],["Organização",["tarefas2","registo2"]]],
  nomes:{
    hoje:["Hoje","O que está à tua espera e como corre a feira","resumo início"],
    aprovar:["Inscrições","Candidaturas, equipas e pagamentos","aprovar projetos candidaturas comprovativo"],
    votacao:["Votação","Pausar, retomar e acompanhar","votos pausa classificação bolsa carteira"],
    vencedores:["Vencedores","Quando se anunciam os três primeiros","pódio prémios"],
    evento:["Feira","Data, local, fases e regras da inscrição","evento dados prazos iban valor"],
    agenda:["Cronograma","O programa do dia da feira","agenda horário atividades"],
    palestrantes:["Palestrantes","Fotografia, biografia e tema de cada um","oradores"],
    perguntas:["Perguntas","Dúvidas frequentes e as suas respostas","faq ajuda"],
    memorial:["Memorial","Fotografias que as equipas enviaram","fotos memórias"],
    pedidos:["Pedidos de mensagens","Confirma o pagamento e aprova o envio","sms whatsapp comprovativo pago expositor"],
    precos:["Preços e pagamento","Quanto custa cada mensagem e para onde se paga","referência telefone preço"],
    entradas:["Entradas","Quem já chegou à feira","check-in porta presença passe qr"],
    cursos:["Cursos","Formações, inscritos e comprovativos","formação inscrição"],
    comentarios:["Comentários","Dar pontos às boas críticas e apagar o que não serve","moderação crítica"],
    desafios:["Desafios dos stands","Perguntas criadas pelas equipas","quiz passaporte"],
    certificados:["Certificados","Emitir, abrir e anular","diploma participação"],
    estudantes:["Estudantes","Procurar por nome, curso, ano e turma","contas alunos turma"],
    juri:["Júri","Quem avalia e o código de entrada","jurados código"],
    acessos:["Acessos","Quem abre a administração e o que pode ver","permissões equipa segurança"],
    enviar:["Enviar mensagens","SMS e WhatsApp da organização","campanha aviso turma curso ano"],
    tarefas2:["Tarefas","O que falta fazer e quem trata","equipa prazo"],
    registo2:["Registo","Quem fez o quê na administração","auditoria histórico"]
  },
  abas:{votacao:[["estado","Agora"],["bolsa","Bolsa"]],evento:[["dados","Dados"],["fases","Até à feira"],["regras","Inscrição"]]},
  listas:{}
};
