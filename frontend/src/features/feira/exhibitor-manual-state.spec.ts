import { describe, expect, it } from "vitest";
import { getExhibitorManualState, type ExhibitorManualProject } from "./exhibitor-manual-state";

const approved: ExhibitorManualProject = {
  id: 42, referenceCode: "QA-42", status: "APPROVED",
  exhibitorPdfPath: "/submissions/42/exhibitor-pack.pdf",
  teamTotalMembers: 2, teamConfirmedMembers: 2, teamAllConfirmed: true,
  teamMembers: [
    { isResponsible: true, confirmed: true, confirmedAt: null },
    { isResponsible: false, confirmed: true, confirmedAt: "2026-12-15T20:00:00Z" },
  ],
};
describe("eligible exhibitor manual", () => {
  it("uses actual member confirmation; logging in or a stale aggregate is insufficient", () => {
    const member = { isResponsible: false, confirmed: true, confirmedAt: null };
    expect(getExhibitorManualState({ ...approved, teamMembers: [approved.teamMembers![0], member] })).toEqual({
      ready: false, reason: "team", pending: 1,
    });
    expect(getExhibitorManualState({ ...approved, teamAllConfirmed: false }).ready).toBe(false);
  });
  it("keeps approval and official document release requirements", () => {
    expect(getExhibitorManualState({ ...approved, status: "PENDING" }).reason).toBe("approval");
    expect(getExhibitorManualState({ ...approved, exhibitorPdfPath: null }).reason).toBe("release");
  });
  it("unlocks confirmed and individual entries", () => {
    expect(getExhibitorManualState(approved).ready).toBe(true);
    expect(getExhibitorManualState({ ...approved, teamMembers: [approved.teamMembers![0]], teamTotalMembers: 1, teamConfirmedMembers: 1 }).ready).toBe(true);
  });
});
