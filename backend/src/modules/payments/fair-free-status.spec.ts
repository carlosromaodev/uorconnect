import { describe, expect, test } from "vitest";
import { buildPaymentTimeline, isPaymentConfirmedByAdmin, isSubmissionPaymentSatisfied, paymentStatusLabel } from "./payment-status";

describe("inscrição gratuita", () => {
  test("não fica em análise financeira e não conta como pagamento recebido", () => {
    expect(buildPaymentTimeline({ status: "NOT_REQUIRED" })).toEqual([]);
    expect(paymentStatusLabel("NOT_REQUIRED", false)).toBe("Inscrição gratuita");
    expect(isPaymentConfirmedByAdmin("NOT_REQUIRED")).toBe(false);
    expect(isSubmissionPaymentSatisfied("NOT_REQUIRED")).toBe(true);
  });

  test("preserva a aprovação financeira para inscrições pagas", () => {
    expect(isSubmissionPaymentSatisfied("PENDING_REVIEW")).toBe(false);
    expect(isSubmissionPaymentSatisfied("REJECTED")).toBe(false);
    expect(isSubmissionPaymentSatisfied("CONFIRMED_BY_ADMIN")).toBe(true);
  });
});
