import * as React from "react"

import { cn } from "@/lib/utils"

function Label({ className, children, ...props }: React.ComponentProps<"label">) {
  return (
    <label data-slot="label" className={cn("text-sm font-medium", className)} {...props}>
      {children}
    </label>
  )
}

export { Label }
