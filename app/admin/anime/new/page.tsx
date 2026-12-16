import Link from "next/link";
import { getGenres } from "@/lib/queries";
import { createAnimeAction } from "@/lib/actions/admin";
import AdminAnimeForm from "@/components/AdminAnimeForm";

export default async function NewAnimePage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string }>;
}) {
  const sp = await searchParams;
  const genres = await getGenres();

  const errors: Record<string, string> = {
    title: "Nom kiritilishi shart",
    code: "Bu kod allaqachon ishlatilgan",
    image: "Rasm yuklashda xatolik (5 MB gacha, faqat rasm)",
    drive: "Drive havolasi noto'g'ri yoki fayl yopiq. Faylni 'Havolasi bor har kim' qilib ulashing.",
  };

  return (
    <div className="stack">
      <div className="row spread">
        <h2 className="h2">Yangi anime</h2>
        <Link href="/admin/anime" className="small muted">
          ← Ro'yxat
        </Link>
      </div>

      {sp.e && <div className="note note-error">{errors[sp.e] || "Xatolik"}</div>}

      <div className="note">
        Qismlar (archive.org havolalari) anime yaratilgandan keyin qo'shiladi.
      </div>

      <AdminAnimeForm
        action={createAnimeAction}
        genres={genres}
        submitLabel="Yaratish"
      />
    </div>
  );
}
