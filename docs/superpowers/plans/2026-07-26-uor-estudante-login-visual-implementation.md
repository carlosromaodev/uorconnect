# UOR Estudante Login Visual Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir o login responsivo aprovado da UOR Estudante, fiel aos mockups desktop/mobile, acessível e integrado ao contrato de autenticação existente.

**Architecture:** A página continuará a ser montada por `UorStudentLogin`, mas a apresentação será dividida em componentes de marca, narrativa e formulário. Tokens CSS escopados governarão cores, tipografia, forma, foco e responsividade; a lógica pura de validação e redirect será extraída para testes sem DOM. O cliente `api.auth.login` e as rotas públicas/privadas permanecem inalterados.

**Tech Stack:** React 18, TypeScript, React Router, lucide-react, CSS escopado, Vitest, Testing Library, Playwright e GitHub Actions.

---

## Estrutura de ficheiros

- Criar `frontend/src/features/uor-student/design/uor-student-tokens.css`: tokens semânticos compartilhados pelo produto.
- Criar `frontend/src/features/uor-student/design/StudentProductSignature.tsx`: símbolo, wordmark e assinatura.
- Criar `frontend/src/features/uor-student/login/student-login.validation.ts`: normalização, validação e redirect seguro.
- Criar `frontend/src/features/uor-student/login/student-login.validation.spec.ts`: testes da lógica pura.
- Criar `frontend/src/features/uor-student/login/StudentLoginBackdrop.tsx`: marca fantasma e órbitas decorativas.
- Criar `frontend/src/features/uor-student/login/StudentLoginStory.tsx`: narrativa e três benefícios desktop.
- Criar `frontend/src/features/uor-student/login/StudentLoginForm.tsx`: campos, erros, submissão e nota de segurança.
- Criar `frontend/src/features/uor-student/login/uor-student-login.css`: composição desktop/mobile aprovada.
- Modificar `frontend/src/features/uor-student/UorStudentLogin.tsx`: composição e autenticação.
- Modificar `frontend/src/App.tsx`: eliminar landmarks `main` aninhados nas rotas UOR Estudante.
- Modificar `frontend/src/features/uor-student/UorStudentApp.spec.tsx`: manter os contratos privados existentes.
- Criar `frontend/src/features/uor-student/UorStudentLogin.spec.tsx`: testes comportamentais e acessíveis.
- Modificar `frontend/e2e/uor-student.spec.ts`: QA desktop/mobile do novo login.

### Task 1: Lógica pura e contratos do login

**Files:**
- Create: `frontend/src/features/uor-student/login/student-login.validation.ts`
- Create: `frontend/src/features/uor-student/login/student-login.validation.spec.ts`

- [ ] **Step 1: Escrever os testes que falham**

```ts
import { describe, expect, it } from "vitest";
import {
  normalizeStudentNumber,
  safeStudentRedirect,
  validateStudentLogin,
} from "./student-login.validation";

describe("student login validation", () => {
  it("normaliza o número sem aceitar caracteres externos", () => {
    expect(normalizeStudentNumber(" 2024-0000 ")).toBe("20240000");
  });

  it("associa erros aos campos corretos", () => {
    expect(validateStudentLogin("2024", "")).toEqual({
      studentNumber: "Indica um número de estudante válido, entre 8 e 12 dígitos.",
      password: "Indica a palavra-passe da Secretaria.",
    });
  });

  it("aceita apenas redirects internos do produto", () => {
    expect(safeStudentRedirect("%2Festudante%2Fnotas")).toBe("/estudante/notas");
    expect(safeStudentRedirect("https%3A%2F%2Fevil.example")).toBe("/estudante");
  });
});
```

- [ ] **Step 2: Executar os testes e confirmar a falha**

Run: `cd frontend && npx vitest run src/features/uor-student/login/student-login.validation.spec.ts`

Expected: FAIL porque `student-login.validation.ts` ainda não existe.

- [ ] **Step 3: Implementar normalização, validação e redirect**

