import { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/AudioEngine';

export function WaveformScope() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const buffer = new Uint8Array(new ArrayBuffer(128));
    let rafId = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Subtle center line
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      const hasData = audioEngine.getWaveformData(buffer);
      ctx.beginPath();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#84FF4D';

      const len = buffer.length;
      for (let i = 0; i < len; i++) {
        const x = (i / (len - 1)) * w;
        const v = hasData ? (buffer[i] - 128) / 128 : 0;
        const y = h / 2 + v * (h * 0.44);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={300}
      height={68}
      className="h-[68px] w-full rounded-lg bg-[#07090D] border border-[#1E2532]"
    />
  );
}
