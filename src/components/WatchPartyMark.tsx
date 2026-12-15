import type { ComponentProps } from 'react';
import { innerArc, outerArc, playPath } from '../lib/mark';

export function WatchPartyMark({ size = 32, ...props }: ComponentProps<'svg'> & { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      strokeLinecap="round"
      aria-hidden="true"
      {...props}
    >
      <rect x=".5" y=".5" width="31" height="31" rx="7" fill="#0B0C0E" stroke="#363C47" />
      <path d={playPath} fill="#F4F5F7" />
      <path d={innerArc} stroke="#E5484D" strokeWidth="1.8" />
      <path d={outerArc} stroke="#9BA3AF" strokeWidth="1.6" />
    </svg>
  );
}
