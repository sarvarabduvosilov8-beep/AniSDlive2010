"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassButton } from "@/components/liquid-glass";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogDescription,
  GlassDialogFooter,
} from "@/components/liquid-glass/glass-dialog";
import { deleteAnimeAction } from "@/lib/actions/admin";

export default function SlideToDeleteAnime({ id }: { id: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function onConfirm() {
    const fd = new FormData();
    fd.set("id", String(id));
    startTransition(async () => {
      try {
        await deleteAnimeAction(fd);
      } catch (e: any) {
        if (String(e?.digest || "").startsWith("NEXT_REDIRECT")) {
          router.push("/admin/anime?ok=deleted");
          return;
        }
        toast.error("Xatolik");
      } finally {
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <>
      <GlassButton material="tinted" className="bg-red-600 text-white" onClick={() => setOpen(true)} disabled={pending}>
        🗑 Animni o'chirish
      </GlassButton>
      <GlassDialog open={open} onOpenChange={setOpen} alert>
        <GlassDialogContent>
          <GlassDialogTitle>O'chirish</GlassDialogTitle>
          <GlassDialogDescription>Anime butunlay o'chiriladi. Davom etilsinmi?</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassButton onClick={() => setOpen(false)} disabled={pending}>Bekor qilish</GlassButton>
            <GlassButton material="tinted" className="bg-red-600 text-white" disabled={pending} onClick={onConfirm}>
              Ha
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </>
  );
}