'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

// Server-render the complete list once. Each section marks its own overflow
// so a channel and its variants, or a plan and its heading, stay together.
export function ModelPreview({ children, count, limit, locale, kind }: {
  children: ReactNode; count: number; limit: number; locale: string;
  kind: 'channels' | 'plans' | 'benchmarks';
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  if (count <= limit) return children;
  const zh = locale === 'zh';
  const label = {
    channels: zh ? `查看全部 ${count} 个渠道的详细报价` : `Compare all ${count} channels`,
    plans: zh ? `查看全部 ${count} 个套餐` : `View all ${count} plans`,
    benchmarks: zh ? `查看全部 ${count} 项评测` : `View all ${count} benchmarks`,
  }[kind];
  return (
    <div className="min-w-0" data-model-preview={kind}>
      <div id={id} className={expanded ? undefined : '[&_[data-preview-extra]]:hidden'}>
        {children}
      </div>
      <button type="button" aria-expanded={expanded} aria-controls={id}
        onClick={() => setExpanded(value => !value)}
        className="mt-2 flex min-h-11 w-full cursor-pointer items-center justify-center gap-1 rounded-md border-t text-sm font-medium text-blue-600 hover:bg-muted dark:text-blue-400">
        {expanded ? (zh ? '收起' : 'Show fewer') : label}
        <ChevronDown aria-hidden="true" className={`size-4 ${expanded ? 'rotate-180' : ''}`} />
      </button>
    </div>
  );
}
