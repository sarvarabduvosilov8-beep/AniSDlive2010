import type { Genre } from "@/lib/queries";

export default function AdminAnimeForm({
  action,
  genres,
  anime,
  selectedGenreIds = [],
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  genres: Genre[];
  anime?: any;
  selectedGenreIds?: number[];
  submitLabel: string;
}) {
  return (
    <form action={action} encType="multipart/form-data" className="stack">
      {anime?.id ? <input type="hidden" name="id" value={anime.id} /> : null}

      <div className="panel glass-soft">
        <div className="h3" style={{ marginBottom: 10 }}>
          Asosiy ma'lumot
        </div>

        <div className="field">
          <label className="label" htmlFor="title">
            Nomi (o'zbekcha) *
          </label>
          <input id="title" name="title" className="input" defaultValue={anime?.title || ""} required />
        </div>

        <div className="filters">
          <div className="field">
            <label className="label" htmlFor="title_en">
              Nomi (inglizcha)
            </label>
            <input id="title_en" name="title_en" className="input" defaultValue={anime?.title_en || ""} />
          </div>
          <div className="field">
            <label className="label" htmlFor="original_title">
              Asl nomi (yaponcha)
            </label>
            <input
              id="original_title"
              name="original_title"
              className="input"
              defaultValue={anime?.original_title || ""}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="code">
              Kod (bo'sh qolsa avtomatik)
            </label>
            <input id="code" name="code" className="input" defaultValue={anime?.code || ""} placeholder="101" />
          </div>
        </div>

        <div className="filters">
          <div className="field">
            <label className="label" htmlFor="year">
              Yil
            </label>
            <input
              id="year"
              name="year"
              type="number"
              min={1950}
              max={2100}
              className="input"
              defaultValue={anime?.year || ""}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="format">
              Format
            </label>
            <select id="format" name="format" className="select" defaultValue={anime?.format || "TV"}>
              <option value="TV">TV</option>
              <option value="Movie">Movie</option>
              <option value="OVA">OVA</option>
              <option value="ONA">ONA</option>
              <option value="Special">Special</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="status">
              Holat
            </label>
            <select id="status" name="status" className="select" defaultValue={anime?.status || "ongoing"}>
              <option value="ongoing">Davom etmoqda</option>
              <option value="completed">Tugallangan</option>
              <option value="upcoming">Kutilmoqda</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="studio">
              Studiya
            </label>
            <input id="studio" name="studio" className="input" defaultValue={anime?.studio || ""} />
          </div>
        </div>

        <div className="field">
          <label className="label" htmlFor="genres">
            Janrlar
          </label>
          <select
            id="genres"
            name="genres"
            multiple
            className="select"
            defaultValue={selectedGenreIds.map(String)}
            style={{ minHeight: 130 }}
          >
            {genres.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name_uz} / {g.name_en}
              </option>
            ))}
          </select>
          <span className="hint">Ctrl / Cmd bilan bir nechta janr tanlang</span>
        </div>
      </div>

      <div className="panel glass-soft">
        <div className="h3" style={{ marginBottom: 10 }}>
          Tavsif
        </div>
        <div className="field">
          <label className="label" htmlFor="description_uz">
            Tavsif (o'zbekcha)
          </label>
          <textarea
            id="description_uz"
            name="description_uz"
            className="textarea"
            defaultValue={anime?.description_uz || ""}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="description_en">
            Tavsif (inglizcha)
          </label>
          <textarea
            id="description_en"
            name="description_en"
            className="textarea"
            defaultValue={anime?.description_en || ""}
          />
        </div>
      </div>

      <div className="panel glass-soft">
        <div className="h3" style={{ marginBottom: 10 }}>
          Poster
        </div>
        <div className="row" style={{ alignItems: "flex-start", gap: 16 }}>
          {anime?.poster_id && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/poster/${anime.poster_id}`}
              alt="poster"
              style={{ width: 110, borderRadius: 12, border: "1px solid var(--stroke)" }}
            />
          )}
          <div className="field" style={{ flex: 1, minWidth: 220 }}>
            <label className="label" htmlFor="poster">
              Rasm yuklash (JPG, PNG, WebP — 5 MB gacha)
            </label>
            <input id="poster" name="poster" type="file" accept="image/*" className="input" />
            <span className="hint">Vertikal (2:3) rasm eng yaxshi ko'rinadi</span>
          </div>
          <div className="field" style={{ flex: 1, minWidth: 220 }}>
            <label className="label" htmlFor="poster_drive_link">
              Yoki Google Drive havolasi (rasm, "Havolasi bor har kim")
            </label>
            <input
              id="poster_drive_link"
              name="poster_drive_link"
              className="input"
              placeholder="https://drive.google.com/file/d/.../view"
            />
            <span className="hint">Client ID/Secret kerak emas</span>
          </div>
        </div>

        <label className="row small muted" style={{ gap: 8, marginTop: 14 }}>
          <input type="checkbox" name="featured" defaultChecked={Boolean(anime?.featured)} />
          Bosh sahifada tanlangan sifatida ko'rsatish
        </label>
      </div>

      <button type="submit" className="btn btn-primary">
        {submitLabel}
      </button>
    </form>
  );
}
