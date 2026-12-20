import type { StudentOwnedSubmissionListItem } from "@/lib/api";

export function canManageProjectInvites(project: StudentOwnedSubmissionListItem) {
  return project.viewerRole === "RESPONSAVEL" && project.canManageTeam === true && project.status !== "REJECTED";
}

/** Trust only the app's existing team route, and share it on the domain the student is using. */
export function projectInviteLink(url: string | null, origin: string, memberId?: number) {
  if (!url) return null;
  try {
    const path = new URL(url, origin).pathname;
    if (!/^\/equipa\/team_[a-z\d_-]{16,100}\/?$/i.test(path)) return null;
    const link = new URL(path, origin);
    if (memberId !== undefined) {
      if (!Number.isSafeInteger(memberId) || memberId <= 0) return null;
      link.searchParams.set("membro", String(memberId));
    }
    return link.href;
  } catch {
    return null;
  }
}

/** Deliberately separate from legacy team links: no per-member selector or query. */
export function numberedProjectInviteLink(url: string | null, origin: string) {
  if (!url) return null;
  try {
    const pathname = new URL(url, origin).pathname;
    return /^\/equipa\/vagas\/[a-z\d_-]{32,100}\/?$/i.test(pathname)
      ? new URL(pathname, origin).href : null;
  } catch {
    return null;
  }
}
