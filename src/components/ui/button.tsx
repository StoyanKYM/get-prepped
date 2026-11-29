import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/**
 * shadcn/ui Button, adapted to the "glass on wallpaper" design system. Every button is a pill.
 *  - primary:   solid sky fill, white text, sky glow
 *  - secondary: glass (translucent white + white edge), steps up a level and lifts on hover
 *  - ghost:     transparent, a subtle glass fill on hover
 * Press: scale 0.97. Focus: 3px sky ring.
 */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium no-underline ' +
    'transition-[background-color,color,box-shadow,transform] duration-200 ease-(--ease-out) ' +
    'active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 ' +
    'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
    '[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-white shadow-[var(--glow-sky)] hover:-translate-y-px hover:bg-primary-hover hover:text-white',
        secondary:
          'border border-white/80 bg-white/60 text-text shadow-[var(--glass-highlight),var(--shadow-rest)] ' +
          'hover:-translate-y-px hover:bg-white/85 hover:text-text hover:shadow-[var(--glass-highlight),var(--shadow-hover)] active:bg-sky-50',
        ghost: 'text-text hover:bg-white/55 hover:text-text active:bg-sky-50',
      },
      size: {
        sm: 'h-8 px-3 text-sm',
        md: 'h-10 px-4 text-[15px]',
        lg: 'h-11 px-6 text-base',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Render the child element (e.g. <a>) with button styles instead of a <button>. */
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