```ts
export type StudentLoginErrors = {
  studentNumber?: string;
  password?: string;
};

export function normalizeStudentNumber(value: string) {
  return value.replace(/\D/g, "").slice(0, 12);
}

export function validateStudentLogin(studentNumber: string, password: string): StudentLoginErrors {
  const errors: StudentLoginErrors = {};
  const normalized = normalizeStudentNumber(studentNumber);
  if (normalized.length < 8 || normalized.length > 12) {
    errors.studentNumber = "Indica um número de estudante válido, entre 8 e 12 dígitos.";
  }
  if (!password) errors.password = "Indica a palavra-passe da Secretaria.";
  return errors;
}

export function safeStudentRedirect(value: string | null) {
  if (!value) return "/estudante";
  try {
    const decoded = decodeURIComponent(value);
    return decoded === "/estudante" || decoded.startsWith("/estudante/")
      ? decoded
      : "/estudante";
  } catch {
    return "/estudante";
  }
}
```

- [ ] **Step 4: Confirmar que os testes passam**

Run: `cd frontend && npx vitest run src/features/uor-student/login/student-login.validation.spec.ts`

Expected: 3 testes aprovados.

### Task 2: Tokens e assinatura visual

**Files:**
- Create: `frontend/src/features/uor-student/design/uor-student-tokens.css`
- Create: `frontend/src/features/uor-student/design/StudentProductSignature.tsx`
- Test: `frontend/src/features/uor-student/UorStudentLogin.spec.tsx`

- [ ] **Step 1: Criar um contrato visual inicialmente falho**

```tsx
it("apresenta a assinatura completa sem recipiente de ícone", () => {
  renderLogin();
  expect(screen.getByRole("img", { name: "UOR Estudante" })).toBeInTheDocument();
  expect(screen.getByText("by UOR Connect")).toBeInTheDocument();
  expect(screen.getByTestId("student-product-signature")).not.toHaveClass("rounded-2xl");
});
```

- [ ] **Step 2: Executar o teste e confirmar a falha**

Run: `cd frontend && npx vitest run src/features/uor-student/UorStudentLogin.spec.tsx`

Expected: FAIL porque a assinatura nova ainda não existe.

- [ ] **Step 3: Criar tokens semânticos escopados**

```css
.uor-student-scope {
  --student-ink: #050505;
  --student-brand-orange: #ff5a00;
  --student-action-orange: #c83f00;
  --student-paper: #faf7f3;
  --student-surface: #ffffff;
  --student-line: #c8c2bb;
  --student-line-soft: #e8e3dd;
  --student-text-secondary: #5e5954;
  --student-focus: #8f2d00;
  --student-error: #a52716;
  --student-radius-field: 10px;
  --student-radius-panel: 12px;
  --student-shadow-panel: 0 18px 50px rgb(30 22 15 / 8%);
  color: var(--student-ink);
  font-family: "DM Sans", ui-sans-serif, system-ui, sans-serif;
}
```

- [ ] **Step 4: Implementar a assinatura reutilizável**

```tsx
type Props = { size?: "compact" | "default"; className?: string };

export function StudentProductSignature({ size = "default", className }: Props) {
  return (
    <div data-testid="student-product-signature" className={className}>
      <img src="/uor-estudante-mark.svg" alt="UOR Estudante" />
      <strong>Estudante</strong>
      <span aria-hidden="true" />
      <small>by UOR Connect</small>
    </div>
  );
}
```

- [ ] **Step 5: Confirmar o contrato**

Run: `cd frontend && npx vitest run src/features/uor-student/UorStudentLogin.spec.tsx`

Expected: teste da assinatura aprovado.

### Task 3: Composição visual desktop e mobile

**Files:**
- Create: `frontend/src/features/uor-student/login/StudentLoginBackdrop.tsx`
- Create: `frontend/src/features/uor-student/login/StudentLoginStory.tsx`
- Create: `frontend/src/features/uor-student/login/uor-student-login.css`

- [ ] **Step 1: Escrever os contratos de composição**

```tsx
it("mantém narrativa apenas no desktop e um único formulário", () => {
  renderLogin();
  expect(screen.getByRole("heading", { name: "A tua jornada académica começa aqui." })).toBeInTheDocument();
  expect(screen.getAllByRole("form")).toHaveLength(1);
  expect(screen.getByTestId("student-login-backdrop")).toBeInTheDocument();
});
```

