import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';
import { field } from './styles';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(field, 'block min-h-16 resize-y py-2', className)} {...props} />;
}
