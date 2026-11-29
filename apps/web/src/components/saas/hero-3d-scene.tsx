"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Globe, ShieldCheck, Smartphone, Sparkles, Zap, Newspaper, ArrowUpRight } from "lucide-react";

interface DemoBrand {
  id: string;
  name: string;
  nameLocal: string;
  domain: string;
  slug: string;
  color: string;
  accent: string;
  headline: string;
  category: string;
}

const DEMO_BRANDS: DemoBrand[] = [
  {
    id: "acps",
    name: "ACPS News",
    nameLocal: "ఏసీపీఎస్ న్యూస్",
    domain: "newslinks.in/acps",
    slug: "/acps",
    color: "#E11D48",
    accent: "#FB7185",
    headline: "రాయలసీమలో కొత్త ఐటీ కారిడార్: యువతకు వేలాది ఉద్యోగావకాశాలు",
    category: "BREAKING",
  },
  {
    id: "arjun",
    name: "Arjun News",
    nameLocal: "అర్జున్ న్యూస్",
    domain: "arjunnews.in",
    slug: "/arjunnews",
    color: "#2563EB",
    accent: "#60A5FA",
    headline: "తెలుగు రాష్ట్రాల మౌలిక సదుపాయాల అభివృద్ధికి ప్రత్యేక నిధులు",
    category: "EXCLUSIVE",
  },
  {
    id: "custom",
    name: "Your Brand",
    nameLocal: "మీ న్యూస్ పోర్టల్",
    domain: "yournews.in",
    slug: "#register",
    color: "#D97706",
    accent: "#FBBF24",
    headline: "60 సెకన్లలో మీ సొంత బ్రాండ్‌తో డిజిటల్ న్యూస్ పోర్టల్ ప్రారంభించండి",
    category: "LIVE",
  },
];

interface Node3D {
  lat: number;
  lon: number;
  label?: string;
  primary?: boolean;
}

const GLOBE_NODES: Node3D[] = [
  { lat: 17.38, lon: 78.48, label: "Hyderabad", primary: true },
  { lat: 16.5, lon: 80.64, label: "Vijayawada", primary: true },
  { lat: 13.62, lon: 79.41, label: "Tirupati", primary: true },
  { lat: 15.82, lon: 78.03, label: "Kurnool", primary: true },
  { lat: 17.68, lon: 83.21, label: "Visakhapatnam", primary: true },
  { lat: 14.46, lon: 78.82, label: "Kadapa" },
  { lat: 16.3, lon: 80.43, label: "Guntur" },
  { lat: 17.96, lon: 79.59, label: "Warangal" },
  { lat: 19.07, lon: 72.87 },
  { lat: 12.97, lon: 77.59 },
  { lat: 28.61, lon: 77.2 },
  { lat: 13.08, lon: 80.27 },
  { lat: 22.57, lon: 88.36 },
  { lat: 18.52, lon: 73.85 },
  { lat: 23.02, lon: 72.57 },
  { lat: 26.91, lon: 75.78 },
  { lat: 11.01, lon: 76.95 },
  { lat: 9.93, lon: 76.26 },
  { lat: 21.17, lon: 72.83 },
  { lat: 25.59, lon: 85.13 },
];

/**
 * Lightweight 60fps 3D Network Globe canvas (zero heavy WebGL bundle)
 * projecting regional news nodes + animated broadcast arcs.
 */
