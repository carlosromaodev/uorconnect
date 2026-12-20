import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import {
  apiMocks,
  defaultConfig,
  expectInitialNeutralState,
  expectSuccessfulSubmission,
  expectValidationBanner,
  fillCommonValidSubmissionFields,
  renderSubmissionVariant,
  resetSubmissionMocks,
  submitSubmissionForm,
  uploadPaymentProof,
} from "./Submeter.variant-test-utils";

beforeEach(() => {
  resetSubmissionMocks();
});

it("renderiza a variante de projeto sem email e com secções esperadas", async () => {
  await renderSubmissionVariant("projeto");

  expect(screen.getByLabelText("Nome completo")).toBeInTheDocument();
  expect(screen.getByLabelText("Nome do projecto")).toBeInTheDocument();
  expect(screen.getByLabelText("Descrição do projecto")).toBeInTheDocument();
  expect(screen.getByLabelText("Docente orientador")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Dados da candidatura" })).toBeInTheDocument();
  expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Descrição do projecto")).not.toBeRequired();
  expect(screen.queryByLabelText("Entidade responsável")).not.toBeInTheDocument();
});

it("arranca em estado neutro", async () => {
  await renderSubmissionVariant("projeto");
  expectInitialNeutralState();
});

it("valida o nome completo por blur/change e aplica atributos de acessibilidade", async () => {
  await renderSubmissionVariant("projeto");

  const leaderName = screen.getByLabelText("Nome completo");
  expect(screen.queryByText(/Nome deve ter entre 3 e 100 caracteres/i)).not.toBeInTheDocument();

  fireEvent.change(leaderName, { target: { value: "" } });
  fireEvent.blur(leaderName);

  const error = await screen.findByText(/Nome deve ter entre 3 e 100/i);
  expect(error).toHaveAttribute("role", "alert");
  expect(leaderName).toHaveAttribute("aria-invalid", "true");
  expect(leaderName).toHaveAttribute("aria-describedby", "leaderName-error");
  expect(within(leaderName.closest(".space-y-2")!).getByRole("alert")).toHaveTextContent("⚠");

  fireEvent.change(leaderName, { target: { value: "Carlos Silva" } });

  await waitFor(() => {
    expect(screen.queryByText(/Nome deve ter entre 3 e 100 caracteres/i)).not.toBeInTheDocument();
  });

  expect(leaderName).toHaveAttribute("aria-invalid", "false");
});

it("mantém a descrição opcional e actualiza o contador por thresholds", async () => {
  await renderSubmissionVariant("projeto");

  const description = screen.getByLabelText("Descrição do projecto");

  fireEvent.change(description, { target: { value: "curta" } });
  fireEvent.blur(description);
  expect(await screen.findByText(/descrição.*10 caracteres|se preenchida, a descrição/i)).toBeInTheDocument();

  fireEvent.change(description, { target: { value: "a".repeat(400) } });
  expect(screen.getByText("400/500")).toBeInTheDocument();

  fireEvent.change(description, { target: { value: "a".repeat(490) } });
  expect(screen.getByText("490/500")).toBeInTheDocument();

  fireEvent.change(description, { target: { value: "" } });
  fireEvent.blur(description);

  await waitFor(() => {
    expect(screen.queryByText(/descrição.*10 caracteres|se preenchida, a descrição/i)).not.toBeInTheDocument();
  });
});

it("bloqueia a submissão inválida e mostra feedback global", async () => {
  await renderSubmissionVariant("projeto");

  submitSubmissionForm();

  expectValidationBanner();
});

it("permite submissão gratuita com descrição vazia e equipa por nome", async () => {
  await renderSubmissionVariant("projeto");

  await fillCommonValidSubmissionFields("projeto");
  submitSubmissionForm();

  await expectSuccessfulSubmission();
  const [payload] = apiMocks.submissions.create.mock.calls[0];
  expect(payload).not.toHaveProperty("paymentProof");
  expect(payload).not.toHaveProperty("paymentConfirmed");
  expect(payload.numberedInviteDraftId).toBeUndefined();
  expect(apiMocks.media.uploadDataUrl).not.toHaveBeenCalled();
  expect(apiMocks.submissions.create).toHaveBeenCalledWith(
    expect.objectContaining({
      description: undefined,
      members: ["Carlos Silva", "Maria Silva"],
      leaderName: "Carlos Silva",
      leaderPhone: "+244 923456789",
      type: "PROJECT",
    }),
  );
});

it("envia o comprovativo e a confirmação quando a inscrição exige pagamento", async () => {
  apiMocks.submissions.config.mockResolvedValue({ ...defaultConfig, paymentRequired: true, paymentAmount: "3.500 Kz" });
  await renderSubmissionVariant("projeto");
  await fillCommonValidSubmissionFields("projeto");
  await uploadPaymentProof();

  const paymentConfirmed = screen.getByRole("checkbox", { name: /Confirmo que já fiz a transferência/i });
  fireEvent.click(paymentConfirmed);
  await waitFor(() => expect(paymentConfirmed).toHaveAttribute("data-state", "checked"));
  submitSubmissionForm();

  await expectSuccessfulSubmission();
  expect(apiMocks.submissions.create).toHaveBeenCalledWith(
    expect.objectContaining({ paymentProof: "/media/files/proof.pdf", paymentConfirmed: true }),
  );
});
