import React, { useMemo, useState } from 'react';
import { ChevronDown, Info, Minus, Plus, Search } from 'lucide-react';
import { POKEMON_COUNT, POKEMON_NAMES } from '../core/platinum/data';

export function InfoCallout({
  children,
  tone = 'info',
}: {
  children: React.ReactNode;
  tone?: 'info' | 'success' | 'warning';
}) {
  const styles =
    tone === 'success'
      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
      : tone === 'warning'
        ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
        : 'border-indigo-500/25 bg-indigo-500/10 text-indigo-200';
  const iconColor =
    tone === 'success' ? 'text-emerald-400' : tone === 'warning' ? 'text-amber-400' : 'text-indigo-400';
  return (
    <div className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${styles}`}>
      <Info className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} />
      <div>{children}</div>
    </div>
  );
}

export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
  tag,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  tag?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-all ${
        disabled
          ? 'opacity-40 cursor-not-allowed border-slate-800/60 bg-slate-900/30'
          : checked
          ? 'border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/15'
          : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
      }`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium text-slate-100 leading-snug">{label}</span>
          {tag && (
            <span className="rounded-md bg-slate-800 border border-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
              {tag}
            </span>
          )}
        </div>
        {hint && <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">{hint}</div>}
      </div>
      <div
        className={`relative shrink-0 h-6 w-11 rounded-full transition-colors ${
          checked ? 'bg-violet-500' : 'bg-slate-700'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </div>
    </button>
  );
}

export function SegmentedSelect<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: { value: T; label: string; desc?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="space-y-2">
      <div>
        <div className="text-sm font-semibold text-slate-100">{label}</div>
        {hint && <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">{hint}</div>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                active
                  ? 'border-violet-400 bg-violet-500/20 text-white shadow-[0_0_0_1px_rgba(167,139,250,0.3)]'
                  : 'border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-800/60'
              }`}
            >
              <div className="text-sm font-semibold">{opt.label}</div>
              {opt.desc && <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{opt.desc}</div>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SliderRow({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  formatValue,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  formatValue: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const clampVal = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-3 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-medium text-slate-100">{label}</div>
          {hint && <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">{hint}</div>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onChange(clampVal(value - step))}
            className="h-7 w-7 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            title={`-${step}`}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[4.2rem] text-center rounded-lg bg-violet-500/20 border border-violet-500/30 px-2 py-1 text-xs font-bold text-violet-200 tabular-nums">
            {formatValue(value)}
          </span>
          <button
            type="button"
            onClick={() => onChange(clampVal(value + step))}
            className="h-7 w-7 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            title={`+${step}`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-violet-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
      />
    </div>
  );
}

export function SectionCard({
  icon,
  title,
  subtitle,
  badge,
  defaultOpen = true,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/60 backdrop-blur-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/20">
            {icon}
          </div>
          <div className="text-left min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-100 truncate">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-400 truncate">{subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {badge && (
            <span className="rounded-full bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-[11px] font-semibold text-violet-300">
              {badge}
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </button>
      {open && <div className="px-4 pb-4 pt-2 space-y-3 border-t border-slate-800/60">{children}</div>}
    </section>
  );
}

export function PokemonPicker({
  slotLabel,
  value,
  onChange,
}: {
  slotLabel: string;
  value: number;
  onChange: (id: number) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: { id: number; name: string }[] = [];
    for (let i = 1; i <= POKEMON_COUNT; i++) {
      const name = POKEMON_NAMES[i];
      if (!q || name.toLowerCase().includes(q) || String(i) === q) {
        list.push({ id: i, name });
      }
      if (list.length >= 40) break;
    }
    return list;
  }, [query]);

  return (
    <div className="relative">
      <label className="block text-xs font-semibold text-slate-400 mb-1">{slotLabel}</label>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 hover:border-violet-400"
      >
        <span className="font-medium truncate">
          #{String(value).padStart(3, '0')} {POKEMON_NAMES[value] ?? `Pokémon #${value}`}
        </span>
        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 shadow-2xl p-2 space-y-2">
          <div className="flex items-center gap-2 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar Pokémon o #..."
              className="w-full bg-transparent text-xs text-slate-100 outline-none placeholder:text-slate-500"
            />
          </div>
          <div className="max-h-48 overflow-y-auto space-y-0.5">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChange(item.id);
                  setOpen(false);
                  setQuery('');
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                  item.id === value
                    ? 'bg-violet-500/25 text-violet-200 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span>{item.name}</span>
                <span className="text-slate-500 font-mono">#{String(item.id).padStart(3, '0')}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
