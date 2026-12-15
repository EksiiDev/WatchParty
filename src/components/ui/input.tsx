import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';
import { field } from './styles';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(field, 'h-9', className)} {...props} />;
}
