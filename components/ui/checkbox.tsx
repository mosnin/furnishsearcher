"use client";
import * as React from "react";
import { Checkbox as Base } from "@base-ui/react/checkbox";
import { Check, Minus } from "@/components/icons";
import { cn } from "@/lib/utils";
type Props = Omit<
  React.ComponentPropsWithoutRef<typeof Base.Root>,
  "checked" | "defaultChecked" | "onCheckedChange"
> & {
  checked?: boolean | "indeterminate";
  defaultChecked?: boolean | "indeterminate";
  onCheckedChange?: (value: boolean | "indeterminate") => void;
};
const Checkbox = React.forwardRef<HTMLElement, Props>(
  ({ className, checked, defaultChecked, onCheckedChange, ...props }, ref) => {
    const [defaultMixed, setDefaultMixed] = React.useState(
      defaultChecked === "indeterminate",
    );
    const mixed =
      checked === undefined ? defaultMixed : checked === "indeterminate";
    return (
      <Base.Root
        ref={ref}
        className={cn("ds-checkbox t-check peer", className)}
        checked={checked === "indeterminate" ? false : checked}
        defaultChecked={
          defaultChecked === "indeterminate" ? false : defaultChecked
        }
        indeterminate={mixed}
        onCheckedChange={(value) => {
          setDefaultMixed(false);
          onCheckedChange?.(value);
        }}
        {...props}
      >
        <Base.Indicator>
          {mixed ? (
            <Minus size={12} />
          ) : (
            <Check size={12} aria-hidden />
          )}
        </Base.Indicator>
      </Base.Root>
    );
  },
);
Checkbox.displayName = "Checkbox";
export { Checkbox };
