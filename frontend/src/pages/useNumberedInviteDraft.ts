import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api, type NumberedInviteDraft, type NumberedInviteDraftForm } from "@/lib/api";

function draftKey(studentId: number) { return "uor:numbered-invite-draft:" + studentId; }
function readDraftId(studentId: number) {
  try { return localStorage.getItem(draftKey(studentId)); } catch { return null; }
}
function setDraftId(studentId: number, id: string | null) {
  try {
    if (id) localStorage.setItem(draftKey(studentId), id);
    else localStorage.removeItem(draftKey(studentId));
  } catch { /* private mode can disable persistence */ }
}
function makeDraftId() {
  return crypto.randomUUID();
}
const initial = { draft: null, recovering: false, recoveryError: null, saveError: null };
type State = {
  draft: NumberedInviteDraft | null;
  recovering: boolean;
  recoveryError: string | null;
  saveError: string | null;
};

export function useNumberedInviteDraft({
  studentId, form, onRecover,
}: {
  studentId: number | null;
  form: NumberedInviteDraftForm;
  onRecover: (draft: NumberedInviteDraft) => void;
}) {
  const [state, setState] = useState<State>(initial);
  const [savingChanges, setSavingChanges] = useState(false);
  const [retry, setRetry] = useState(0);
  const id = useRef<string | null>(null);
  const lastSavedForm = useRef("");
  const queue = useRef<Promise<void>>(Promise.resolve());
  const queuedTimer = useRef<number | undefined>(undefined);
  const operation = useRef(0);
  const recoveryCallback = useRef(onRecover);
  recoveryCallback.current = onRecover;
  const key = JSON.stringify(form);

  useEffect(() => {
    const version = ++operation.current;
    setState(initial);
    id.current = studentId ? readDraftId(studentId) : null;
    lastSavedForm.current = "";
    if (!studentId || !id.current) return;
    setState((current) => ({ ...current, recovering: true }));
    const readId = id.current;
    api.submissions.getNumberedInviteDraft(readId)
      .then((draft) => {
        if (operation.current !== version) return;
        if (draft.state === "ACTIVE") {
          setDraftId(studentId, null);
          id.current = null;
          return;
        }
        lastSavedForm.current = JSON.stringify(draft.form ?? {});
        setState((current) => ({ ...current, draft }));
        recoveryCallback.current(draft);
      })
      .catch((error: unknown) => {
        if (operation.current !== version) return;
        if (error instanceof ApiError && error.status === 404) {
          setDraftId(studentId, null);
          id.current = null;
        } else {
          setState((current) => ({ ...current, recoveryError: "Não foi possível recuperar o convite. Tenta novamente antes de submeter." }));
        }
      })
      .finally(() => {
        if (operation.current === version) setState((current) => ({ ...current, recovering: false }));
      });
    return () => { if (operation.current === version) operation.current++; };
  }, [studentId, retry]);

  const activeDraftId = state.draft?.state === "PENDING" ? state.draft.draftId : null;
  useEffect(() => {
    if (!activeDraftId || key === lastSavedForm.current || state.recovering) return;
    const version = operation.current;
    queuedTimer.current = window.setTimeout(() => {
      queuedTimer.current = undefined;
      queue.current = queue.current.catch(() => {}).then(async () => {
        if (operation.current !== version || key === lastSavedForm.current) return;
        setSavingChanges(true);
        try {
          const result = await api.submissions.updateNumberedInviteDraft(activeDraftId, { form: JSON.parse(key) });
          if (operation.current !== version) return;
          lastSavedForm.current = key;
          setState((current) => ({ ...current, draft: result, saveError: null }));
        } catch (error) {
          if (operation.current !== version) return;
          if (error instanceof ApiError && error.status === 410) {
            setState((current) => ({ ...current, draft: current.draft ? { ...current.draft, state: "EXPIRED" } : null }));
          } else {
            setState((current) => ({ ...current, saveError: "Alterações ainda não guardadas. Podes continuar a preencher ou submeter." }));
          }
        } finally {
          if (operation.current === version) setSavingChanges(false);
        }
      });
    }, 450);
    return () => {
      window.clearTimeout(queuedTimer.current);
      queuedTimer.current = undefined;
    };
  }, [activeDraftId, key, state.recovering]);

  const generate = async (count: number) => {
    if (!studentId) throw new Error("Inicia sessão antes de gerar o convite.");
    if (!id.current) {
      id.current = makeDraftId();
      setDraftId(studentId, id.current);
    }
    const nextId = id.current;
    try {
      const draft = await api.submissions.createNumberedInviteDraft({ draftId: nextId, vacancyCount: count, form });
      lastSavedForm.current = key;
      setState({ ...initial, draft });
    } catch (error) {
      if (error instanceof ApiError && [400, 403, 422].includes(error.status)) {
        id.current = null;
        setDraftId(studentId, null);
      }
      throw error;
    }
  };

  const clear = useCallback(() => {
    operation.current++;
    window.clearTimeout(queuedTimer.current);
    queuedTimer.current = undefined;
    if (studentId) setDraftId(studentId, null);
    id.current = null;
    lastSavedForm.current = "";
    setSavingChanges(false);
    setState(initial);
  }, [studentId]);

  const cancel = async () => {
    if (!id.current) return;
    window.clearTimeout(queuedTimer.current);
    queuedTimer.current = undefined;
    await queue.current.catch(() => {});
    try {
      if (state.draft?.state !== "EXPIRED") await api.submissions.cancelNumberedInviteDraft(id.current);
    } catch (error) {
      if (!(error instanceof ApiError && [404, 410].includes(error.status))) throw error;
    }
    clear();
  };

  return {
    ...state, savingChanges, generate, cancel, clear,
    retryRecovery: () => setRetry((value) => value + 1),
    waitForSaves: async () => {
      window.clearTimeout(queuedTimer.current);
      queuedTimer.current = undefined;
      await queue.current.catch(() => {});
    },
  };
}
