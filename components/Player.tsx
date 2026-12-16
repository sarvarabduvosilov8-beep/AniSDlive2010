"use client";

import { useRef, useState, useCallback, useEffect } from "react";

type Props = {
  videoUrl: string | null;
  embedUrl: string | null;
  title: string;
  autoPlay?: boolean;
};

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export default function Player({ videoUrl, embedUrl, title, autoPlay = true }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [playing, setPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState(1);
  const [showSpeeds, setShowSpeeds] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !autoPlay) return;
    const tryPlay = () => v.play().catch(() => {});
    tryPlay();
    v.addEventListener("canplay", tryPlay, { once: true });
    return () => v.removeEventListener("canplay", tryPlay);
  }, [autoPlay, videoUrl]);

  const seek = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    const dur = Number.isFinite(v.duration) ? v.duration : Infinity;
    const next = Math.max(0, Math.min(dur, v.currentTime + delta));
    v.currentTime = next;
  }, []);

  const startHold = useCallback(
    (delta: number) => {
      seek(delta);
      if (holdTimer.current) clearInterval(holdTimer.current);
      holdTimer.current = setInterval(() => seek(delta), 350);
    },
    [seek]
  );

  const stopHold = useCallback(() => {
    if (holdTimer.current) {
      clearInterval(holdTimer.current);
      holdTimer.current = null;
    }
  }, []);

  useEffect(() => () => stopHold(), [stopHold]);

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  }, []);

  const changeSpeed = useCallback((s: number) => {
    const v = videoRef.current;
    if (v) v.playbackRate = s;
    setSpeed(s);
    setShowSpeeds(false);
  }, []);

  const fullscreen = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const el: any = v.parentElement?.parentElement || v;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if ((v as any).webkitEnterFullscreen) {
      (v as any).webkitEnterFullscreen();
    }
  }, []);

  const pip = useCallback(() => {
    const v = videoRef.current as any;
    if (!v) return;
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    } else if (v.requestPictureInPicture) {
      v.requestPictureInPicture().catch(() => {});
    }
  }, []);

  if (videoUrl) {
    return (
      <div className="player-wrap">
        <div className="player player-native">
          <video
            ref={videoRef}
            src={videoUrl}
            autoPlay={autoPlay}
            playsInline
            preload="auto"
            controls
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            style={{ width: "100%", height: "100%", background: "#000" }}
            title={title}
          />
        </div>
        <div className="player-controls">
          <button
            type="button"
            className="player-btn"
            onPointerDown={() => startHold(-10)}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            aria-label="-10 soniya"
          >
            ⏪ −10s
          </button>
          <button type="button" className="player-btn player-btn-main" onClick={toggle}>
            {playing ? "⏸" : "▶"}
          </button>
          <button
            type="button"
            className="player-btn"
            onPointerDown={() => startHold(10)}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            aria-label="+10 soniya"
          >
            +10s ⏩
          </button>

          <div style={{ position: "relative" }}>
            <button
              type="button"
              className="player-btn"
              onClick={() => setShowSpeeds((s) => !s)}
              aria-label="Tezlik"
            >
              {speed}x
            </button>
            {showSpeeds && (
              <div
                className="player-speed-menu glass"
                style={{
                  position: "absolute",
                  bottom: "110%",
                  left: "50%",
                  transform: "translateX(-50%)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                  padding: 6,
                  borderRadius: 10,
                  zIndex: 10,
                }}
              >
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={"player-btn" + (s === speed ? " player-btn-active" : "")}
                    style={{ padding: "4px 10px", fontSize: 12 }}
                    onClick={() => changeSpeed(s)}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            )}
          </div>

          <button type="button" className="player-btn" onClick={pip} aria-label="Picture-in-Picture">
            🪟
          </button>
          <button type="button" className="player-btn" onClick={fullscreen} aria-label="To'liq ekran">
            ⛶
          </button>
        </div>
      </div>
    );
  }

  if (embedUrl) {
    return (
      <div className="player">
        <iframe
          src={embedUrl}
          title={title}
          allow="fullscreen; autoplay"
          allowFullScreen
        />
      </div>
    );
  }

  return (
    <div
      className="player"
      style={{
        display: "grid",
        placeItems: "center",
        padding: 20,
        textAlign: "center",
      }}
    >
      <div>
        <div className="muted">Manba topilmadi</div>
      </div>
    </div>
  );
}
