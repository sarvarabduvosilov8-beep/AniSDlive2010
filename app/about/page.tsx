import { getLang } from "@/lib/lang";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const lang = await getLang();
  const user = await getCurrentUser();
  void user;
  return (
    <div className="container">
      <h1 className="h1">{lang === "en" ? "About AniSDlive" : "AniSDlive haqida"}</h1>
      <div className="panel glass-soft stack" style={{ marginTop: 18 }}>
        <p className="muted">
          {lang === "en"
            ? "AniSDlive is a modern anime catalog: ratings, comments, favorites, watch history and a Telegram Mini App. Content is managed by admins."
            : "AniSDlive — zamonaviy anime katalogi: reyting, izohlar, sevimlilar, ko'rish tarixi va Telegram Mini App. Kontent adminlar tomonidan boshqariladi."}
        </p>
        <p className="muted">
          Telegram:{" "}
          <a href="https://t.me/strywm" target="_blank" rel="noreferrer">
            https://t.me/strywm
          </a>{" "}
          · Instagram: @justlsarvar
        </p>
      </div>
    </div>
  );
}