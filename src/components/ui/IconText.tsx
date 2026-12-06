import { Fragment } from 'react';
import { LegacyIcon, ResourceIcon, RestorationIcon, TriangleMark } from './icons';
import type { PileKey } from '../../game/types/resources';

const RES: Record<string, PileKey> = { M: 'materials', K: 'knowledge', C: 'credits', E: 'energy' };

/**
 * Renders rule text with icons in place of resource words: "2M" → 2▣, "TF" → Fracture icon,
 * "LP" → Legacy icon, "TR" → Restoration icon. The plain text stays as the accessible label.
 */
export function IconText({ text, size = 11 }: { text: string; size?: number }) {
  const parts = text.split(/(\d+(?:M|K|C|E)\b|\bTF\b|\bLP\b|\bTR\b|▲|▼)/);
  return (
    <span aria-label={plainText(text)}>
      {parts.map((p, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>;
        if (p === '▲' || p === '▼') return <TriangleMark key={i} up={p === '▲'} size={size - 1} className="mr-px inline-block align-[-1px]" aria-label={p === '▲' ? 'gain' : 'pay'} />;
        if (p === 'TF') return <ResourceIcon key={i} kind="tf" size={size} className="inline-block align-[-2px]" aria-label="TF" />;
        if (p === 'TR') return <RestorationIcon key={i} size={size + 1} className="inline-block align-[-2px]" aria-label="TR" />;
        if (p === 'LP') return <LegacyIcon key={i} size={size + 1} className="inline-block align-[-2px]" aria-label="LP" />;
        const n = p.slice(0, -1);
        const kind = RES[p.slice(-1)]!;
        return (
          <span key={i} className="inline-flex items-center gap-px font-mono">
            {n}
            <ResourceIcon kind={kind} size={size} />
          </span>
        );
      })}
    </span>
  );
}

/** Card text without the arrow marks (tooltips, screen readers): ▲ gain → "+", ▼ pay → "−". */
export const plainText = (text: string): string => text.replace(/▲/g, '+').replace(/▼/g, '−');

/** "7 LP" as number + Legacy icon. */
export function Lp({ value, size = 12, className = '' }: { value: number | string; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-0.5 font-mono ${className}`} title="Legacy Points" aria-label={`${value} LP`}>
      {value}
      <LegacyIcon size={size} />
    </span>
  );
}

/** Temporal Fractures as number + Fracture icon. */
export function Tf({ value, size = 12, className = '' }: { value: number | string; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-0.5 font-mono ${className}`} title="Temporal Fractures" aria-label={`${value} TF`}>
      {value}
      <ResourceIcon kind="tf" size={size} />
    </span>
  );
}
