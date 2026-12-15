import * as Primitive from '@radix-ui/react-select';
import { IconCheck, IconChevronDown, IconChevronUp } from '@tabler/icons-react';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';
import { floatingSurface, focusRing } from './styles';

export const Select = Primitive.Root;
export const SelectGroup = Primitive.Group;
export const SelectValue = Primitive.Value;

export function SelectTrigger({ className, children, ...props }: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      className={cn(
        'inline-flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-[6px] border border-[#262A32] bg-[#191C21] px-2.5 text-[13px] font-medium text-[#F1F3F5] hover:bg-[#22262D] disabled:cursor-not-allowed disabled:opacity-50 data-placeholder:text-[#A2AAB6]',
        focusRing, className,
      )}
      {...props}
    >
      {children}
      <Primitive.Icon asChild>
        <IconChevronDown size={16} stroke={1.75} aria-hidden />
      </Primitive.Icon>
    </Primitive.Trigger>
  );
}

export function SelectContent({
  className, children, container, position = 'popper', sideOffset = 4, ...props
}: ComponentProps<typeof Primitive.Content> & {
  container?: ComponentProps<typeof Primitive.Portal>['container'];
}) {
  return (
    <Primitive.Portal container={container}>
      <Primitive.Content
        position={position}
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn(
          floatingSurface,
          'max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] overflow-hidden',
          className,
        )}
        {...props}
      >
        <Primitive.ScrollUpButton className="flex justify-center py-1">
          <IconChevronUp size={16} stroke={1.75} aria-hidden />
        </Primitive.ScrollUpButton>
        <Primitive.Viewport className="p-1">{children}</Primitive.Viewport>
        <Primitive.ScrollDownButton className="flex justify-center py-1">
          <IconChevronDown size={16} stroke={1.75} aria-hidden />
        </Primitive.ScrollDownButton>
      </Primitive.Content>
    </Primitive.Portal>
  );
}

export function SelectItem({ className, children, ...props }: ComponentProps<typeof Primitive.Item>) {
  return (
    <Primitive.Item
      className={cn(
        'relative flex min-h-8 cursor-pointer items-center rounded-[6px] py-1.5 pr-7 pl-2 outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-[#22262D]',
        className,
      )}
      {...props}
    >
      <Primitive.ItemText>{children}</Primitive.ItemText>
      <Primitive.ItemIndicator className="absolute right-1.5">
        <IconCheck size={16} stroke={1.75} aria-hidden />
      </Primitive.ItemIndicator>
    </Primitive.Item>
  );
}

export function SelectLabel({ className, ...props }: ComponentProps<typeof Primitive.Label>) {
  return <Primitive.Label className={cn('px-2 py-1 text-[12px] text-[#A2AAB6]', className)} {...props} />;
}

export function SelectSeparator({ className, ...props }: ComponentProps<typeof Primitive.Separator>) {
  return <Primitive.Separator className={cn('my-1 h-px bg-[#262A32]', className)} {...props} />;
}
