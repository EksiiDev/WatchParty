import * as Primitive from '@radix-ui/react-dialog';
import { IconX } from '@tabler/icons-react';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';
import { Button } from './button';
import { floatingSurface } from './styles';

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;
export const DialogPortal = Primitive.Portal;

export function DialogOverlay({ className, ...props }: ComponentProps<typeof Primitive.Overlay>) {
  return <Primitive.Overlay className={cn('fixed inset-0 z-50 bg-black/60', className)} {...props} />;
}

type DialogContentProps = ComponentProps<typeof Primitive.Content> & {
  container?: ComponentProps<typeof DialogPortal>['container'];
  closeLabel?: string;
  showCloseButton?: boolean;
};

export function DialogContent({
  className, children, container, closeLabel = 'Kapat', showCloseButton = true, ...props
}: DialogContentProps) {
  return (
    <DialogPortal container={container}>
      <DialogOverlay />
      <Primitive.Content
        className={cn(
          floatingSurface,
          'fixed top-1/2 left-1/2 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-1/2 gap-4 overflow-y-auto bg-[#121417] p-5',
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogClose asChild>
            <Button className="absolute top-3 right-3" size="icon" variant="ghost" aria-label={closeLabel}>
              <IconX size={18} stroke={1.75} aria-hidden />
            </Button>
          </DialogClose>
        )}
      </Primitive.Content>
    </DialogPortal>
  );
}

export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('grid gap-1 pr-8', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-wrap justify-end gap-2', className)} {...props} />;
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof Primitive.Title>) {
  return <Primitive.Title className={cn('text-[16px] font-semibold', className)} {...props} />;
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof Primitive.Description>) {
  return <Primitive.Description className={cn('text-[13px] text-[#A2AAB6]', className)} {...props} />;
}
