import { casinoTier } from "./casino";
import { useEffect, useRef, useState } from "react";
import { rarity } from "./progress";
import "./reveal.css";

export function Reveal({
  casino,
  score,
  sound,
}: {
  casino?: boolean;
  score: number;
  sound?: AudioContext;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [done, finish] = useState(false);
  const masterpiece = score >= 8.5;
  const horror = !casino && score < 3.5;
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const duration = masterpiece ? 3000 : horror ? 1800 : 1100;
    const stop = () => finish(true);
    const timer = setTimeout(stop, motion.matches ? 0 : duration);
    motion.addEventListener("change", stop);
    const ctx = canvas.current?.getContext("2d");
    let frame = 0;
    if (ctx && !motion.matches) {
      const w = ctx.canvas.clientWidth || 540,
        h = ctx.canvas.clientHeight || 560;
      const ratio = Math.min(devicePixelRatio, 2);
      ctx.canvas.width = w * ratio;
      ctx.canvas.height = h * ratio;
      ctx.scale(ratio, ratio);
      const pieces = Array.from({ length: Math.round(w / 4) }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        return {
          x: side === 1 ? 0 : w,
          y: h * (0.48 + Math.random() * 0.38),
          vx: side * w * (0.12 + Math.random() * 0.62),
          vy: -h * (0.7 + Math.random() * 0.78),
          delay: 0.18 + Math.random() * 0.42,
          angle: Math.random() * 6,
          speed: 3 + Math.random() * 7,
        };
      });
      const start = performance.now();
      function paint(now: number) {
        if (!ctx || motion.matches) return;
        const t = (now - start) / 1000;
        ctx.clearRect(0, 0, w, h);
        for (const p of pieces) {
          const age = t - p.delay;
          if (age < 0) continue;
          const a = p.angle + p.speed * age;
          const x = p.x + p.vx * (1 - Math.exp(-age)) + Math.sin(a) * 9;
          const y = p.y + p.vy * age + 0.78 * h * age * age;
          if (y > h + 12) continue;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(a);
          ctx.globalAlpha = Math.max(0, Math.min(1, (2.85 - t) * 2));
          ctx.fillStyle = Math.sin(a * 1.4) > 0 ? "#fff1ae" : "#edab28";
          ctx.fillRect(-3, -5, 6 * Math.cos(a), 10);
          ctx.restore();
        }
        if (t < 2.9) frame = requestAnimationFrame(paint);
      }
      frame = requestAnimationFrame(paint);
    }
    const voices: OscillatorNode[] = [];
    if (sound) {
      const notes = casino
        ? casinoTier(score).notes
        : rarity(score)?.notes || [440];
      const start = sound.currentTime + (motion.matches ? 0 : 0.23);
      notes.forEach((hz, i) => {
        const at = start + i * 0.115;
        const length = masterpiece ? 0.95 : horror ? 0.55 : 0.36;
        const osc = sound.createOscillator(),
          gain = sound.createGain();
        osc.type = horror ? "triangle" : "sine";
        osc.frequency.setValueAtTime(hz, at);
        if (horror)
          osc.frequency.exponentialRampToValueAtTime(hz * 0.68, at + length);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.072, at + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
        osc.connect(gain).connect(sound.destination);
        osc.start(at);
        osc.stop(at + length);
        voices.push(osc);
      });
    }
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", stop);
      voices.forEach((v) => v.stop());
    };
  }, [score, sound, horror, masterpiece, casino]);
  if (done) return null;
  return (
    <div aria-hidden="true" className="reveal">
      {casino && <div className="sunburst" />}
      {horror && (
        <div className="tracking">
          <span>AV 1　 ▷ PLAY</span>
        </div>
      )}
      <div className="velvet left-wing" />
      <div className="velvet right-wing" />
      {masterpiece && <canvas ref={canvas} />}
    </div>
  );
}
