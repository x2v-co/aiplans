'use client';

import { Fragment, useState, type ReactNode } from 'react';
import { expandVideoRows, type VideoQuote, type VideoSort } from '@/lib/video-output-sort';

type Row = { id: string; quote: VideoQuote | null; content: ReactNode; variants?: { quote: VideoQuote; content: ReactNode }[] };

export function VideoCatalogSort({ locale, header, rows }: {
  locale: string; header: ReactNode; rows: Row[];
}) {
  const zh = locale === 'zh';
  const [sort, setSort] = useState<VideoSort>('default');
  const sorted = expandVideoRows(rows, sort);
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-sm">
      <label htmlFor="video-output-sort" className="font-medium">
        {zh ? '每百万视频输出 token 单价' : 'Price per 1M video output tokens'}
      </label>
      <select id="video-output-sort" value={sort} onChange={e => setSort(e.target.value as VideoSort)}
        className="min-h-10 rounded-lg border bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-blue-500">
        <option value="default">{zh ? '默认顺序' : 'Default order'}</option>
        <option value="asc">{zh ? '价格从低到高' : 'Price: low to high'}</option>
        <option value="desc">{zh ? '价格从高到低' : 'Price: high to low'}</option>
      </select>
      {sort !== 'default' && <p className="w-full text-xs text-zinc-500 dark:text-zinc-400">
        {zh ? '同币种内按区间起价排序，其他计费方式和缺价模型列在最后。'
          : 'Sorted by starting price within each currency. Other units and missing prices appear last.'}
      </p>}
    </div>
    {header}
    {sorted.map(({ id, quote, content }, i) => (
      <Fragment key={id}>
        {sort !== 'default' && (i === 0 || quote?.currency !== sorted[i - 1].quote?.currency) &&
          <div className="border-b bg-zinc-50 px-4 py-2 text-xs font-semibold dark:bg-zinc-900">
            {quote?.currency ?? (zh ? '其他计费方式或暂无可比价格' : 'Other units or unavailable prices')}
          </div>}
        {content}
      </Fragment>
    ))}
  </>;
}
