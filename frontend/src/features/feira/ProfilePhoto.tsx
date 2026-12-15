import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Camera, Check, ImagePlus, X } from "lucide-react";
import { api, isAuthError, type StudentProfile } from "@/lib/api";
import { readCompressedImageFileAsDataUrl } from "@/lib/project-media";

const fileTypes = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 5 * 1024 * 1024;

function storedAvatar(path?: string | null) {
  if (!path) return null;
  // Avoid pulling an arbitrary external image into the private dashboard.
  try {
    const url = new URL(path, window.location.origin);
    if (url.origin !== window.location.origin || !/^\/(?:api\/)?media\/files\/avatars\/[\w./-]+$/i.test(url.pathname)) return null;
    return url.pathname.startsWith("/api/") ? url.pathname : `/api${url.pathname}`;
  } catch { return null; }
}

function Avatar({ src, name }: { src?: string | null; name?: string | null }) {
  const [failed, setFailed] = useState(false);
  const initials = name?.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toLocaleUpperCase("pt-AO")).join("");
  return (
    <span className="feira-avatar" aria-hidden="true">
      {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} />
        : initials || <Camera size={22} />}
    </span>
  );
}

export default function ProfilePhoto({ onExpired }: { onExpired: () => void }) {
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<"prepare" | "save" | null>(null);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const selection = useRef(0);
  const saving = useRef(false);

  useEffect(() => {
    let live = true;
    setLoadError(false);
    setLoaded(false);
    api.auth.me().then((profile) => {
      if (live) setStudent(profile);
    }).catch(() => {
      if (live) { setStudent(null); setLoadError(true); }
    }).finally(() => { if (live) setLoaded(true); });
    return () => { live = false; };
  }, [attempt]);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      ++selection.current;
      setPreview(null); setError("");
      if (!saving.current) setBusy(null);
    }
  }

  async function select(file?: File) {
    if (!file || saving.current) return;
    const version = ++selection.current;
    setError(""); setPreview(null); setUpdated(false);
    if (!fileTypes.includes(file.type) || file.size <= 0 || file.size > maxBytes) {
      setBusy(null);
      setError("Escolhe uma imagem JPG, PNG ou WebP com até 5 MB.");
      return;
    }
    setBusy("prepare");
    try {
      const image = await readCompressedImageFileAsDataUrl(file, { maxDimension: 512, maxLength: 460_000 });
      if (version !== selection.current) return;
      if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(image) || image.length > 460_000) {
        throw new Error("Imagem não aceite");
      }
      setPreview(image);
    } catch {
      if (version === selection.current) setError("Não foi possível abrir essa imagem. Experimenta outro ficheiro.");
    } finally {
      if (version === selection.current) setBusy(null);
    }
  }

  async function save() {
    if (!student || !preview || saving.current) return;
    saving.current = true;
    setBusy("save"); setError("");
    try {
      // Same avatar pipeline as the legacy profile; no consent/visibility changes.
      const profile = await api.auth.updateMe({ avatarUrl: preview });
      setStudent(profile); setUpdated(true); changeOpen(false);
    } catch (err) {
      if (isAuthError(err)) onExpired();
      else setError("Não foi possível guardar a fotografia. Tenta novamente.");
    } finally {
      saving.current = false;
      setBusy(null);
    }
  }

  const avatar = student?.avatarUrl ? storedAvatar(student.avatarUrl) : null;
  return (
    <section className="feira-profile-photo" aria-label="A tua fotografia de perfil">
      <Avatar key={avatar || "current"} src={avatar} name={student?.name} />
      <div className="feira-profile-photo-copy">
        <h2>Fotografia de perfil</h2>
        {!loaded ? <p role="status">A consultar o teu perfil…</p>
          : loadError || !student ? <p>Não foi possível consultar a fotografia.</p>
            : updated ? <p role="status"><Check size={15} aria-hidden="true" /> Fotografia actualizada.</p>
              : <p>{student.avatarUrl ? "Podes substituir a tua fotografia." : "Adiciona uma fotografia à tua conta de estudante."}</p>}
      </div>
      {loaded && loadError && <button className="feira-project-button" type="button" onClick={() => setAttempt((n) => n + 1)}>Tentar novamente</button>}
      {student && (
        <Dialog.Root open={open} onOpenChange={changeOpen}>
          <Dialog.Trigger asChild>
            <button className="feira-project-button feira-project-button--primary" type="button">
              <ImagePlus size={17} aria-hidden="true" />{student.avatarUrl ? "Alterar fotografia" : "Adicionar fotografia"}
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="feira-project-overlay" />
            <Dialog.Content className="feira-project-dialog feira-photo-dialog">
              <div className="feira-project-dialog-head">
                <span className="feira-project-eyebrow"><Camera size={15} aria-hidden="true" /> Minha área</span>
                <Dialog.Title>Fotografia de perfil</Dialog.Title>
                <Dialog.Description>Escolhe uma imagem JPG, PNG ou WebP com até 5 MB. A fotografia só é enviada quando seleccionares Guardar fotografia.</Dialog.Description>
                <Dialog.Close aria-label="Fechar fotografia de perfil" className="feira-project-close"><X size={20} aria-hidden="true" /></Dialog.Close>
              </div>
              <div className="feira-project-dialog-body">
                <div className="feira-photo-preview">
                  <Avatar key={preview ? selection.current : avatar || "preview"} src={preview || avatar} name={student.name} />
                  <span>{preview ? "Pré-visualização da fotografia nova" : "Fotografia actual"}</span>
                </div>
                <p className="feira-project-note">A fotografia segue as tuas definições actuais de visibilidade no perfil e na credencial. Guardar não muda essas permissões.</p>
                {error && <p className="feira-project-note" role="alert">{error}</p>}
                <input ref={picker} type="file" accept={fileTypes.join(",")} hidden aria-label="Ficheiro de fotografia" onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  void select(file);
                }} />
                <div className="feira-project-actions feira-photo-actions">
                  <button type="button" disabled={Boolean(busy)} className="feira-project-button" onClick={() => picker.current?.click()}>
                    <ImagePlus size={17} aria-hidden="true" /> {busy === "prepare" ? "A preparar imagem…" : preview ? "Escolher outra" : "Escolher imagem"}
                  </button>
                  <button type="button" disabled={!preview || Boolean(busy)} className="feira-project-button feira-project-button--primary" onClick={() => void save()}>
                    <Check size={17} aria-hidden="true" /> {busy === "save" ? "A guardar…" : "Guardar fotografia"}
                  </button>
                </div>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </section>
  );
}
