'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export default function PricingChannelTable({ locale, usageMode, children, extraRows, count }: {
  locale: string;
  usageMode: boolean;
  children: ReactNode;
  extraRows: ReactNode[];
  count: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const rowsId = useId();
  const isZh = locale === 'zh';
  return (
    <>
      <div className="min-w-0 w-full max-w-full overflow-x-auto">
        <table className={`w-full ${usageMode ? 'min-w-[36rem]' : 'min-w-[52rem]'} text-left text-sm [overflow-wrap:normal]`}>
          {children}
          {extraRows.length > 0 && <tbody id={rowsId} hidden={!expanded} className="border-t">{extraRows}</tbody>}
        </table>
      </div>
      {extraRows.length > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={rowsId}
          onClick={() => setExpanded(value => !value)}
          className="mt-2 flex min-h-11 w-full cursor-pointer items-center justify-center gap-1 rounded-md border-t text-sm font-medium text-blue-600 hover:bg-muted dark:text-blue-400"
        >
          {expanded
            ? (isZh ? '收起渠道' : 'Show fewer channels')
            : (isZh ? `查看全部 ${count} 个渠道` : `View all ${count} channels`)}
          <ChevronDown aria-hidden="true" className={`size-4 ${expanded ? 'rotate-180' : ''}`} />
        </button>
      )}
    </>
  );
}