- [ ] **Step 2: Implementar o backdrop sem conteúdo semântico**

```tsx
export function StudentLoginBackdrop() {
  return (
    <div data-testid="student-login-backdrop" className="student-login-backdrop" aria-hidden="true">
      <img src="/uor-estudante-mark.svg" alt="" className="student-login-backdrop__mark" />
      <span className="student-login-backdrop__orbit student-login-backdrop__orbit--top" />
      <span className="student-login-backdrop__orbit student-login-backdrop__orbit--bottom" />
    </div>
  );
}
```

- [ ] **Step 3: Implementar a narrativa com Lucide**

```tsx
import { BookOpen, CalendarDays, ChartNoAxesCombined } from "lucide-react";

const benefits = [
  { Icon: BookOpen, label: "Os teus estudos organizados" },
  { Icon: CalendarDays, label: "Agenda e prazos sempre contigo" },
  { Icon: ChartNoAxesCombined, label: "Acompanha o teu progresso" },
];

export function StudentLoginStory() {
  return (
    <section className="student-login-story" aria-labelledby="student-login-story-title">
      <div>
        <h2 id="student-login-story-title">A tua jornada académica começa aqui.</h2>
        <span className="student-login-story__rule" aria-hidden="true" />
        <p>Acede aos teus estudos, consulta a agenda, gere as tuas tarefas e acompanha o teu progresso — tudo num só lugar.</p>
      </div>
      <ul>{benefits.map(({ Icon, label }) => <li key={label}><Icon aria-hidden="true" /><span>{label}</span></li>)}</ul>
    </section>
  );
}
```

- [ ] **Step 4: Criar a composição CSS responsiva**

```css
.student-login-page {
  position: relative;
  min-height: 100svh;
  overflow: hidden;
  background:
    radial-gradient(circle at 92% 4%, rgb(255 90 0 / 5%), transparent 30%),
    linear-gradient(145deg, #faf7f3, #fffefd 52%, #faf6f1);
}

.student-login-layout {
  position: relative;
  z-index: 1;
  min-height: 100svh;
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(420px, 0.9fr);
}

@media (max-width: 767px) {
  .student-login-layout { display: block; }
  .student-login-story { display: none; }
  .student-login-panel {
    width: min(100%, 440px);
    min-height: 100svh;
    margin: 0 auto;
    padding: max(38px, env(safe-area-inset-top)) 24px max(28px, env(safe-area-inset-bottom));
    background: transparent;
    border: 0;
    box-shadow: none;
  }
}
```

- [ ] **Step 5: Executar o contrato visual**

Run: `cd frontend && npx vitest run src/features/uor-student/UorStudentLogin.spec.tsx`

Expected: composição, narrativa e backdrop aprovados.

### Task 4: Formulário acessível e integração

**Files:**
- Create: `frontend/src/features/uor-student/login/StudentLoginForm.tsx`
- Modify: `frontend/src/features/uor-student/UorStudentLogin.tsx`
- Modify: `frontend/src/App.tsx`
- Test: `frontend/src/features/uor-student/UorStudentLogin.spec.tsx`

- [ ] **Step 1: Escrever testes comportamentais**

```tsx
it("associa erro ao número inválido e move o foco", async () => {
  const user = userEvent.setup();
  renderLogin();
  await user.click(screen.getByRole("button", { name: "Entrar" }));
  const input = screen.getByLabelText("Número de estudante");
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(input).toHaveFocus();
});

it("autentica e preserva redirect interno", async () => {
  vi.mocked(api.auth.login).mockResolvedValue({ success: true });
  const user = userEvent.setup();
  renderLogin("/estudante-login?redirect=%2Festudante%2Fnotas");
  await user.type(screen.getByLabelText("Número de estudante"), "20240000");
  await user.type(screen.getByLabelText("Palavra-passe"), "segredo-seguro");
  await user.click(screen.getByRole("button", { name: "Entrar" }));
  expect(api.auth.login).toHaveBeenCalledWith("20240000", "segredo-seguro", "uorconnect", "uor", "studentNumber");
});
```

