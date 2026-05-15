"use client";

import { useEffect, useRef, useState } from "react";

// Characters for the matrix rain — mix of data-y symbols and katakana
const RAIN_CHARS = "01アイウエオカキクケコサシスセソタチツテト∑∆∏∫≈≠∞◈◉◊●■▲▼⟨⟩⌬⌁⌀";

// ─── Canvas engine ─────────────────────────────────────────────────────────────
function useAnotherWorldCanvas(canvasRef, onPhaseChange) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    let raf;
    let phase = "warp";      // warp → glitch → matrix
    let phaseStart = Date.now();
    let stars = [];
    let drops = [];
    let glitchBlocks = [];

    const W = () => canvas.width;
    const H = () => canvas.height;

    // ── Star init ────────────────────────────────────────────────────────────
    const initStars = () => {
      stars = Array.from({ length: 400 }, () => ({
        x: (Math.random() - 0.5) * W() * 3,
        y: (Math.random() - 0.5) * H() * 3,
        z: Math.random() * W(),
        pz: 0,
      }));
    };

    // ── Matrix init ──────────────────────────────────────────────────────────
    const initMatrix = () => {
      const cols = Math.floor(W() / 13);
      drops = Array.from({ length: cols }, () => Math.floor(Math.random() * -(H() / 13)));
    };

    // ── Glitch blocks init ───────────────────────────────────────────────────
    const initGlitch = () => {
      glitchBlocks = Array.from({ length: 14 }, () => ({
        x: Math.random() * W(),
        y: Math.random() * H(),
        w: 40 + Math.random() * 200,
        h: 2 + Math.random() * 12,
        hue: 150 + Math.random() * 120,
        life: Math.random(),
      }));
    };

    // ── Resize ───────────────────────────────────────────────────────────────
    const resize = () => {
      canvas.width  = canvas.offsetWidth  || window.innerWidth;
      canvas.height = canvas.offsetHeight || window.innerHeight;
      initStars();
      initMatrix();
      initGlitch();
    };

    // ── Phase transitions ─────────────────────────────────────────────────────
    const switchPhase = (p) => {
      phase = p;
      phaseStart = Date.now();
      onPhaseChange?.(p);
    };

    const t1 = setTimeout(() => switchPhase("glitch"), 1800);
    const t2 = setTimeout(() => switchPhase("matrix"), 2800);

    // ── Draw loop ─────────────────────────────────────────────────────────────
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const w = W(), h = H();
      const elapsed = (Date.now() - phaseStart) / 1000;

      // ── WARP phase ────────────────────────────────────────────────────────
      if (phase === "warp") {
        // Accelerating from zero — camera was just swallowed
        const speed = Math.min(30, elapsed * elapsed * 22 + 3);

        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.fillRect(0, 0, w, h);

        stars.forEach((s) => {
          s.pz = s.z;
          s.z -= speed;
          if (s.z <= 0) {
            s.x  = (Math.random() - 0.5) * w * 3;
            s.y  = (Math.random() - 0.5) * h * 3;
            s.z  = w;
            s.pz = w;
          }
          const sx = (s.x / s.z)  * (w / 2) + w / 2;
          const sy = (s.y / s.z)  * (h / 2) + h / 2;
          const px = (s.x / s.pz) * (w / 2) + w / 2;
          const py = (s.y / s.pz) * (h / 2) + h / 2;
          const bright = 1 - s.z / w;
          const hue = 180 + bright * 80;

          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx, sy);
          ctx.strokeStyle = `hsla(${hue}, 100%, ${35 + bright * 50}%, ${bright})`;
          ctx.lineWidth = bright * 2.5;
          ctx.stroke();
        });

        // Radial burst vignette
        const radial = ctx.createRadialGradient(w/2, h/2, 0, w/2, h/2, Math.max(w,h)*0.65);
        radial.addColorStop(0, "rgba(0,0,0,0)");
        radial.addColorStop(1, "rgba(0,0,0,0.6)");
        ctx.fillStyle = radial;
        ctx.fillRect(0, 0, w, h);
      }

      // ── GLITCH phase ──────────────────────────────────────────────────────
      if (phase === "glitch") {
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(0, 0, w, h);

        // Horizontal scan glitch bars
        glitchBlocks.forEach((b) => {
          b.life -= 0.04;
          if (b.life <= 0) {
            b.x    = Math.random() * w;
            b.y    = Math.random() * h;
            b.w    = 60 + Math.random() * 300;
            b.h    = 1 + Math.random() * 8;
            b.hue  = 150 + Math.random() * 120;
            b.life = 0.6 + Math.random() * 0.4;
          }
          ctx.fillStyle = `hsla(${b.hue}, 100%, 60%, ${b.life * 0.7})`;
          ctx.fillRect(b.x, b.y, b.w, b.h);
          // Displaced copy
          ctx.fillStyle = `hsla(${b.hue + 40}, 100%, 60%, ${b.life * 0.3})`;
          ctx.fillRect(b.x + 6, b.y + 2, b.w, b.h);
        });

        // Sparse stars still streaking
        ctx.fillStyle = "rgba(0,0,0,0)";
        stars.slice(0, 80).forEach((s) => {
          const bright = Math.random();
          ctx.fillStyle = `hsla(200, 100%, 80%, ${bright * 0.5})`;
          ctx.fillRect((Math.random() * w) | 0, (Math.random() * h) | 0, 1, 1);
        });
      }

      // ── MATRIX phase ─────────────────────────────────────────────────────
      if (phase === "matrix") {
        ctx.fillStyle = "rgba(0,0,0,0.07)";
        ctx.fillRect(0, 0, w, h);

        const fs = 13;
        ctx.font = `${fs}px 'IBM Plex Mono', monospace`;

        drops.forEach((row, col) => {
          const char = RAIN_CHARS[Math.floor(Math.random() * RAIN_CHARS.length)];
          // Gradient hue across columns: cyan → purple → mint
          const hue = (170 + (col / drops.length) * 130) % 360;
          // Head of column is bright white
          const isHead = row === drops[col];
          ctx.fillStyle = isHead
            ? `rgba(255,255,255,0.95)`
            : `hsla(${hue}, 100%, 50%, ${0.35 + Math.random() * 0.35})`;
          ctx.fillText(char, col * fs, row * fs);

          if (row * fs > h && Math.random() > 0.973) {
            drops[col] = 0;
          } else {
            drops[col]++;
          }
        });
      }
    };

    resize();
    draw();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      ro.disconnect();
    };
  }, []);
}

