import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import { useLabels } from '../labels';
import { usePlayerStore } from '../store/player-store';

const latency = '#E5484D';
const buffer = '#2EA043';
const height = 140;
const axis = {
  stroke: '#A2AAB6', font: '12px "IBM Plex Mono", monospace',
  ticks: { show: false }, grid: { stroke: '#262A32', width: 1 },
};

export function TelemetryChart() {
  const text = useLabels();
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<uPlot | null>(null);
  const series = usePlayerStore((s) => s.telemetrySeries);
  const ready = series.timestamps.length >= 2;

  useEffect(() => {
    const element = container.current;
    if (!element || !ready) return;
    const plot = new uPlot({
      width: element.clientWidth, height, padding: [8, 15, 0, 0],
      legend: { show: false }, cursor: { show: false },
      series: [
        {},
        { stroke: latency, width: 1.75, points: { show: false } },
        { stroke: buffer, width: 1.75, points: { show: false } },
      ],
      scales: {
        x: { time: false, range: (_, _min, max) => [max - 30, max] },
        y: { range: (_, _min, max) => [0, Math.max(1, Math.ceil(max * 1.12))] },
      },
      axes: [
        {
          ...axis, size: 25, gap: 7,
          splits: (_, _axis, _min, max) => [max - 30, max - 20, max - 10, max],
          values: () => ['-30 s', '-20 s', '-10 s', '0 s'],
        },
        { ...axis, size: 34, gap: 6, space: 28 },
      ],
    }, undefined, element);
    chart.current = plot;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry?.contentRect.width ?? 0);
      if (width > 0 && width !== plot.width) plot.setSize({ width, height });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      plot.destroy();
      chart.current = null;
    };
  }, [ready]);

  useEffect(() => {
    chart.current?.setData([series.timestamps, series.latencies, series.buffers]);
  }, [series]);

  return (
    <figure aria-label={text.chart} className="text-[12px] text-[#A2AAB6]">
      <div className="relative h-[140px]">
        <div ref={container} className="absolute inset-0" aria-hidden />
        {!ready && <p className="grid h-full place-items-center">{text.noSamples}</p>}
      </div>
      <figcaption className="mt-1 flex flex-wrap gap-x-4">
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#E5484D]" />{text.latency} (s)</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#2EA043]" />{text.buffer} (s)</span>
      </figcaption>
    </figure>
  );
}