function NetworkGlobeCanvas({ accentColor }: { accentColor: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let angle = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerRef.current = {
        x: ((e.clientX - rect.left) / rect.width - 0.5) * 0.6,
        y: ((e.clientY - rect.top) / rect.height - 0.5) * 0.4,
      };
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    // Build spherical lattice points for subtle depth
    const lattice: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < 140; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 140);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      lattice.push({
        x: Math.sin(phi) * Math.cos(theta),
        y: Math.cos(phi),
        z: Math.sin(phi) * Math.sin(theta),
      });
    }

    const project = (
      px: number,
      py: number,
      pz: number,
      rotY: number,
      rotX: number,
      cx: number,
      cy: number,
      radius: number,
    ) => {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = px * cosY - pz * sinY;
      const z1 = px * sinY + pz * cosY;

      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const y2 = py * cosX - z1 * sinX;
      const z2 = py * sinX + z1 * cosX;

      const fov = 2.8;
      const scale = fov / (fov - z2);
      return {
        sx: cx + x1 * radius * scale,
        sy: cy + y2 * radius * scale,
        z: z2,
        scale,
      };
    };

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      angle += 0.0032;
      const rotY = angle + pointerRef.current.x;
      const rotX = 0.25 + pointerRef.current.y;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const radius = Math.min(w, h) * 0.4;

      // Ambient sphere halo
      const grad = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius * 1.15);
      grad.addColorStop(0, `${accentColor}22`);
      grad.addColorStop(0.6, `${accentColor}08`);
      grad.addColorStop(1, "transparent");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Lattice dots
      for (const pt of lattice) {
        const p = project(pt.x, pt.y, pt.z, rotY, rotX, cx, cy, radius);
        if (p.z < -0.25) continue;
        const alpha = Math.max(0.08, (p.z + 1) * 0.22);
        ctx.fillStyle = `rgba(148, 163, 184, ${alpha})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 1.15 * p.scale, 0, Math.PI * 2);
        ctx.fill();
      }

      // Highlighted regional news nodes
      const projectedNodes = GLOBE_NODES.map((n) => {
        const latR = (n.lat * Math.PI) / 180;
        const lonR = ((n.lon - 78) * Math.PI) / 180;
        const x = Math.cos(latR) * Math.sin(lonR);
        const y = -Math.sin(latR);
        const z = Math.cos(latR) * Math.cos(lonR);
        return { ...n, ...project(x, y, z, rotY, rotX, cx, cy, radius) };
      });

      // Draw arcs between primary nodes
      const primaries = projectedNodes.filter((n) => n.primary && n.z > -0.1);
      ctx.lineWidth = 1;
      for (let i = 0; i < primaries.length - 1; i++) {
        const a = primaries[i];
        const b = primaries[i + 1];
        ctx.strokeStyle = `${accentColor}44`;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.quadraticCurveTo(cx, cy - radius * 0.15, b.sx, b.sy);
        ctx.stroke();
      }

      // Draw nodes + labels
      for (const n of projectedNodes) {
        if (n.z < -0.15) continue;
        const alpha = Math.min(1, (n.z + 0.5) * 0.9);
        ctx.fillStyle = n.primary ? accentColor : `rgba(226, 232, 240, ${alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(n.sx, n.sy, (n.primary ? 3.5 : 2) * n.scale, 0, Math.PI * 2);
        ctx.fill();

        if (n.primary && n.label) {
          ctx.fillStyle = `rgba(248, 250, 252, ${alpha * 0.85})`;
          ctx.font = "600 10px system-ui, -apple-system, sans-serif";
          ctx.fillText(n.label, n.sx + 7, n.sy + 3);
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
  }, [accentColor]);

  return <canvas ref={canvasRef} className="w-full h-full pointer-events-none" />;
}

export function Hero3DScene() {
  const [selectedBrand, setSelectedBrand] = useState<DemoBrand>(DEMO_BRANDS[0]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 120, damping: 20 });
  const smoothY = useSpring(mouseY, { stiffness: 120, damping: 20 });

  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-10, 10]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [8, -8]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative w-full max-w-6xl mx-auto mt-14 pt-4 pb-8"
      style={{ perspective: "1400px" }}
    >
      {/* Background 3D Network Globe */}
      <div className="absolute -inset-x-10 -top-16 -bottom-10 opacity-75 pointer-events-none">
        <NetworkGlobeCanvas accentColor={selectedBrand.color} />
      </div>

      {/* Live Brand Switcher Bar */}
      <div className="relative z-20 flex flex-wrap items-center justify-center gap-2 mb-6">
        <span className="text-[11px] uppercase tracking-widest text-slate-400 font-semibold mr-2 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          Interactive 3D Tenant Preview:
        </span>
        {DEMO_BRANDS.map((brand) => {
          const active = selectedBrand.id === brand.id;
          return (
            <button
              key={brand.id}
              type="button"
              onClick={() => setSelectedBrand(brand)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all border flex items-center gap-2 ${
                active
                  ? "bg-slate-900/95 text-white border-white/25 shadow-lg"
                  : "bg-slate-900/50 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700"
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: brand.color }}
              />
              {brand.name}
            </button>
          );
        })}
      </div>

      {/* 3D Tilting Stage */}
      <motion.div
        style={{
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
        }}
        className="relative z-10 mx-auto max-w-4xl"
      >
        {/* Main Desktop Portal Mockup */}
        <div
          className="rounded-2xl bg-slate-900/90 backdrop-blur-xl border border-white/10 shadow-[0_30px_90px_-15px_rgba(0,0,0,0.8)] overflow-hidden"
          style={{ transform: "translateZ(20px)" }}
        >
          {/* Browser Chrome */}
          <div className="flex items-center justify-between px-4 py-3 bg-slate-950/90 border-b border-slate-800/80">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
            </div>
            <div className="flex items-center gap-2 px-3 py-1 rounded-md bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              https://{selectedBrand.domain}
            </div>
            <a
              href={selectedBrand.slug}
              className="text-[11px] font-semibold text-slate-300 hover:text-white flex items-center gap-1 transition-colors"
            >
              Open Live <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Portal Masthead */}
          <div className="p-6 sm:p-8 text-left">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800/80">
              <div className="flex items-center gap-3">
                <div
                  className="h-11 w-11 rounded-xl flex items-center justify-center font-black text-white text-lg shadow-lg transition-colors duration-300"
                  style={{ backgroundColor: selectedBrand.color }}
                >
                  {selectedBrand.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="text-lg font-extrabold text-white tracking-tight">
                    {selectedBrand.name}
                  </div>
                  <div className="text-xs text-slate-400">{selectedBrand.nameLocal}</div>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <span className="px-2.5 py-1 rounded-md bg-slate-800/90 text-slate-300">
                  Politics
                </span>
                <span className="px-2.5 py-1 rounded-md bg-slate-800/90 text-slate-300">
                  e-Paper
                </span>
                <span className="px-2.5 py-1 rounded-md bg-slate-800/90 text-slate-300">
                  Videos
                </span>
              </div>
            </div>

            {/* Breaking Ticker */}
            <div
              className="mt-4 px-3.5 py-2 rounded-lg text-xs font-semibold text-white flex items-center gap-2.5 transition-colors duration-300"
              style={{
                backgroundColor: `${selectedBrand.color}22`,
                border: `1px solid ${selectedBrand.color}55`,
              }}
            >
              <span
                className="px-2 py-0.5 rounded text-[10px] font-black tracking-wider uppercase"
                style={{ backgroundColor: selectedBrand.color }}
              >
                {selectedBrand.category}
              </span>
              <span className="truncate text-slate-100">{selectedBrand.headline}</span>
            </div>

            {/* Portal Content Grid */}
            <div className="mt-5 grid sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 p-4 rounded-xl bg-slate-950/70 border border-slate-800/80">
                <div
                  className="h-32 rounded-lg mb-3 flex items-end p-4 relative overflow-hidden"
                  style={{
                    background: `linear-gradient(135deg, ${selectedBrand.color}40, #0f172a 85%)`,
                  }}
                >
                  <Newspaper className="w-16 h-16 text-white/10 absolute right-3 top-3" />
                  <span className="text-sm sm:text-base font-bold text-white leading-snug relative z-10">
                    {selectedBrand.headline}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Published 4 mins ago • Editorial Desk</span>
                  <span className="text-emerald-400 font-semibold">Google News Indexed</span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Today&apos;s e-Paper
                  </div>
                  <div className="text-xs font-semibold text-white">
                    Morning District Edition PDF
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Interactive article clipper ready
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Admin CMS
                  </div>
                  <div className="text-xs font-mono text-slate-200 truncate">
                    {selectedBrand.domain}/admin
                  </div>
                  <div className="text-[11px] text-emerald-400 mt-1">
                    Tenant-isolated workspace
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Floating 3D Mobile Short-News Card (Z-lifted) */}
        <motion.div
          animate={{ y: [0, -8, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          className="hidden lg:block absolute -right-8 -bottom-6 w-60 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-white/15 p-3.5 shadow-[0_25px_60px_rgba(0,0,0,0.85)] text-left"
          style={{ transform: "translateZ(65px)" }}
        >
          <div className="flex items-center justify-between mb-2.5">
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
              <Smartphone className="w-3.5 h-3.5" style={{ color: selectedBrand.accent }} />
              Short News App
            </span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[9px] font-bold">
              60 FPS
            </span>
          </div>
          <div
            className="h-20 rounded-xl p-2.5 flex flex-col justify-end mb-2"
            style={{
              background: `linear-gradient(145deg, ${selectedBrand.color}55, #020617)`,
            }}
          >
            <div className="text-[11px] font-bold text-white line-clamp-2">
              {selectedBrand.headline}
            </div>
          </div>
          <div className="text-[10px] text-slate-400 leading-relaxed">
            7–9 line AI Telugu summary + 1-tap WhatsApp card share.
          </div>
        </motion.div>

        {/* Floating 3D SSL / Custom Domain Badge */}
        <motion.div
          animate={{ y: [0, 6, 0] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          className="hidden lg:flex absolute -left-8 bottom-8 items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-950/95 backdrop-blur-xl border border-white/15 shadow-2xl"
          style={{ transform: "translateZ(50px)" }}
        >
          <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <Globe className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-left">
            <div className="text-[11px] font-bold text-white">Cloudflare SSL Active</div>
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-400" /> Multi-tenant edge routing
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
