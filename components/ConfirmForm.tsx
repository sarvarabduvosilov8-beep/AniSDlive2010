"use client";

import { useRef, useState } from "react";
import { type FormEvent, type ReactNode } from "react";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogDescription,
  GlassDialogFooter,
} from "@/components/liquid-glass/glass-dialog";
import { GlassButton } from "@/components/liquid-glass";

export default function ConfirmForm({
  action,
  message = "Davom etishni tasdiqlaysizmi?",
  children,
  ...rest
}: {
  action: any;
  message?: string;
  children: ReactNode;
  [key: string]: any;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOpen(true);
  }

  function onConfirm() {
    setOpen(false);
    formRef.current?.requestSubmit();
  }

  return (
    <>
      <form ref={formRef} action={action} onSubmit={onSubmit} {...rest}>
        {children}
      </form>
      <GlassDialog open={open} onOpenChange={setOpen} alert>
        <GlassDialogContent>
          <GlassDialogTitle>Tasdiqlash</GlassDialogTitle>
          <GlassDialogDescription>{message}</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassButton onClick={() => setOpen(false)}>Bekor qilish</GlassButton>
            <GlassButton
              material="tinted"
              className="bg-red-600 text-white"
              onClick={onConfirm}
            >
              Ha
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </>
  );
}