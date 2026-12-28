import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils.ts";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[background-color,border-color,box-shadow,color,transform] duration-200 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // The main action, in the woven art direction: a key that goes down when pressed.
        default:
          "bg-primary font-semibold text-primary-foreground shadow-[0_4px_0_var(--press)] transition-[transform,box-shadow] duration-100 hover:bg-primary-hover active:translate-y-1 active:scale-100 active:shadow-none motion-reduce:active:translate-y-0",
        /** Money in, and money moved: the same key, in their own colours. */
        income:
          "border-2 border-income-edge bg-positive-wash font-semibold text-positive shadow-[0_4px_0_var(--income-edge)] transition-[transform,box-shadow] duration-100 active:translate-y-1 active:scale-100 active:shadow-none motion-reduce:active:translate-y-0",
        transfer:
          "border-2 border-transfer-edge bg-transfer font-semibold text-transfer-foreground shadow-[0_4px_0_var(--transfer-edge)] transition-[transform,box-shadow] duration-100 active:translate-y-1 active:scale-100 active:shadow-none motion-reduce:active:translate-y-0",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "border border-input bg-card hover:border-primary/35 hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-ocean-wash",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        /** On the deep blue ground of a page head. */
        onStage: "text-white hover:bg-white/15",
        link: "text-ocean-primary underline-offset-4 hover:underline",
      },
      size: {
        // Every size is at least 44 px tall, the size a thumb needs (Apple HIG 44 pt, WCAG 2.5.5);
        // "sm" is narrower and quieter, not shorter.
        default: "h-11 px-4 py-2",
        sm: "h-11 px-3",
        lg: "h-12 px-8 text-base",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button };
