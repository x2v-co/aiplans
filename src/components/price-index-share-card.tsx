'use client';

import { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Image as ImageIcon, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Locale } from '@/lib/seo';

export interface PriceIndexShareCardProps {
  locale: Locale;
  markdownSummary: string;
  tweetIntentUrl: string;
  ogImagePath: string;
}

/**
 * Restrained "Share & Cite" panel for the monthly AI API Price Index report.
 * Pure client interaction (clipboard copy + links); never reads process.env.
 */
export function PriceIndexShareCard({
  locale,
  markdownSummary,
  tweetIntentUrl,
  ogImagePath,
}: PriceIndexShareCardProps) {
  const isZh = locale === 'zh';
  const [copied, setCopied] = useState(false);

  async function handleCopyMarkdown() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(markdownSummary);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = markdownSummary;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      className="border-t py-8"
      aria-labelledby="share-cite-price-index"
    >
      <div className="rounded-xl border bg-white p-5 sm:p-6 dark:bg-zinc-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <h2
              id="share-cite-price-index"
              className="flex items-center gap-2 text-lg font-semibold text-zinc-900 dark:text-zinc-100"
            >
              <Share2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
              {isZh ? '分享与引用本月价格指数' : 'Share & cite this price index'}
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              {isZh
                ? '适合直接粘贴到 V2EX、GitHub、技术博客或 Newsletter，附带 aiplans.dev 实时来源链接与 1200×630 分享卡片图。'
                : 'Copy a source-attributed Markdown summary for GitHub, blogs, or newsletters, download the 1200×630 share card, or post a summary to X.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleCopyMarkdown}
              className="gap-1.5"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{isZh ? '已复制 Markdown 摘要' : 'Markdown copied'}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>{isZh ? '复制 Markdown 摘要' : 'Copy Markdown summary'}</span>
                </>
              )}
            </Button>

            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <a href={ogImagePath} target="_blank" rel="noopener noreferrer">
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                <span>{isZh ? '预览 1200×630 分享图' : 'Preview 1200×630 card'}</span>
              </a>
            </Button>

            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <a
                href={ogImagePath}
                download={`aiplans-api-price-index-${locale}.png`}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{isZh ? '下载分享图' : 'Download PNG'}</span>
              </a>
            </Button>

            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <a
                href={tweetIntentUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{isZh ? '分享到 X' : 'Share on X'}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </Button>
          </div>
        </div>

        <details className="mt-4">
          <summary className="cursor-pointer text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
            {isZh ? '查看将要复制的 Markdown 引用文本' : 'Preview Markdown citation snippet'}
          </summary>
          <pre className="mt-2.5 overflow-x-auto rounded-md border bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
            <code>{markdownSummary}</code>
          </pre>
        </details>
      </div>
    </section>
  );
}