- [ ] **Step 2: Implementar o formulário com refs e uma única live region**

```tsx
const studentNumberRef = useRef<HTMLInputElement>(null);
const passwordRef = useRef<HTMLInputElement>(null);
const [errors, setErrors] = useState<StudentLoginErrors>({});

function validateAndFocus() {
  const next = validateStudentLogin(studentNumber, password);
  setErrors(next);
  if (next.studentNumber) studentNumberRef.current?.focus();
  else if (next.password) passwordRef.current?.focus();
  return Object.keys(next).length === 0;
}
```

Cada campo deve receber:

```tsx
aria-invalid={Boolean(errors.studentNumber)}
aria-describedby={errors.studentNumber ? "student-number-error" : "student-number-help"}
```

O botão deve manter o nome acessível:

```tsx
<button type="submit" disabled={submitting} aria-busy={submitting}>
  <span>{submitting ? "A validar…" : "Entrar"}</span>
  <ArrowRight aria-hidden="true" />
</button>
```

- [ ] **Step 3: Compor a página e manter o contrato da API**

```tsx
export default function UorStudentLogin() {
  return (
    <main className="uor-student-scope student-login-page">
      <StudentLoginBackdrop />
      <div className="student-login-layout">
        <StudentLoginStory />
        <section className="student-login-panel" aria-labelledby="student-login-title">
          <StudentProductSignature />
          <StudentLoginForm />
        </section>
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Corrigir o landmark externo**

Em `App.tsx`, substituir apenas o elemento externo, sem tocar nas rotas:

```diff
-      <main className="flex-1">
+      <div className="flex-1" role={studentProductRoute ? undefined : "main"}>
         <Suspense fallback={<RouteFallback />}>
           <Routes>
             ...
           </Routes>
         </Suspense>
-      </main>
+      </div>
```

As linhas entre `<Routes>` e `</Routes>` permanecem byte a byte iguais; `...` no diff representa contexto não modificado, não código a inserir.

- [ ] **Step 5: Executar testes do produto**

Run: `cd frontend && npm run test:uor-student`

Expected: todos os testes UOR Estudante aprovados.

### Task 5: QA browser e gates de entrega

**Files:**
- Modify: `frontend/e2e/uor-student.spec.ts`
- Modify: `.github/workflows/uor-student-frontend.yml` apenas se o comando de QA mudar

- [ ] **Step 1: Expandir os testes Playwright**

```ts
test("login responde sem overflow e mantém hierarquia", async ({ page }) => {
  await page.goto("/estudante-login");
  await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
  await expect(page.getByText("Estudante", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("login inválido comunica e foca o primeiro erro", async ({ page }) => {
  await page.goto("/estudante-login");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByLabel("Número de estudante")).toBeFocused();
  await expect(page.getByLabel("Número de estudante")).toHaveAttribute("aria-invalid", "true");
});
```

- [ ] **Step 2: Validar qualidade estática**

Run: `cd frontend && npm run lint`

Expected: 0 erros.

- [ ] **Step 3: Validar testes e build**

Run: `cd frontend && npm run test:uor-student && npm run build`

Expected: testes aprovados e build concluído.

- [ ] **Step 4: Validar browser desktop e mobile**

Run: `cd frontend && npm run test:e2e`

Expected: todos os projetos Chromium aprovados.

- [ ] **Step 5: Inspecionar screenshots**

Capturar `/estudante-login` em 375×812 e 1440×1000, comparar com os mockups aprovados e verificar:

- Wordmark e `Entrar` em alto contraste.
- Fundo marfim, marca fantasma e órbitas.
- Painel apenas no desktop.
- Botão visível e sem sobreposição.
- Nenhum link ou ação sem backend.

- [ ] **Step 6: Atualizar estado documental e criar commit**

Marcar este plano concluído apenas após todos os gates e executar:

```bash
git add frontend/src/features/uor-student frontend/src/App.tsx frontend/e2e/uor-student.spec.ts docs/superpowers
git commit -m "feat(uor-estudante): redesenhar login responsivo"
```
