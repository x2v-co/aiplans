import { BarChart3, ExternalLink } from 'lucide-react';
import { benchmarkKey, benchmarkValue, sortBenchmarks, type ModelBenchmarkScore } from '@/lib/benchmarks';
import { ModelPreview } from './model-preview';

const previewSize = 4;

export default function ModelBenchmarkPanel({ scores, locale }: { scores: ModelBenchmarkScore[]; locale: string }) {
  const isZh = locale === 'zh';
  if (scores.length === 0) return null;

  return (
    <section className="mb-8" aria-labelledby="benchmark-heading">
      <h2 id="benchmark-heading" className="scroll-mt-20 flex items-center gap-2 text-2xl font-bold">
        <BarChart3 className="h-5 w-5 text-blue-600" />
        {isZh ? '模型性能评测' : 'Model performance benchmarks'}
      </h2>
      <p className="mb-3 mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        {isZh ? '每项分数来自原始评测，不同版本的结果不宜直接比较。'
          : 'Scores come from the original benchmarks. Results from different versions may not be comparable.'}
      </p>
      <ModelPreview kind="benchmarks" count={scores.length} limit={previewSize} locale={locale}>
        <table className="w-full table-fixed text-left text-sm" aria-labelledby="benchmark-heading">
          <thead className="text-xs text-zinc-500">
            <tr>
              <th className="py-2">{isZh ? '评测与指标' : 'Benchmark and metric'}</th>
              <th className="w-28 py-2 text-right">{isZh ? '得分' : 'Score'}</th>
            </tr>
          </thead>
          <tbody>
            {sortBenchmarks(scores).map((score, i) => (
              <tr key={benchmarkKey(score)} data-preview-extra={i >= previewSize || undefined} className="border-t">
                <th scope="row" className="py-2 pr-2 font-medium">
                  {score.official_url ? (
                    <a href={score.official_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-blue-600">
                      {score.benchmark_name}<ExternalLink className="size-3 shrink-0" />
                    </a>
                  ) : score.benchmark_name}
                  <span className="block text-xs font-normal text-zinc-500">
                    {[score.task_name, score.version_label, score.metric_name, score.release_date].filter(Boolean).join(' · ')}
                  </span>
                </th>
                <td className="text-right font-semibold tabular-nums">{benchmarkValue(score, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ModelPreview>
    </section>
  );
}
