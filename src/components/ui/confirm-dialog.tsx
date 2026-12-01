"use client";

import { create } from "zustand";
import { Button } from "./button";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "./dialog";

interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "danger";
}

interface ConfirmState {
  options: ConfirmOptions | null;
  resolve: ((value: boolean) => void) | null;
  open: (options: ConfirmOptions) => Promise<boolean>;
  close: (value: boolean) => void;
}

const useConfirmStore = create<ConfirmState>((set, get) => ({
  options: null,
  resolve: null,
  open: (options) =>
    new Promise<boolean>((resolve) => {
      get().resolve?.(false);
      set({ options, resolve });
    }),
  close: (value) => {
    get().resolve?.(value);
    set({ options: null, resolve: null });
  },
}));

/** Pede confirmação ao usuário. Resolve `true` se confirmado. */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return useConfirmStore.getState().open(options);
}

export function ConfirmHost() {
  const { options, close } = useConfirmStore();
  return (
    <Dialog open={Boolean(options)} onOpenChange={(open) => !open && close(false)}>
      {options && (
        <DialogContent hideClose className="max-w-sm">
          <DialogHeader title={options.title} description={options.description} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => close(false)}>
              {options.cancelLabel ?? "Cancelar"}
            </Button>
            <Button
              variant={options.variant === "danger" ? "danger" : "primary"}
              onClick={() => close(true)}
              autoFocus
            >
              {options.confirmLabel ?? "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
