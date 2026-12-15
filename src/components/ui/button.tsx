import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';
import { focusRing } from './styles';

export const buttonVariants = cva(
  cn(
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] border border-transparent text-[13px] leading-none font-medium whitespace-nowrap select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
    focusRing,
  ),
  {
    variants: {
      variant: {
        default: 'bg-[#F1F3F5] text-[#0B0C0E] hover:bg-white',
        live: 'bg-[#E5484D] font-semibold text-[#0B0C0E] hover:bg-[#DC3B42]',
        secondary: 'border-[#262A32] bg-[#191C21] text-[#F1F3F5] hover:bg-[#22262D]',
        ghost: 'text-[#A2AAB6] hover:bg-[#22262D] hover:text-[#F1F3F5]',
        outline: 'border-[#363C47] text-[#F1F3F5] hover:bg-[#22262D]',
        destructive: 'border-[#363C47] text-[#D29922] hover:bg-[#22262D]',
      },
      size: {
        sm: 'h-7 px-2.5 text-[12px]',
        default: 'h-8 px-3',
        icon: 'size-8',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ asChild, className, variant, size, type, ...props }: ButtonProps) {
  const Component = asChild ? Slot : 'button';
  return (
    <Component
      type={asChild ? type : type ?? 'button'}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
