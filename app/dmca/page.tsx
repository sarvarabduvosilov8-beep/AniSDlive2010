import type { Metadata } from "next";
import { getLang } from "@/lib/lang";

export const metadata: Metadata = { title: "DMCA" };

export default async function DmcaPage() {
  const lang = await getLang();
  const uz = lang !== "en";

  return (
    <div className="container">
      <h1 className="h1">{uz ? "Mualliflik huquqi egalari uchun (DMCA)" : "Copyright (DMCA)"}</h1>
      <div className="panel glass-soft stack" style={{ marginTop: 18 }}>
        {uz ? (
          <>
            <p className="muted">
              AniSDlive kontentni foydalanuvchilar va adminlar yuklaydi. Agar sizning huquqingiz
              bilan himoyalangan material ruxsatsiz joylashtirilgan bo'lsa, quyidagi ma'lumotlarni
              yuboring — biz tekshirib, materialni o'chiramiz.
            </p>
            <div>
              <b>So'rovda bo'lishi kerak:</b>
              <ul className="muted">
                <li>Asl asar nomi va huquq egasi (kompaniya yoki muallif);</li>
                <li>Saytdagi buzilgan materialning aniq havolasi (URL);</li>
                <li>Sizning ismingiz, aloqa uchun email yoki Telegram;</li>
                <li>Huquq egasi ekanligingizni tasdiqlovchi qisqa bayonot.</li>
              </ul>
            </div>
            <p className="muted">
              Murojaat:{" "}
              <a href="https://t.me/strywm" target="_blank" rel="noreferrer">
                @strywm
              </a>{" "}
              yoki{" "}
              <a href="https://t.me/justlsarvar" target="_blank" rel="noreferrer">
                @justlsarvar
              </a>
              . To'g'ri so'rovlar 72 soat ichida ko'rib chiqiladi va material o'chiriladi.
            </p>
            <p className="small dim">
              AniSDlive videolarni o'z serverida saqlamaydi; materiallar tashqi manbalarga havola
              qilinadi. Takroriy buzilishlar akkauntni bloklashga olib keladi.
            </p>
          </>
        ) : (
          <>
            <p className="muted">
              AniSDlive hosts content uploaded by users and admins. If material protected by your
              copyright is posted without permission, send us the details below and we will review
              and remove it.
            </p>
            <div>
              <b>Your notice should include:</b>
              <ul className="muted">
                <li>The original work and the rights holder;</li>
                <li>The exact URL of the infringing material on this site;</li>
                <li>Your name and contact email or Telegram;</li>
                <li>A short statement that you own the rights.</li>
              </ul>
            </div>
            <p className="muted">
              Contact:{" "}
              <a href="https://t.me/strywm" target="_blank" rel="noreferrer">
                @strywm
              </a>{" "}
              or{" "}
              <a href="https://t.me/justlsarvar" target="_blank" rel="noreferrer">
                @justlsarvar
              </a>
              . Valid requests are handled within 72 hours and the material is removed.
            </p>
            <p className="small dim">
              AniSDlive does not store videos on its own servers; material is linked from external
              sources. Repeated infringement leads to account blocking.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
