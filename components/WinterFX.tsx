"use client";

import { useEffect, useState, type CSSProperties } from "react";

const STORAGE_KEY = "anisdlive:snow";
const FLAKE_COUNT = 52;

type Depth = "far" | "mid" | "near";

type Flake = {
  depth: Depth;
  left: number;
  delay: number;
  duration: number;
  size: number;
  drift: number;
  opacity: number;
  sway: number;
  swayDur: number;
  swayDelay: number;
};

/** Barqaror psevdo-tasodif — server va brauzerda bir xil natija (hydration xatosiz). */
function seeded(i: number, salt: number) {
  const v = Math.sin((i + 1) * salt) * 10000;
  return v - Math.floor(v);
}

/** Har bir qatlam uchun o'lcham, tezlik, shaffoflik chegaralari. */
const RANGES: Record<Depth, { size: [number, number]; dur: [number, number]; op: [number, number]; drift: [number, number]; sway: [number, number] }> = {
  far: { size: [2, 3.2], dur: [22, 36], op: [0.35, 0.55], drift: [-30, 30], sway: [5, 12] },
  mid: { size: [3.2, 5], dur: [13, 21], op: [0.55, 0.78], drift: [-55, 55], sway: [10, 22] },
  near: { size: [5, 8], dur: [8, 13], op: [0.72, 0.95], drift: [-90, 90], sway: [14, 30] },
};

function lerp([a, b]: [number, number], t: number) {
  return a + (b - a) * t;
}

const FLAKES: Flake[] = Array.from({ length: FLAKE_COUNT }, (_, i) => {
  const layer = seeded(i, 7.77);
  const depth: Depth = layer < 0.42 ? "far" : layer < 0.8 ? "mid" : "near";
  const r = RANGES[depth];
  const duration = +lerp(r.dur, seeded(i, 37.719)).toFixed(2);
  const swayDur = +(2.6 + seeded(i, 91.7) * 3.4).toFixed(2);
  return {
    depth,
    left: +(seeded(i, 12.9898) * 100).toFixed(3),
    // Manfiy kechikish — qor darhol ekran bo'ylab tarqalgan holda boshlanadi.
    delay: -(seeded(i, 78.233) * duration).toFixed(2),
    swayDelay: -(seeded(i, 53.9) * swayDur).toFixed(2),
    duration,
    size: +lerp(r.size, seeded(i, 45.164)).toFixed(2),
    drift: +lerp(r.drift, seeded(i, 23.14)).toFixed(1),
    opacity: +lerp(r.op, seeded(i, 11.11)).toFixed(2),
    sway: +lerp(r.sway, seeded(i, 5.31)).toFixed(1),
    swayDur,
  };
});

export default function WinterFX() {
  // null = hali o'qilmadi (SSR). Shunda qor holati noto'g'ri ko'rinmaydi.
  const [snow, setSnow] = useState<boolean | null>(null);

  useEffect(() => {
    let on = true;
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "off") on = false;
    } catch {
      /* localStorage yopiq bo'lsa — yoniq qoladi */
    }
    setSnow(on);
  }, []);

  const on = snow === true;

  // Panellar ustidagi qor faqat qor yoniq bo'lganda ko'rinadi.
  useEffect(() => {
    document.body.classList.toggle("snow-on", on);
    return () => document.body.classList.remove("snow-on");
  }, [on]);

  function toggle() {
    setSnow((prev) => {
      const next = !(prev ?? true);
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
      } catch {
        /* saqlab bo'lmasa ham effekt ishlaydi */
      }
      return next;
    });
  }

  return (
    <>
      <div className={on ? "snow-layer is-on" : "snow-layer"} aria-hidden="true">
        {FLAKES.map((f, i) => (
          <span
            key={i}
            className={`snow-flake snow-flake--${f.depth}`}
            style={
              {
                "--x": `${f.left}%`,
                "--d": `${f.duration}s`,
                "--dl": `${f.delay}s`,
                "--drift": `${f.drift}px`,
                "--amp": `${f.sway}px`,
                "--sd": `${f.swayDur}s`,
              } as CSSProperties
            }
          >
            <span
              className="snow-grain"
              style={
                {
                  "                  --s": `${f.size}px`,
                  "--o": f.opacity,
                  "--sdl": `${f.swayDelay}s`,
                } as CSSProperties
              }
            />
          </span>
        ))}
      </div>
      <button
        type="button"
        className="snow-toggle"
        onClick={toggle}
        aria-pressed={on}
        aria-label={on ? "Qor effekti yoniq — o'chirish" : "Qor effekti o'chirilgan — yoqish"}
        title={on ? "Qorni o'chirish" : "Qorni yoqish"}
      >
        <span aria-hidden="true">❄</span>
      </button>
    </>
  );
}
