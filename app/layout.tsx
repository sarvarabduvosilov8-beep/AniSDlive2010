import type { Metadata, Viewport } from "next";
import "./globals.css";
import Link from "next/link";
import TopBar from "@/components/TopBar";
import BottomNav from "@/components/BottomNav";
import VisitTracker from "@/components/VisitTracker";
import ErrorReporter from "@/components/ErrorReporter";
import WinterFX from "@/components/WinterFX";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { getUnreadNotificationCount } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "AniSDlive — anime katalogi",
    template: "%s · AniSDlive",
  },
  description:
    "AniSDlive — zamonaviy anime katalogi: reyting, izohlar, sevimlilar va Telegram Mini App.",
  icons: { icon: "/logo.jpg", apple: "/logo.jpg" },
  openGraph: {
    type: "website",
    siteName: "AniSDlive",
    title: "AniSDlive — anime katalogi",
    description: "O'zbekcha tarjima bilan anime — reklamasiz.",
    images: [{ url: "/og.jpg", width: 1392, height: 752, alt: "AniSDlive" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AniSDlive — anime katalogi",
    images: ["/og.jpg"],
  },
};

export const viewport: Viewport = {
  themeColor: "#05060c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const lang = await getLang();
  const d = t(lang);
  const user = await getCurrentUser();
  const unread = user ? await getUnreadNotificationCount(user.id) : 0;

  return (
    <html lang={lang}>
      <head>
        {/* Pleyer uchun oldindan ulanish — anime tezroq ochiladi */}
        <link rel="preconnect" href="https://archive.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://archive.org" />
        <link rel="preconnect" href="https://ia801504.us.archive.org" />
      </head>
      <body className={user?.role === "admin" ? "is-admin" : undefined}>
        <div className="aurora" />
        <WinterFX />
        <VisitTracker />
        <ErrorReporter />
        <div className="app-shell">
          <TopBar user={user} lang={lang} unread={unread} />
          <main className="page">{children}</main>
          <footer className="footer">
            <div className="container footer-inner">
              <div className="footer-brand">
                <Link href="/" className="brand">
                  <img className="brand-logo" src="/logo.jpg" alt="AniSDlive" width={34} height={34} />
                  AniSDlive
                </Link>
                <p className="small muted">{d.footer_tagline}</p>
                <div className="footer-social">
                  <a href="https://t.me/strywm" target="_blank" rel="noreferrer" aria-label="Telegram">
                    Telegram
                  </a>
                  <a
                    href="https://instagram.com/justlsarvar"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Instagram"
                  >
                    Instagram
                  </a>
                </div>
              </div>

              <div className="footer-col">
                <div className="footer-title">{d.footer_catalog}</div>
                <Link href="/browse">{d.footer_anime}</Link>
                <Link href="/browse?format=Movie">{d.footer_movies}</Link>
                <Link href="/genres">{d.genres}</Link>
                <Link href="/browse?sort=views">Top</Link>
              </div>

              <div className="footer-col">
                <div className="footer-title">{d.footer_site}</div>
                <Link href="/about">{d.footer_about}</Link>
                <Link href="/contact">{d.footer_contact}</Link>
                <Link href="/privacy">{d.footer_privacy}</Link>
                <Link href="/terms">{d.footer_terms}</Link>
                <Link href="/dmca">{d.footer_dmca}</Link>
              </div>

              <div className="footer-col">
                <div className="footer-title">{d.footer_bot}</div>
                <Link href="/commands">{d.footer_commands}</Link>
                <a href="https://t.me/AniSDlive" target="_blank" rel="noreferrer">
                  @AniSDlive
                </a>
                <Link href="/tg">Mini App</Link>
              </div>
            </div>
            <div className="container footer-bottom">
              <span>© {new Date().getFullYear()} AniSDlive</span>
              <span className="small dim">{d.footer_made}</span>
            </div>
          </footer>
          <BottomNav user={user} lang={lang} />
        </div>
      </body>
    </html>
  );
}
