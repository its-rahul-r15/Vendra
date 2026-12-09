import * as React from 'react';
import { Slot } from 'radix-ui';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-150 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#0d9488]/40 active:scale-[0.99]',
  {
    variants: {
      variant: {
        default: 'bg-[#044e4a] text-white shadow-xs hover:bg-[#06635e]',
        primary: 'bg-[#044e4a] text-white shadow-xs hover:bg-[#06635e]',
        secondary: 'bg-[#e7f6f1] text-[#044e4a] hover:bg-[#d5efe7]',
        outline: 'border border-[#d5e3de] bg-white text-slate-700 hover:bg-[#f4fbf8] hover:text-slate-900',
        ghost: 'text-slate-600 hover:bg-[#eefaf6] hover:text-slate-900',
        destructive: 'bg-rose-600 text-white shadow-xs hover:bg-rose-700',
        softDestructive: 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-lg px-3 text-xs',
        lg: 'h-11 rounded-xl px-5 text-sm',
        icon: 'size-9 rounded-xl',
        iconSm: 'size-8 rounded-lg',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export const Button = React.forwardRef(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot.Root : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { buttonVariants };
