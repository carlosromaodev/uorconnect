export type ExhibitorManualProject = {
  id: number;
  referenceCode: string;
  status: string;
  exhibitorPdfPath: string | null;
  teamAllConfirmed: boolean;
  teamTotalMembers: number;
  teamConfirmedMembers: number;
  teamMembers?: Array<{ isResponsible: boolean; confirmed: boolean; confirmedAt: string | null }> | null;
};

export function getExhibitorManualState(project: ExhibitorManualProject) {
  const pending = Math.max(
    0,
    project.teamTotalMembers - project.teamConfirmedMembers,
    (project.teamMembers ?? []).filter((member) =>
      !member.isResponsible && (!member.confirmed || !member.confirmedAt),
    ).length,
  );
  if (project.status !== "APPROVED") return { ready: false, reason: "approval", pending } as const;
  if (!project.teamAllConfirmed || pending > 0) return { ready: false, reason: "team", pending } as const;
  if (!project.exhibitorPdfPath) return { ready: false, reason: "release", pending } as const;
  return { ready: true, reason: null, pending } as const;
}
