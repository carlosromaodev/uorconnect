import { useRef, useState } from "react";
import { ChevronDown, Download, Files } from "lucide-react";
import { studentDocumentHref, type UorStudentOfficialDataset } from "./api";

const labels: Record<string, string> = {
  title: "Título", name: "Nome", subjectName: "Cadeira", courseName: "Curso",
  paymentReference: "Referência de pagamento", entity: "Entidade", amount: "Valor",
  dueDate: "Vencimento", startDate: "Início", endDate: "Fim", classCode: "Turma",
  room: "Sala", dayOfWeek: "Dia", fileName: "Ficheiro", startTime: "Hora de início",
  endTime: "Hora de fim", progressPercent: "Progresso (%)", academicPeriod: "Período",
  status: "Estado", subject: "Cadeira", date: "Data", description: "Descrição",
};

function label(key: string) {
  return labels[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ")
    .replace(/^./, (char) => char.toUpperCase());
}

function display(value: unknown) {
  if (value == null || value === "") return "Não indicado";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (Array.isArray(value)) return value.filter((item) => ["string", "number"].includes(typeof item)).map(String).join(", ") || "Não indicado";
  return typeof value === "object" ? "Informação detalhada" : String(value);
}

// These are already authenticated DTOs. Internal references, IDs and action
// flags are for routing only, never displayed or treated as URLs.
const internalField = /^(?:id|.+Id|.*(?:token|password|cookie|credential|secret|pathname|downloadUrl|internalUrl|sessionId).*|chargeRef|downloadAvailable|openAvailable)$/i;

function RecordsPage({
  dataset, onNext, recordCount, loadingMore, nextError,
}: {
  dataset: UorStudentOfficialDataset;
  onNext?: () => Promise<void>;
  recordCount?: number;
  loadingMore?: boolean;
  nextError?: boolean;
}) {
  if (!dataset.items.length) {
    return <div className="uor-student-record-empty"><Files size={22} aria-hidden="true" />Ainda não existem dados oficiais disponíveis nesta secção.</div>;
  }
  return (
    <div className="uor-student-records">
      {dataset.items.map((item, index) => {
        const { attributes } = item;
        const named = ["title", "name", "subjectName", "subject", "courseName", "fileName"]
          .find((key) => typeof attributes[key] === "string" && (attributes[key] as string).trim());
        const fields = Object.entries(attributes).filter(([key, value]) => key !== named
          && !internalField.test(key) && (value == null || typeof value !== "object" || Array.isArray(value)));
        const prominent = fields.slice(0, 3);
        const remaining = fields.slice(3);
        const href = studentDocumentHref(dataset.domain, item);
        const material = dataset.domain === "learning.materials";
        return (
          <article key={item.id} className="uor-student-record">
            <h3>{named ? display(attributes[named]) : `Registo ${index + 1}`}</h3>
            {prominent.length ? (
              <dl>{prominent.map(([key, value]) => <div key={key}><dt>{label(key)}</dt><dd>{display(value)}</dd></div>)}</dl>
            ) : null}
            {remaining.length ? (
              <details>
                <summary>Mais detalhes <ChevronDown size={16} aria-hidden="true" /></summary>
                <dl>{remaining.map(([key, value]) => <div key={key}><dt>{label(key)}</dt><dd>{display(value)}</dd></div>)}</dl>
              </details>
            ) : null}
            {href ? (
              <a className="uor-student-action" href={href} download target="_blank" rel="noopener noreferrer">
                <Download size={16} aria-hidden="true" />{material ? "Descarregar material" : "Descarregar referência"}
                {named && <span className="sr-only">: {display(attributes[named])}</span>}
              </a>
            ) : null}
          </article>
        );
      })}
      {onNext ? (
        <div className="uor-student-more-records">
          <p role="status">{recordCount ?? dataset.items.length} registos apresentados{dataset.pagination.total !== null ? ` de ${dataset.pagination.total}` : ""}.</p>
          <button type="button" className="uor-student-action" onClick={() => void onNext()} disabled={loadingMore}>
            {loadingMore ? "A carregar…" : "Carregar mais"}
          </button>
          {nextError && <p role="alert">Não foi possível carregar mais registos. Tenta novamente.</p>}
        </div>
      ) : null}
    </div>
  );
}

export default function StudentRecords({ dataset, next }: {
  dataset: UorStudentOfficialDataset;
  next?: (cursor: string) => Promise<UorStudentOfficialDataset>;
}) {
  const pending = useRef(false);
  const [more, setMore] = useState<UorStudentOfficialDataset[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextError, setNextError] = useState(false);
  const last = more.at(-1) ?? dataset;
  const items = [...new Map([dataset, ...more].flatMap((page) => page.items).map((item) => [item.id, item])).values()];
  const cursor = last.pagination.hasMore ? last.pagination.nextCursor : null;
  const seenCursors = [dataset, ...more.slice(0, -1)].map((page) => page.pagination.nextCursor);
  const canLoad = next && cursor && (!more.length || !seenCursors.includes(cursor));

  async function load() {
    if (!next || !cursor || pending.current) return;
    pending.current = true;
    setLoadingMore(true);
    setNextError(false);
    try { const page = await next(cursor); setMore((previous) => [...previous, page]); }
    catch { setNextError(true); }
    finally { pending.current = false; setLoadingMore(false); }
  }

  return <RecordsPage dataset={{ ...last, items }} onNext={canLoad ? load : undefined} recordCount={items.length}
    loadingMore={loadingMore} nextError={nextError} />;
}
