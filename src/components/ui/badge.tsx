import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-[4px] bg-[#191C21] px-1.5 font-mono text-[11px] leading-[18px] font-medium whitespace-nowrap tabular-nums',
  {
    variants: {
      variant: {
        neutral: 'text-[#A2AAB6]',
        live: 'bg-[#E5484D] font-semibold text-[#0B0C0E]',
        ok: 'text-[#2EA043]',
        warn: 'text-[#D29922]',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

export function Badge({
  className, variant, ...props
}: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
