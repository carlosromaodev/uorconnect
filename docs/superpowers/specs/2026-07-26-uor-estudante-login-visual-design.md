---
document_id: UOR-EST-LOGIN-DESIGN-001
title: UOR Estudante — Login responsivo
status: approved
owner: Produto UOR Estudante
authority: normative
version: 1.0
last_reviewed: 2026-07-26
approved_by: Product Owner
approved_at: 2026-07-26
review_cycle: por alteração material
next_review: após validação da implementação
depends_on:
  - docs/design/uor-estudante-identidade-visual.md
  - docs/vision/uor-connect-v2/requirements/UOR-ESTUDANTE-RF-RNF-REGRAS-NEGOCIO.md
---

# UOR Estudante — Login responsivo

## Objetivo

Substituir o login inicial da UOR Estudante por uma experiência responsiva, profissional e fiel aos mockups aprovados. O resultado deve comunicar confiança institucional, preservar a identidade preto–laranja–marfim e evitar padrões visuais genéricos que não existam nas referências.

Esta especificação cobre apenas `/estudante-login`. A reformulação das páginas privadas será especificada e implementada em entregas posteriores.

## Autoridade visual

Os mockups fornecidos pelo Product Owner nesta revisão são a referência principal de composição para desktop e mobile. A implementação deve preservar:

- Assinatura completa `Estudante — by UOR Connect`.
- Fundo marfim quente, marca fantasma e órbitas finas.
- Hierarquia tipográfica preta, direta e de alto contraste.
- Laranja usado como assinatura, ação e detalhe.
- Formulário com campos amplos, contornos discretos e leitura imediata.
- Composição desktop dividida entre narrativa académica e autenticação.
- Composição mobile em coluna única, sem cartão flutuante ou hero lateral.

Quando houver conflito entre fidelidade visual e WCAG 2.2 AA, a acessibilidade prevalece sem descaracterizar a marca.

## Princípios visuais

### Cores

| Token | Valor | Aplicação |
| --- | --- | --- |
| `brand-ink` | `#050505` | Wordmark, títulos e texto principal |
| `brand-orange` | `#FF5A00` | Logótipo, regras, pontos e órbitas |
| `action-orange` | `#C83F00` | Fundo de ação com texto branco em contraste AA |
| `brand-paper` | `#FAF7F3` | Base do ecrã |
| `brand-surface` | `#FFFFFF` | Painel do formulário desktop e campos |
| `line-default` | `#C8C2BB` | Contorno de campos |
| `text-secondary` | `#5E5954` | Texto auxiliar aprovado para fundo claro |
| `focus-ring` | `#8F2D00` | Indicador de foco sólido |

O `brand-orange` não será usado para texto pequeno sobre fundo claro. Estados de erro, sucesso ou sincronização nunca dependerão apenas da cor.

### Tipografia

- Uma única família sans-serif do produto, com fallback de sistema.
- Pesos permitidos: 400, 500, 600 e 700.
- Título mobile `Entrar`: 31 px, peso 700.
- Wordmark mobile `Estudante`: 30 px, peso 700.
- Labels: mínimo 13 px e peso 600 ou 700.
- Texto de apoio: mínimo 11 px, contraste AA e altura de linha mínima de 1,45.

### Forma e profundidade

- Raios de 10 px nos campos e ação primária.
- Raio de 12 px no painel desktop.
- Sombra apenas no painel desktop, com baixa opacidade e sem efeito de flutuação exagerado.
- Órbitas com linha de 1 px e opacidade máxima de 20%.
- Marca fantasma entre 2% e 3% de opacidade.
- O símbolo principal não recebe fundo, contorno, sombra ou recipiente arredondado.

## Desktop

Em larguras a partir de 1024 px:

- O ecrã ocupa toda a altura disponível.
- A área narrativa ocupa aproximadamente 55% e o formulário 45%.
- A narrativa apresenta:
  - “A tua jornada académica começa aqui.”
  - Uma regra laranja curta.
  - Uma descrição concisa do produto.
  - Três benefícios com ícones `lucide-react`: estudos, agenda e progresso.
- A marca fantasma e as órbitas permanecem atrás da narrativa e não atravessam texto.
- O formulário fica num painel branco de largura controlada, contendo assinatura, título, descrição, campos, ação e nota de segurança.
- O rodapé apresenta copyright e ajuda, sem criar navegação falsa.

## Mobile

Abaixo de 768 px:

