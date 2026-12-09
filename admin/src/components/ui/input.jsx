import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef(({ className, type = 'text', ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      'flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors outline-none focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';
