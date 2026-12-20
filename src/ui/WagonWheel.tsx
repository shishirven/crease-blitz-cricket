import { useEffect, useRef } from "react";
import type { WagonShot } from "../game/types";

export function WagonWheel({ shots }: { shots: WagonShot[] }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = canvas.clientWidth || 280;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = size / 2;
    const cy = size / 2 + 8;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#102418";
    ctx.beginPath();
    ctx.ellipse(cx, cy, size * 0.42, size * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(244,240,230,0.8)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#c9a36a";
    ctx.fillRect(cx - 5, cy - size * 0.16, 10, size * 0.28);
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - size * 0.38);
    ctx.stroke();

    ctx.fillStyle = "rgba(213, 222, 238, 0.7)";
    ctx.font = "600 11px DM Sans, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("OFF", cx + size * 0.34, cy + 4);
    ctx.fillText("LEG", cx - size * 0.34, cy + 4);

    for (const shot of shots) {
      const reach = shot.boundary
        ? size * 0.4
        : Math.min(size * 0.36, size * 0.1 + (shot.dist / 70) * size * 0.28);
      const x = cx + Math.sin(shot.angle) * reach;
      const y = cy - Math.cos(shot.angle) * reach;
      ctx.strokeStyle = shot.wicket ? "#ff4d6d" : shot.boundary === 6 ? "#f5c542" : shot.boundary === 4 ? "#2ee6d6" : "#d5deee";
      ctx.lineWidth = shot.boundary ? 3.2 : 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 10);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(x, y, shot.boundary ? 3.4 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [shots]);

  return <canvas ref={ref} className="wagon" aria-label="Wagon wheel" />;
}
