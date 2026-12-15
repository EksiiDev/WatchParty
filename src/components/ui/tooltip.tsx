import * as Primitive from '@radix-ui/react-tooltip';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';
import { floatingSurface } from './styles';

export const TooltipProvider = Primitive.Provider;
export const Tooltip = Primitive.Root;
export const TooltipTrigger = Primitive.Trigger;

export function TooltipContent({
  className, container, sideOffset = 6, ...props
}: ComponentProps<typeof Primitive.Content> & {
  container?: ComponentProps<typeof Primitive.Portal>['container'];
}) {
  return (
    <Primitive.Portal container={container}>
      <Primitive.Content
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn(floatingSurface, 'max-w-64 px-2.5 py-1.5 text-[12px] font-medium', className)}
        {...props}
      />
    </Primitive.Portal>
  );
}
