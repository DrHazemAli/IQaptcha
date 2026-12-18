'use client';

import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconCopy } from './icons';

export function CodeBlock({ title, code, className = '' }: { title: string; code: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const copy = async (): Promise<void> => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(code);
      ok = true;
    } catch {
      // Fallback for non-secure contexts / older browsers.
      try {
        const area = document.createElement('textarea');
        area.value = code;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        ok = document.execCommand('copy');
        area.remove();
      } catch {
        ok = false;
      }
    }
    if (!ok) return;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`flex flex-col overflow-hidden rounded-[22px] border border-cream/10 bg-ink text-cream shadow-[0_30px_54px_-36px_rgba(23,26,31,.7)] ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-cream/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex flex-none gap-1.5" aria-hidden="true">
            <i className="h-2 w-2 rounded-full bg-accent/80" />
            <i className="h-2 w-2 rounded-full bg-gold/70" />
            <i className="h-2 w-2 rounded-full bg-teal/80" />
          </span>
          <span className="truncate font-mono text-[10.5px] font-medium uppercase tracking-[0.13em] text-cream/50">{title}</span>
        </div>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex flex-none items-center gap-1.5 rounded-full border border-cream/15 px-2.5 py-1 font-mono text-[10px] text-cream/65 transition-colors hover:border-cream/35 hover:text-cream"
          aria-label={`Copy ${title} code`}
        >
          {copied ? <IconCheck className="h-3 w-3 text-mint" /> : <IconCopy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="m-0 flex-1 whitespace-pre-wrap p-4 font-mono text-[11.5px] leading-[1.72] text-cream/80 [overflow-wrap:anywhere]">
        <code>{code}</code>
      </pre>
    </div>
  );
}
