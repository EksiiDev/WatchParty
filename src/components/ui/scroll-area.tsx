import * as Primitive from '@radix-ui/react-scroll-area';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';

export function ScrollArea({
  className, children, viewportClassName, ...props
}: ComponentProps<typeof Primitive.Root> & { viewportClassName?: string }) {
  return (
    <Primitive.Root className={cn('relative overflow-hidden', className)} {...props}>
      <Primitive.Viewport className={cn('size-full max-h-[inherit] rounded-[inherit]', viewportClassName)}>
        {children}
      </Primitive.Viewport>
      <ScrollBar />
      <Primitive.Corner />
    </Primitive.Root>
  );
}

export function ScrollBar({
  className, orientation = 'vertical', ...props
}: ComponentProps<typeof Primitive.Scrollbar>) {
  return (
    <Primitive.Scrollbar
      orientation={orientation}
      className={cn(
        'flex touch-none p-0.5 select-none',
        orientation === 'vertical' ? 'h-full w-2.5' : 'h-2.5 flex-col',
        className,
      )}
      {...props}
    >
      <Primitive.Thumb className="relative flex-1 rounded-full bg-[#363C47] hover:bg-[#7D8590]" />
    </Primitive.Scrollbar>
  );
}
