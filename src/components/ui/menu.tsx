"use client";

import { ContextMenu as CM, DropdownMenu as DM } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";

const contentClass =
  "z-50 min-w-[200px] overflow-hidden rounded-lg border border-border-strong bg-elevated p-1 text-sm shadow-popover data-[state=open]:animate-scale-in";
const itemClass =
  "relative flex h-8 cursor-default items-center gap-2.5 rounded-md px-2 text-foreground outline-none select-none data-[disabled]:opacity-50 data-[highlighted]:bg-active [&_svg]:size-4 [&_svg]:text-muted data-[variant=danger]:text-danger data-[variant=danger]:[&_svg]:text-danger";

type Variant = { variant?: "default" | "danger" };

export const DropdownMenu = DM.Root;
export const DropdownMenuTrigger = DM.Trigger;

export function DropdownMenuContent({
  className,
  sideOffset = 6,
  ...props
}: ComponentProps<typeof DM.Content>) {
  return (
    <DM.Portal>
      <DM.Content sideOffset={sideOffset} className={cn(contentClass, className)} {...props} />
    </DM.Portal>
  );
}

export function DropdownMenuItem({
  className,
  variant = "default",
  ...props
}: ComponentProps<typeof DM.Item> & Variant) {
  return <DM.Item data-variant={variant} className={cn(itemClass, className)} {...props} />;
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof DM.Label>) {
  return <DM.Label className={cn("px-2 py-1.5 text-xs text-subtle", className)} {...props} />;
}

export function DropdownMenuSeparator() {
  return <DM.Separator className="my-1 h-px bg-border" />;
}

export const ContextMenu = CM.Root;
export const ContextMenuTrigger = CM.Trigger;

export function ContextMenuContent({ className, ...props }: ComponentProps<typeof CM.Content>) {
  return (
    <CM.Portal>
      <CM.Content className={cn(contentClass, className)} {...props} />
    </CM.Portal>
  );
}

export function ContextMenuItem({
  className,
  variant = "default",
  ...props
}: ComponentProps<typeof CM.Item> & Variant) {
  return <CM.Item data-variant={variant} className={cn(itemClass, className)} {...props} />;
}

export function ContextMenuSeparator() {
  return <CM.Separator className="my-1 h-px bg-border" />;
}
