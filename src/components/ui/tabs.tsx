import * as Primitive from '@radix-ui/react-tabs';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';
import { focusRing } from './styles';

export const Tabs = Primitive.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof Primitive.List>) {
  return (
    <Primitive.List
      className={cn(
        'inline-flex items-center gap-0.5 rounded-[6px] bg-[#0B0C0E] p-0.5 data-[orientation=vertical]:flex-col',
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      className={cn(
        'inline-flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] px-2.5 text-[12px] font-medium whitespace-nowrap text-[#A2AAB6] hover:text-[#F1F3F5] disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-[#191C21] data-[state=active]:text-[#F1F3F5]',
        focusRing, className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Content className={cn('min-w-0', focusRing, className)} {...props} />;
}
