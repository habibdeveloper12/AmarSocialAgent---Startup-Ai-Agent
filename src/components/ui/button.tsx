import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/utils'

// Text on orange/amber/blue fills is always #393939 (brand accessibility rule).
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-sm font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 disabled:saturate-50 active:scale-[0.98] [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-soft hover:bg-secondary',
        gradient: 'bg-brand-gradient text-dark shadow-soft hover:brightness-105',
        secondary: 'bg-secondary text-secondary-foreground hover:brightness-105',
        accent: 'bg-accent text-accent-foreground hover:brightness-105',
        outline: 'border border-border bg-surface text-foreground hover:bg-muted hover:border-muted-foreground/40',
        ghost: 'text-foreground hover:bg-muted',
        soft: 'bg-primary-soft text-foreground hover:bg-primary/20',
        destructive: 'bg-danger text-white hover:brightness-110',
        link: 'text-[#2b6cb0] dark:text-accent underline-offset-4 hover:underline px-0 h-auto',
      },
      size: {
        default: 'h-10 px-4',
        sm: 'h-8 px-3 text-[13px] rounded-lg',
        lg: 'h-11 px-6 text-[15px]',
        icon: 'size-9',
        'icon-sm': 'size-8 rounded-lg',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
  loading?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, loading, children, disabled, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} {...props}>
      {asChild ? children : (
        <>
          {loading && <Loader2 className="animate-spin" />}
          {children}
        </>
      )}
    </Comp>
  )
})
Button.displayName = 'Button'