// ─── Scanline overlay (pure CSS — drawn on top of canvas) ─────────────────────
function Scanlines() {
  return (
    <div
      aria-hidden
      style={{
        position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none",
        backgroundImage:
          "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.18) 2px, rgba(0,0,0,0.18) 4px)",
      }}
    />
  );
}

// ─── Main component ────────────────────────────────────────────────────────────
export default function AnotherWorld({ onExit }) {
  const canvasRef  = useRef(null);
  const [phase, setPhase]       = useState("warp");
  const [textIn,  setTextIn]    = useState(false);
  const [mounted, setMounted]   = useState(false);

  // Fade-in mount animation
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 60);
    return () => clearTimeout(t);
  }, []);

  // Text appears after matrix kicks in
  useEffect(() => {
    if (phase === "matrix") {
      const t = setTimeout(() => setTextIn(true), 1200);
      return () => clearTimeout(t);
    }
  }, [phase]);

  useAnotherWorldCanvas(canvasRef, setPhase);

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&display=swap');

        .aw-root {
          position: fixed; inset: 0; background: #000; overflow: hidden;
          opacity: 0; transition: opacity 0.55s ease;
        }
        .aw-root.aw-visible { opacity: 1; }

        .aw-center {
          position: absolute; inset: 0; z-index: 10;
          display: flex; flex-direction: column;
          align-items: center; justify-content: center;
          font-family: 'IBM Plex Mono', monospace;
          pointer-events: none;
        }

        /* ── Text reveal ── */
        .aw-label {
          font-size: 10px; letter-spacing: 0.45em; text-transform: uppercase;
          color: rgba(0,255,220,0.55); margin-bottom: 20px;
          opacity: 0; transform: translateY(14px);
          transition: opacity 1.2s ease, transform 1.2s ease;
        }
        .aw-label.in { opacity: 1; transform: translateY(0); }

        .aw-title {
          margin: 0; text-align: center; line-height: 1.0;
          font-size: clamp(34px, 6.5vw, 88px); font-weight: 700;
          letter-spacing: 0.08em; text-transform: uppercase;
          background: linear-gradient(135deg, #00ffee 0%, #9b5cff 45%, #00ffaa 100%);
          -webkit-background-clip: text; background-clip: text;
          -webkit-text-fill-color: transparent;
          opacity: 0; transform: translateY(22px) scale(0.96);
          transition: opacity 1.4s ease 0.15s, transform 1.4s ease 0.15s;
        }
        .aw-title.in { opacity: 1; transform: translateY(0) scale(1); }

        .aw-subtitle {
          margin-top: 10px;
          font-size: clamp(9px, 1.4vw, 13px); letter-spacing: 0.55em;
          color: rgba(155,92,255,0.65); text-transform: uppercase;
          opacity: 0; transform: translateY(10px);
          transition: opacity 1.2s ease 0.4s, transform 1.2s ease 0.4s;
        }
        .aw-subtitle.in { opacity: 1; transform: translateY(0); }

        .aw-stats {
          margin-top: 40px; display: flex; flex-direction: column;
          align-items: center; gap: 5px;
          font-size: 9px; letter-spacing: 0.25em; color: rgba(0,255,220,0.35);
          opacity: 0; transition: opacity 1.4s ease 0.6s;
        }
        .aw-stats.in { opacity: 1; }

        .aw-divider {
          margin: 32px 0; width: 1px; height: 48px;
          background: linear-gradient(to bottom, rgba(0,255,220,0), rgba(0,255,220,0.4), rgba(0,255,220,0));
          opacity: 0; transition: opacity 1.4s ease 0.5s;
        }
        .aw-divider.in { opacity: 1; }

        .aw-exit-wrap {
          pointer-events: auto;
          opacity: 0; transform: translateY(8px);
          transition: opacity 1.2s ease 0.8s, transform 1.2s ease 0.8s;
        }
        .aw-exit-wrap.in { opacity: 1; transform: translateY(0); }

        .aw-exit {
          padding: 13px 42px;
          background: transparent;
          border: 1px solid rgba(0,255,220,0.35);
          color: rgba(0,255,220,0.8);
          font-family: 'IBM Plex Mono', monospace;
          font-size: 10px; letter-spacing: 0.35em; cursor: pointer;
          text-transform: uppercase;
          transition: border-color 0.2s, color 0.2s, background 0.2s;
          outline: none;
        }
        .aw-exit:hover {
          border-color: rgba(0,255,220,0.8);
          color: #00ffdc;
          background: rgba(0,255,220,0.07);
        }

        /* ── Corner decorations ── */
        .aw-corner {
          position: absolute; width: 20px; height: 20px; z-index: 8;
          opacity: 0; transition: opacity 1.5s ease 1s;
        }
        .aw-corner.in { opacity: 1; }
        .aw-corner--tl { top: 28px; left: 28px; border-top: 1px solid rgba(0,255,220,0.3); border-left: 1px solid rgba(0,255,220,0.3); }
        .aw-corner--tr { top: 28px; right: 28px; border-top: 1px solid rgba(0,255,220,0.3); border-right: 1px solid rgba(0,255,220,0.3); }
        .aw-corner--bl { bottom: 28px; left: 28px; border-bottom: 1px solid rgba(0,255,220,0.3); border-left: 1px solid rgba(0,255,220,0.3); }
        .aw-corner--br { bottom: 28px; right: 28px; border-bottom: 1px solid rgba(0,255,220,0.3); border-right: 1px solid rgba(0,255,220,0.3); }

        /* ── Pulsing center glow ── */
        .aw-glow {
          position: absolute; z-index: 3; pointer-events: none;
          width: min(600px, 80vw); aspect-ratio: 1;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(100,40,255,0.12) 0%, rgba(0,255,200,0.05) 45%, transparent 70%);
          animation: aw-pulse 4s ease-in-out infinite;
        }
        @keyframes aw-pulse {
          0%,100% { transform: scale(1);   opacity: 0.6; }
          50%      { transform: scale(1.12); opacity: 1;   }
        }
      `}</style>

      <div className={`aw-root${mounted ? " aw-visible" : ""}`}>

        {/* Canvas background */}
        <canvas
          ref={canvasRef}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        />

        <Scanlines />

        {/* Centre glow blob */}
        <div className="aw-glow" />

        {/* Corner brackets */}
        {["tl","tr","bl","br"].map((c) => (
          <div key={c} className={`aw-corner aw-corner--${c}${textIn ? " in" : ""}`} />
        ))}

        {/* Text content */}
        <div className="aw-center">
          <div className={`aw-label${textIn ? " in" : ""}`}>
            ◈ dimension_02.exe ◈
          </div>

          <h1 className={`aw-title${textIn ? " in" : ""}`}>
            YOU HAVE<br />ENTERED
          </h1>

          <div className={`aw-subtitle${textIn ? " in" : ""}`}>
            another world
          </div>

          <div className={`aw-stats${textIn ? " in" : ""}`}>
            <span>system status: online</span>
            <span>coordinates: [∞, ∞, ∞]</span>
            <span>reality index: null</span>
          </div>

          <div className={`aw-divider${textIn ? " in" : ""}`} />

          <div className={`aw-exit-wrap${textIn ? " in" : ""}`}>
            <button className="aw-exit" onClick={onExit}>
              ← exit dimension
            </button>
          </div>
        </div>
      </div>
    </>
  );
}