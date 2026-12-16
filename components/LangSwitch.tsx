"use client";

import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";

export default function LangSwitch({ lang }: { lang: Lang }) {
  const pathname = usePathname() || "/";
  const next = encodeURIComponent(pathname);
  return (
    <div className="lang-switch" aria-label="Language">
      <a href={`/api/lang?l=uz&next=${next}`} className={lang === "uz" ? "on" : ""}>
        UZ
      </a>
      <a href={`/api/lang?l=en&next=${next}`} className={lang === "en" ? "on" : ""}>
        EN
      </a>
    </div>
  );
}
