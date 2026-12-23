-- Só acrescenta tabelas; nenhuma tabela existente é alterada nem apagada.
BEGIN;
CREATE TABLE IF NOT EXISTS "ExhibitorMessageConfig" (
  "key" TEXT NOT NULL DEFAULT 'default',
  "isOpen" BOOLEAN NOT NULL DEFAULT false,
  "smsUnitPrice" INTEGER,
  "whatsappUnitPrice" INTEGER,
  "paymentReference" TEXT NOT NULL DEFAULT '10.116',
  "paymentPhone" TEXT NOT NULL DEFAULT '937624785',
  "updatedByStudentNumber" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExhibitorMessageConfig_pkey" PRIMARY KEY ("key")
);
CREATE TABLE IF NOT EXISTS "ExhibitorMessageOrder" (
  "id" SERIAL NOT NULL,
  "code" TEXT NOT NULL,
  "submissionId" INTEGER NOT NULL,
  "studentId" INTEGER NOT NULL,
  "studentNumber" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "audienceJson" TEXT NOT NULL,
  "sendWhen" TEXT NOT NULL DEFAULT 'NOW',
  "sendAt" TIMESTAMP(3),
  "recipientCount" INTEGER NOT NULL,
  "unitCount" INTEGER NOT NULL,
  "unitPrice" INTEGER NOT NULL,
  "totalAmount" INTEGER NOT NULL,
  "paymentReference" TEXT NOT NULL,
  "paymentPhone" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'AWAITING_PROOF',
  "proofUrl" TEXT,
  "proofName" TEXT,
  "proofSubmittedAt" TIMESTAMP(3),
  "paymentConfirmedAt" TIMESTAMP(3),
  "reviewedAt" TIMESTAMP(3),
  "reviewedByStudentNumber" TEXT,
  "reviewNote" TEXT,
  "sendError" TEXT,
  "successCount" INTEGER NOT NULL DEFAULT 0,
  "failedCount" INTEGER NOT NULL DEFAULT 0,
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExhibitorMessageOrder_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ExhibitorMessageOrder_code_key" ON "ExhibitorMessageOrder"("code");
CREATE INDEX IF NOT EXISTS "ExhibitorMessageOrder_submissionId_createdAt_idx" ON "ExhibitorMessageOrder"("submissionId", "createdAt");
CREATE INDEX IF NOT EXISTS "ExhibitorMessageOrder_status_createdAt_idx" ON "ExhibitorMessageOrder"("status", "createdAt");
CREATE TABLE IF NOT EXISTS "ExhibitorMessageDelivery" (
  "id" SERIAL NOT NULL,
  "orderId" INTEGER NOT NULL,
  "studentId" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "errorMessage" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExhibitorMessageDelivery_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExhibitorMessageDelivery_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ExhibitorMessageOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ExhibitorMessageDelivery_orderId_studentId_key" ON "ExhibitorMessageDelivery"("orderId", "studentId");
CREATE TABLE IF NOT EXISTS "FairSetting" (
  "key" TEXT NOT NULL,
  "valueJson" TEXT NOT NULL,
  "updatedByStudentNumber" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FairSetting_pkey" PRIMARY KEY ("key")
);
CREATE TABLE IF NOT EXISTS "FairWallet" (
  "studentId" INTEGER NOT NULL,
  "initial" INTEGER NOT NULL,
  "cash" INTEGER NOT NULL,
  "isTeacher" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FairWallet_pkey" PRIMARY KEY ("studentId")
);
CREATE TABLE IF NOT EXISTS "FairInvestment" (
  "id" SERIAL NOT NULL,
  "studentId" INTEGER NOT NULL,
  "submissionId" INTEGER NOT NULL,
  "units" DOUBLE PRECISION NOT NULL,
  "cost" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FairInvestment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "FairInvestment_studentId_submissionId_key" ON "FairInvestment"("studentId", "submissionId");
CREATE INDEX IF NOT EXISTS "FairInvestment_submissionId_idx" ON "FairInvestment"("submissionId");
CREATE TABLE IF NOT EXISTS "FairStock" (
  "submissionId" INTEGER NOT NULL,
  "units" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "suspended" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FairStock_pkey" PRIMARY KEY ("submissionId")
);
CREATE TABLE IF NOT EXISTS "FairTrade" (
  "id" SERIAL NOT NULL,
  "studentId" INTEGER NOT NULL,
  "submissionId" INTEGER NOT NULL,
  "side" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "units" DOUBLE PRECISION NOT NULL,
  "price" DOUBLE PRECISION NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FairTrade_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "FairTrade_submissionId_id_idx" ON "FairTrade"("submissionId", "id");
CREATE INDEX IF NOT EXISTS "FairTrade_studentId_id_idx" ON "FairTrade"("studentId", "id");
CREATE TABLE IF NOT EXISTS "FairMemory" (
  "id" SERIAL NOT NULL,
  "submissionId" INTEGER NOT NULL,
  "studentId" INTEGER NOT NULL,
  "moment" TEXT NOT NULL,
  "caption" TEXT NOT NULL DEFAULT '',
  "mediaUrl" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "points" INTEGER NOT NULL DEFAULT 0,
  "reviewNote" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewedByStudentNumber" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FairMemory_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "FairMemory_submissionId_status_idx" ON "FairMemory"("submissionId", "status");
CREATE INDEX IF NOT EXISTS "FairMemory_status_createdAt_idx" ON "FairMemory"("status", "createdAt");
CREATE TABLE IF NOT EXISTS "FairCommentReply" (
  "commentId" INTEGER NOT NULL,
  "studentId" INTEGER NOT NULL,
  "content" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FairCommentReply_pkey" PRIMARY KEY ("commentId")
);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'uor_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "ExhibitorMessageConfig", "ExhibitorMessageOrder", "ExhibitorMessageDelivery", "FairSetting", "FairWallet", "FairInvestment", "FairStock", "FairTrade", "FairMemory", "FairCommentReply" TO uor_runtime;
    GRANT USAGE, SELECT ON SEQUENCE "ExhibitorMessageOrder_id_seq", "ExhibitorMessageDelivery_id_seq", "FairInvestment_id_seq", "FairTrade_id_seq", "FairMemory_id_seq" TO uor_runtime;
  END IF;
END $$;
COMMIT;
