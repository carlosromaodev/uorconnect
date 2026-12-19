# Convites por vagas numeradas — contrato do backend

## Fluxo

O máximo é **39 pessoas**, incluindo o responsável: **1–38 vagas**. Nesta alteração,
o limite da API de equipas por nomes também passa a 39. Os controlos e textos
da interface ainda precisam adotar o mesmo limite.

1. Com a sessão normal do responsável, `POST /submissions/numbered-invite-drafts`
   com `{ vacancyCount, draftId?, form? }`. Recomenda-se gerar um UUID no cliente
   uma vez e reutilizar como `draftId` em tentativas de rede; a mesma chave não
   cria outro link nem renova o prazo. Só habilitar **Copiar link** após receber
   `draftId`, `invitePath`, `vacancyCount`, `expiresAt` e `state`. O link é
   `/equipa/vagas/:token`, diferente dos links nominais.
2. `GET /submissions/numbered-invite-drafts/:id`, `PATCH` (vagas e/ou formulário)
   e `DELETE` (cancela) são exclusivos do responsável. `form` é opcional e guarda
   apenas os campos permitidos de texto e necessidades, não ficheiros nem prova,
   para continuar o formulário. A integração do frontend deve guardar/restaurar
   esses campos se desejado. O prazo é fixo em 24 horas a partir da criação.
3. A submissão normal `POST /submissions` aceita `numberedInviteDraftId` junto
   dos campos exigidos habitualmente, inclusive `members: [nome do responsável]`
   para respeitar o esquema de entrada atual. A API ignora os nomes fornecidos
   na criação em modo numerado, usa o nome oficial do responsável e cria as vagas
   dentro da mesma transação. Validação que falhe não ativa o link. A submissão
   prévia é uma linha privada separada, nunca entra na fila de aprovação.
4. Visitantes consultam `GET /submissions/numbered-invitations/:token` e recebem
   apenas `{ state: "PENDING" | "ACTIVE" | "EXPIRED" }`; rascunho não divulga
   título, nome, identificação, contactos ou número de membros. Quando está ativo:
   - `GET .../:token/vacancies`, após autenticação pela Secretaria, mostra as
     vagas/ocupação e acusa a própria vaga de quem está ligado, sem nomes de terceiros.
   - `POST .../:token/confirm`, com `{ number }`, confirma e guarda o nome da
     Secretaria. A mesma vaga repetida pelo próprio é idempotente. Uma vaga
     ocupada dá 409; outra tentativa da mesma conta no projeto também dá 409.
   - O responsável pode reabrir com
     `POST /submissions/:id/team/numbered-vacancies/:number/reopen`.
     O projeto tem de continuar ativo e desbloqueado. O nome volta a «Vaga N».
5. Para o responsável, o payload da equipa usa o novo caminho em `inviteUrl`.
   O convite nominal e as ações nominais continuam iguais para equipas por nome.
   Não se deve usar gestão de membros nominal numa equipa numerada. O frontend deve
   reconhecer o convite numerado e manter o botão visível sem exigir números reservados.
   A interface de convite deve evitar analítica de URL completa e servir a página
   com `Referrer-Policy: no-referrer`; os endpoints API já ficam fora de cache
   e os segmentos de convite são ocultados nos logs de pedidos do Fastify.
6. Expiração é aplicada no servidor a cada acesso e não precisa de tarefa
   periódica para bloquear link ou submissão. Rascunhos expirados não viram
   candidaturas; limpeza física é uma decisão de retenção separada.

## Desenvolvimento seguro

Nesta alteração não se publica nada nem se executa migração em produção.
A estratégia existente deriva o schema PostgreSQL a partir de
`backend/prisma/schema.prisma`. Rever a alteração aditiva e validar num ambiente
descartável antes de qualquer adoção; não executar comandos de base de dados em
produção como parte da revisão.

No Windows, dentro de `backend` e usando Node compatível com Prisma, executar
contra uma base nova e isolada (nunca apontar para dados reais):

```powershell
$env:DATABASE_PROVIDER='sqlite'
$env:DATABASE_URL='file:./numbered-invite-test-local.db'
$env:UOR_NUMBERED_INVITE_TEST='1'
npx prisma generate
npx prisma db push
npx vitest run src/modules/submission/http/numbered-submission-invite.spec.ts src/modules/submission/domain/submission-format.spec.ts src/modules/submission/http/submission-team.spec.ts
```
