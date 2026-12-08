import { forwardRef, type InputHTMLAttributes, type LabelHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn('min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base text-ink placeholder:text-muted/70 focus-visible:border-navy', className)} {...props} />
));
Input.displayName = 'Input';

export const Label = ({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) => (
  <label className={cn('mb-1 block text-sm font-semibold text-navy', className)} {...props} />
);
