import React, { useId } from "react"
import { Badge, Button, Container, Heading, IconBadge, Label, Text, clx } from "@medusajs/ui"
import { BuildingStorefront, Plus } from "@medusajs/icons"
import { business } from "./data"

/**
 * The app's spacing scale. Use these for layout instead of picking new numbers, so edges line up everywhere.
 * It is deliberately compact. Every edge is 16px in. Small gaps inside a component are 0.5 (title and description),
 * 1.5 (label and input), 2 (icon and text, buttons) or 3 (side by side).
 */
export const space = {
  /** Left and right edge of pages, bars, cards, drawers and dialogs. */
  gutter: "px-4",
  /** One row of a card. */
  row: "px-4 py-3",
  /** A roomy standalone card on customer pages. */
  panel: "p-4 sm:p-5",
  /** Between cards on a page. */
  cards: "gap-3",
  /** Between form fields. */
  fields: "gap-x-3 gap-y-4",
  /** Height of the top bar, and of the sidebar header beside it. */
  bar: "h-12",
  /** For Drawer.Content: Medusa fixes its drawer header at 24px, so bring it in to the same edge. */
  drawer: "[&_div:has(>div>kbd)]:!px-4 [&_div:has(>div>kbd)]:!py-3",
}

export function Brand({ subtitle = "Event studio" }: { subtitle?: string }) {
  return <div className="flex items-center gap-x-2"><IconBadge><BuildingStorefront /></IconBadge><div className="min-w-0"><Text size="small" weight="plus" leading="compact" className="truncate">{business.name}</Text><Text size="xsmall" leading="compact" className="text-ui-fg-subtle">{subtitle}</Text></div></div>
}

export function Title({ level = "h1", title, children, className }: { level?: "h1" | "h2"; title: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return <div className={clx("flex min-w-0 flex-col gap-y-0.5", className)}><Heading level={level}>{title}</Heading>{children && <Text size="small" className="text-pretty text-ui-fg-subtle">{children}</Text>}</div>
}

export function PageHeading({ title, description, action, onAction }: { title: string; description: string; action?: string; onAction?: () => void }) {
  return <div className="flex flex-wrap items-center justify-between gap-3"><Title title={title}>{description}</Title>{action && <Button size="small" onClick={onAction}><Plus />{action}</Button>}</div>
}

/** A Medusa container split into divided rows: a titled header, then content. */
export function Section({ title, description, actions, children, className }: { title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <Container className={clx("divide-y divide-ui-border-base overflow-hidden p-0", className)}><div className={clx("flex items-center justify-between gap-3", space.row)}><Title level="h2" title={title}>{description}</Title>{actions && <div className="shrink-0 whitespace-nowrap">{actions}</div>}</div>{children}</Container>
}

export function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return <Container className={clx("flex flex-col gap-y-0.5", space.row)}><Text size="small" weight="plus" className="text-ui-fg-subtle">{label}</Text><p className="h1-core font-medium">{value}</p><Text size="xsmall" className="text-ui-fg-muted">{note}</Text></Container>
}

export function Status({ value }: { value: string }) {
  const color = value === "Accepted" || value === "Active" ? "green" : value === "New request" || value === "Revision requested" ? "orange" : value === "Under review" ? "blue" : value === "Quotation sent" || value === "Sent" ? "purple" : value === "Rejected" || value === "Cancelled" ? "red" : "grey"
  return <Badge size="2xsmall" color={color} className="shrink-0 whitespace-nowrap">{value}</Badge>
}

export function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId()
  return <div className="flex flex-col gap-y-1.5"><Label htmlFor={id} size="small" weight="plus">{label}</Label>{children(id)}</div>
}

export function EmptyState({ title, hint }: { title: string; hint: string }) {
  return <div className="flex flex-col items-center gap-y-1 px-4 py-10 text-center"><Text size="small" weight="plus">{title}</Text><Text size="small" className="text-ui-fg-subtle">{hint}</Text></div>
}

/** Lets a wide table scroll sideways, with compact rows and its outer columns on the card's gutter. */
export function TableScroll({ children }: { children: React.ReactNode }) {
  return <div className="relative overflow-x-auto [&_:is(td,th)]:!h-10 [&_:is(td,th)]:!pr-4 [&_:is(td,th):first-child]:!pl-4">{children}</div>
}

/** Every row is already on screen, so this gives a count rather than page buttons that do nothing. */
export function ResultCount({ count }: { count: number }) {
  return <Text size="small" className={clx("text-ui-fg-subtle", space.row)}>{count} {count === 1 ? "result" : "results"}</Text>
}