- A composição passa a uma única coluna sobre fundo marfim.
- O wordmark fica centrado no topo, seguido pelo título e formulário.
- Não existe painel branco separado; o formulário pertence ao próprio ecrã.
- Uma marca fantasma ocupa a lateral esquerda sem comprometer a leitura.
- Uma órbita parcial aparece no canto superior direito e outra no limite inferior.
- O conteúdo respeita `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)`.
- O botão primário fica visível sem sobreposição por barras do navegador e mantém altura mínima de 56 px.
- O layout suporta 320 px de largura e zoom de 400% sem scroll horizontal.

## Componentes

O login será dividido em unidades com responsabilidade única:

- `StudentProductSignature`: símbolo, nome e assinatura.
- `StudentLoginBackdrop`: marfim, marca fantasma e órbitas.
- `StudentLoginStory`: narrativa e benefícios do desktop.
- `StudentLoginForm`: campos, validação, submissão e estado de erro.
- `StudentField`: label, ajuda, erro, ícone e controlo.
- `StudentPrimaryAction`: ação principal e estado ocupado.
- `StudentLoginSecurityNote`: explicação da autenticação Secretaria/Moodle.

Os componentes visuais serão a primeira fundação reutilizável do design system da UOR Estudante. A lógica de autenticação permanecerá isolada do layout.

## Iconografia

- Usar exclusivamente `lucide-react`, já adotado no UOR Connect.
- Tamanhos: 18, 20 ou 22 px.
- `strokeWidth` entre 1,5 e 1,8.
- Ícones decorativos recebem `aria-hidden="true"`.
- Botões apenas com ícone recebem nome acessível explícito.
- Não usar caixas pastel, gradientes ou círculos atrás dos ícones.

## Fluxo funcional

1. O estudante informa número e palavra-passe da Secretaria.
2. O número é normalizado para 8 a 12 dígitos.
3. A submissão usa o contrato de autenticação existente.
4. Sucesso redireciona apenas para um destino seguro dentro de `/estudante`.
5. Falha da Secretaria impede a entrada e mostra mensagem acionável.
6. Falha temporária do Moodle não impede o login.
7. Durante a submissão, o botão fica ocupado e não permite pedidos duplicados.

Não haverá armazenamento da palavra-passe no browser.

## Ações excluídas

As seguintes ações não serão exibidas até existirem contratos reais:

- Criar conta.
- Recuperar palavra-passe.
- Entrar com código institucional.
- Redes sociais ou autenticação de terceiros.

Não serão criados links mortos para imitar o mockup.

## Acessibilidade

- Exatamente um `main` por vista.
- Um `h1` visível em desktop e mobile.
- Labels nativas, `autocomplete`, `inputMode` e ajuda associada.
- Campos inválidos usam `aria-invalid` e `aria-describedby`.
- O primeiro campo inválido recebe foco após submissão.
- Mensagens dinâmicas usam uma única região `aria-live`.
- Foco com contorno sólido de pelo menos 2 px e contraste mínimo de 3:1.
- Mostrar/ocultar palavra-passe possui nome, estado e target mínimo de 44 px.
- Estado ocupado é anunciado sem substituir silenciosamente o nome da ação.
- Movimento respeita `prefers-reduced-motion`.

## Estados

- `idle`: formulário pronto.
- `invalid_student_number`: erro associado ao número.
- `missing_password`: erro associado à palavra-passe.
- `submitting`: ação bloqueada e estado anunciado.
- `invalid_credentials`: erro de autenticação sem revelar qual campo falhou.
- `network_error`: mensagem de ligação com possibilidade de nova tentativa.
- `success`: redirecionamento seguro.

## Testes e validação

- Testes unitários da normalização, redirect seguro e mensagens por tipo de erro.
- Teste de integração do formulário com o cliente de autenticação simulado.
- Contratos para impedir ações excluídas e manter `/estudante-login` público.
- Playwright em Chromium desktop e mobile.
- Viewports de 320, 375, 768, 1024 e 1440 px.
- Testes de teclado, foco, envio inválido e mostrar/ocultar palavra-passe.
- Verificação de ausência de overflow horizontal.
- Auditoria axe/WCAG 2.2 AA.
- Inspeção visual contra os mockups aprovados.

## Critérios de aceitação

- Desktop e mobile correspondem à linguagem aprovada no companion visual.
- “Estudante” e “Entrar” permanecem legíveis em todos os temas e breakpoints.
- O fundo mobile preserva marfim, marca fantasma e órbitas discretas.
- Nenhuma ação sem backend é apresentada.
- A autenticação e o redirect atuais continuam funcionais.
- Lint, testes específicos, build e Playwright passam no GitHub Actions.
- Nenhuma credencial ou palavra-passe aparece em logs, código, HTML persistido ou telemetria.
