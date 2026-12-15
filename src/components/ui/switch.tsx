import * as Primitive from '@radix-ui/react-switch';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';
import { focusRing } from './styles';

export function Switch({ className, ...props }: ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root
      className={cn(
        'inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full bg-[#363C47] p-[3px] data-[state=checked]:bg-[#F1F3F5] disabled:cursor-not-allowed disabled:opacity-50',
        focusRing, className,
      )}
      {...props}
    >
      <Primitive.Thumb className="size-3.5 rounded-full bg-[#A2AAB6] motion-safe:transition-transform data-[state=checked]:translate-x-4 data-[state=checked]:bg-[#0B0C0E]" />
    </Primitive.Root>
  );
}
