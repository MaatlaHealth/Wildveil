import { Cloud, Cpu, FlaskConical, HelpCircle, ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Sensitivity } from '../types';

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', light ? 'text-ivory-50' : 'text-forest-900')}>
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill={light ? '#f4efe4' : '#12261e'} />
        <path d="M7 10l4.2 12L16 12l4.8 10L25 10" fill="none" stroke={light ? '#12261e' : '#f4efe4'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="font-sans text-[15px] font-bold tracking-[0.22em]">WILDVEIL</span>
    </span>
  );
}

type Tone = 'neutral' | 'forest' | 'ochre' | 'clay' | 'outline' | 'dark';
const TONES: Record<Tone, string> = {
  neutral: 'bg-ink/8 text-ink-soft',
  forest: 'bg-forest-700/12 text-forest-700',
  ochre: 'bg-ochre-100 text-ochre-600',
  clay: 'bg-clay-100 text-clay-700',
  outline: 'border border-ink/20 text-ink-soft',
  dark: 'bg-forest-900 text-ivory-50',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none whitespace-nowrap', TONES[tone], className)}>
      {children}
    </span>
  );
}

export function SensitivityBadge({ level }: { level: Sensitivity }) {
  const tone: Tone = level === 'high' ? 'clay' : level === 'elevated' ? 'ochre' : 'forest';
  return (
    <Badge tone={tone}>
      {level !== 'standard' && <ShieldAlert size={12} aria-hidden="true" />}
      {level === 'high' ? 'High sensitivity' : level === 'elevated' ? 'Elevated sensitivity' : 'Standard sensitivity'}
    </Badge>
  );
}

/** Shows exactly what the SDK reported for an inference call. */
export function SourceBadge({ source }: { source: 'on_device' | 'in_cloud' | null }) {
  if (source === 'on_device')
    return (
      <Badge tone="dark">
        <Cpu size={12} aria-hidden="true" /> Ran ON_DEVICE
      </Badge>
    );
  if (source === 'in_cloud')
    return (
      <Badge tone="ochre">
        <Cloud size={12} aria-hidden="true" /> Ran IN_CLOUD
      </Badge>
    );
  return (
    <Badge tone="outline">
      <HelpCircle size={12} aria-hidden="true" /> Source not reported
    </Badge>
  );
}

export function SyntheticBadge({ className }: { className?: string }) {
  return (
    <Badge tone="ochre" className={className}>
      <FlaskConical size={12} aria-hidden="true" /> Synthetic demo data
    </Badge>
  );
}

export function Notice({
  tone = 'neutral',
  icon,
  title,
  children,
  className,
}: {
  tone?: 'neutral' | 'ochre' | 'clay' | 'forest';
  icon?: ReactNode;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const styles = {
    neutral: 'border-ink/12 bg-ink/[0.03] text-ink-soft',
    ochre: 'border-ochre-500/30 bg-ochre-100/60 text-ink',
    clay: 'border-clay-600/30 bg-clay-50 text-ink',
    forest: 'border-forest-600/25 bg-sage-100 text-ink',
  }[tone];
  return (
    <div className={cx('flex gap-3 rounded-xl border p-4 text-sm leading-relaxed', styles, className)} role={tone === 'clay' ? 'alert' : undefined}>
      {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
      <div className="min-w-0">
        {title && <p className="mb-0.5 font-semibold text-ink">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, lede, aside }: { eyebrow: string; title: ReactNode; lede?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="mx-auto flex max-w-7xl flex-col gap-6 px-5 pt-12 pb-8 sm:px-8 lg:flex-row lg:items-end lg:justify-between lg:pt-16">
      <div className="max-w-3xl">
        <p className="eyebrow text-forest-600">{eyebrow}</p>
        <h1 className="mt-3 font-display text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.02] tracking-tight text-forest-900">{title}</h1>
        {lede && <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-ink-soft">{lede}</p>}
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </header>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cx('animate-spin', className)} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Decorative contour lines. Purely ornamental. */
export function Contours({ className, stroke = 'currentColor' }: { className?: string; stroke?: string }) {
  const rings = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  return (
    <svg className={className} viewBox="0 0 800 600" fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      {rings.map((i) => (
        <path
          key={i}
          d={`M${120 - i * 30} ${330 + i * 6} C ${220 - i * 20} ${120 - i * 26}, ${470 + i * 8} ${60 - i * 22}, ${640 + i * 26} ${210 - i * 10} S ${760 + i * 22} ${520 + i * 20}, ${520 + i * 10} ${560 + i * 24} S ${60 - i * 34} ${560 + i * 22}, ${120 - i * 30} ${330 + i * 6} Z`}
          stroke={stroke}
          strokeWidth="1"
          opacity={0.9 - i * 0.08}
        />
      ))}
      {rings.slice(0, 5).map((i) => (
        <ellipse key={`e${i}`} cx="560" cy="170" rx={26 + i * 22} ry={16 + i * 15} stroke={stroke} strokeWidth="1" opacity={0.7 - i * 0.1} transform="rotate(-18 560 170)" />
      ))}
    </svg>
  );
}
