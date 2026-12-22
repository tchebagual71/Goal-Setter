/** Small shared pieces of the Seasons panel. OWNER: seasons. */
import type { ReactNode } from 'react';
import type { TaskCategory } from '../../core/types';

export const CATEGORY_NAMES: Record<TaskCategory, string> = {
  home: 'Home',
  work: 'Work',
  health: 'Health',
  learning: 'Learning',
  social: 'Social',
  errands: 'Errands',
  creative: 'Creative',
  'self-care': 'Self-care',
  other: 'Other'
};

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Festival token: a little pennant on a coin. */
export function TokenIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="9" fill="#d9694f" />
      <circle cx="10" cy="10" r="6.8" fill="#ffe9b8" />
      <path d="M7.4 5.6v9" stroke="#8a4a35" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M8 6l5.4 2.3L8 10.8z" fill="#d9694f" stroke="#d9694f" strokeWidth="0.8" strokeLinejoin="round" />
    </svg>
  );
}

export function PennantIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 5c6 3.4 13 3.4 19 0" />
      <path d="M4.5 6.2l2 6.3 3-5M9.8 7.5L12 14l2.4-6.5M14.6 7.5l3 5 2-6.3" fill="currentColor" fillOpacity="0.25" />
    </svg>
  );
}

export function NewsIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2h-1" />
      <path d="M7.5 9h6M7.5 12.5h6M7.5 15.8h3.5" />
    </svg>
  );
}

export function PackIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 10.5a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4V20H6z" />
      <path d="M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5M9 14h6v6H9z" />
    </svg>
  );
}

export function Check({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8.5l3.3 3.3L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Bar({ value, max, label, color }: { value: number; max: number; label: string; color?: string }) {
  return (
    <span className="sn-bar" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <span style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%`, background: color }} />
    </span>
  );
}

export function Section({ title, extra, children, testId }: { title: string; extra?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <section className="sn-section" data-testid={testId}>
      <div className="sn-section__head">
        <h3>{title}</h3>
        {extra}
      </div>
      {children}
    </section>
  );
}
