import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { ConfirmHost, confirmAction } from "./confirm-dialog";

describe("confirmAction", () => {
  it("resolve true ao confirmar", async () => {
    render(<ConfirmHost />);
    let result: Promise<boolean>;
    act(() => {
      result = confirmAction({ title: "Excluir “A”?", confirmLabel: "Excluir", variant: "danger" });
    });
    expect(await screen.findByRole("dialog", { name: "Excluir “A”?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await expect(result!).resolves.toBe(true);
  });

  it("resolve false ao cancelar com Esc", async () => {
    render(<ConfirmHost />);
    let result: Promise<boolean>;
    act(() => {
      result = confirmAction({ title: "Sair?" });
    });
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await expect(result!).resolves.toBe(false);
  });
});
