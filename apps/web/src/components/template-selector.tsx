"use client";

import { TEMPLATE_PRESETS, type TemplatePreset } from "@/lib/template-presets";
import { Check, Newspaper, Smartphone, Tv, BookOpen, MapPin } from "lucide-react";

interface TemplateSelectorProps {
  selectedId: string;
  onSelect: (id: string) => void;
  dark?: boolean;
}

export function TemplateSelector({ selectedId, onSelect, dark = true }: TemplateSelectorProps) {
  const getIcon = (id: string) => {
    switch (id) {
      case "broadsheet":
        return <Newspaper className="size-5" />;
      case "digital_first":
        return <Smartphone className="size-5" />;
      case "video_hub":
        return <Tv className="size-5" />;
      case "magazine":
        return <BookOpen className="size-5" />;
      case "hyperlocal":
        return <MapPin className="size-5" />;
      default:
        return <Newspaper className="size-5" />;
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {TEMPLATE_PRESETS.map((preset) => {
          const isSelected = selectedId === preset.id;

          return (
            <div
              key={preset.id}
              onClick={() => onSelect(preset.id)}
              className={`relative rounded-xl p-4 cursor-pointer transition-all border text-left flex flex-col justify-between ${isSelected
                  ? dark
                    ? "bg-slate-900 border-emerald-500 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500"
                    : "bg-white border-emerald-600 shadow-md ring-1 ring-emerald-600"
                  : dark
                    ? "bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60"
                    : "bg-slate-50 border-slate-200 hover:border-slate-300 hover:bg-white"
                }`}
            >
              {/* Header with Icon and Badge */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div
                    className="p-2 rounded-lg border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${preset.accentColor}15`,
                      color: preset.accentColor,
                      borderColor: `${preset.accentColor}30`,
                    }}
                  >
                    {getIcon(preset.id)}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {preset.benchmark && (
                      <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-slate-800/80 text-emerald-400 border border-emerald-500/20">
                        {preset.benchmark}
                      </span>
                    )}
                    <span
                      className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full border ${preset.badgeColor}`}
                    >
                      {preset.tag}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <h4
                    className={`font-bold text-sm leading-tight ${dark ? "text-white" : "text-slate-900"
                      }`}
                  >
                    {preset.name}
                  </h4>
                  {isSelected && (
                    <div className="size-5 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center text-[10px] font-black shrink-0">
                      <Check className="size-3.5 stroke-[3]" />
                    </div>
                  )}
                </div>

                <p
                  className={`text-xs mt-1.5 leading-relaxed line-clamp-3 ${dark ? "text-slate-400" : "text-slate-600"
                    }`}
                >
                  {preset.description}
                </p>

                {/* Wireframe Mockup Visual */}
                <div className="my-3 p-2 rounded-lg bg-black/20 border border-white/5 space-y-1">
                  {preset.id === "broadsheet" && (
                    <>
                      <div className="h-2 w-full bg-red-600/60 rounded-xs" />
                      <div className="grid grid-cols-3 gap-1">
                        <div className="h-10 bg-white/20 rounded-xs col-span-2" />
                        <div className="h-10 bg-white/10 rounded-xs" />
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        <div className="h-4 bg-white/10 rounded-xs" />
                        <div className="h-4 bg-white/10 rounded-xs" />
                        <div className="h-4 bg-white/10 rounded-xs" />
                        <div className="h-4 bg-white/10 rounded-xs" />
                      </div>
                    </>
                  )}

                  {preset.id === "digital_first" && (
                    <>
                      <div className="h-12 w-full bg-blue-600/40 rounded-sm relative flex items-end p-1">
                        <div className="h-2 w-2/3 bg-white/80 rounded-xs" />
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <div className="h-6 bg-white/15 rounded-sm" />
                        <div className="h-6 bg-white/15 rounded-sm" />
                      </div>
                    </>
                  )}

                  {preset.id === "video_hub" && (
                    <>
                      <div className="h-14 w-full bg-purple-900/60 rounded-sm flex items-center justify-center relative border border-purple-500/30">
                        <div className="size-4 rounded-full bg-red-600 flex items-center justify-center">
                          <div className="w-0 h-0 border-y-[3px] border-y-transparent border-l-[6px] border-l-white ml-0.5" />
                        </div>
                        <span className="absolute top-1 left-1 text-[8px] bg-red-600 text-white px-1 rounded-xs font-bold">LIVE</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <div className="h-5 bg-white/15 rounded-xs" />
                        <div className="h-5 bg-white/15 rounded-xs" />
                        <div className="h-5 bg-white/15 rounded-xs" />
                      </div>
                    </>
                  )}

                  {preset.id === "magazine" && (
                    <>
                      <div className="h-2 w-1/3 bg-amber-600/60 rounded-xs mx-auto" />
                      <div className="h-10 w-full bg-white/15 rounded-xs" />
                      <div className="space-y-0.5 px-2">
                        <div className="h-1.5 w-full bg-white/30 rounded-xs" />
                        <div className="h-1.5 w-4/5 bg-white/20 rounded-xs" />
                      </div>
                    </>
                  )}

                  {preset.id === "hyperlocal" && (
                    <>
                      <div className="grid grid-cols-4 gap-1">
                        <div className="h-3 bg-emerald-600/60 rounded-xs text-[6px] text-white flex items-center justify-center font-bold">KRN</div>
                        <div className="h-3 bg-white/20 rounded-xs" />
                        <div className="h-3 bg-white/20 rounded-xs" />
                        <div className="h-3 bg-white/20 rounded-xs" />
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <div className="h-8 bg-white/20 rounded-xs" />
                        <div className="h-8 bg-white/15 rounded-xs" />
                      </div>
                    </>
                  )}
                </div>

                {/* Features list */}
                <ul className="space-y-1 text-[11px]">
                  {preset.features.slice(0, 3).map((feat, idx) => (
                    <li
                      key={idx}
                      className={`flex items-start gap-1.5 ${dark ? "text-slate-400" : "text-slate-600"
                        }`}
                    >
                      <span className="text-emerald-500 font-bold shrink-0">✓</span>
                      <span className="line-clamp-1">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Ideal for tagline */}
              <div
                className={`mt-3 pt-2 border-t text-[10px] italic ${dark ? "border-slate-800/80 text-slate-500" : "border-slate-200 text-slate-500"
                  }`}
              >
                Best: {preset.idealFor.split("style")[0]}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

