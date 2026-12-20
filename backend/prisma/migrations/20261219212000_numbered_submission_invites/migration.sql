-- PostgreSQL. Review and run only in a staged, disposable environment first.
-- Existing named team members retain NULL numberedSlot; no data is deleted.
BEGIN;
ALTER TABLE "SubmissionMember" ADD COLUMN IF NOT EXISTS "numberedSlot" INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS "SubmissionMember_submissionId_numberedSlot_key"
  ON "SubmissionMember"("submissionId", "numberedSlot");

CREATE TABLE IF NOT EXISTS "NumberedSubmissionInvite" (
  "id" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "ownerStudentId" INTEGER NOT NULL,
  "vacancyCount" INTEGER NOT NULL,
  "formJson" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "activatedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "revision" INTEGER NOT NULL DEFAULT 0,
  "submissionId" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NumberedSubmissionInvite_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NumberedSubmissionInvite_submissionId_fkey" FOREIGN KEY ("submissionId")
    REFERENCES "Submission"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "NumberedSubmissionInvite_token_key"
  ON "NumberedSubmissionInvite"("token");
CREATE UNIQUE INDEX IF NOT EXISTS "NumberedSubmissionInvite_submissionId_key"
  ON "NumberedSubmissionInvite"("submissionId");
CREATE INDEX IF NOT EXISTS "NumberedSubmissionInvite_ownerStudentId_expiresAt_idx"
  ON "NumberedSubmissionInvite"("ownerStudentId", "expiresAt");
COMMIT;
