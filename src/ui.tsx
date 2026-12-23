import React, { useId } from "react"
import { Badge, Button, Container, Heading, IconBadge, Label, Table, Text } from "@medusajs/ui"
import { BuildingStorefront, Plus } from "@medusajs/icons"
import { business } from "./data"

export function Brand({ subtitle = "Event studio" }: { subtitle?: string }) {
  return <div className="flex items-center gap-x-3"><IconBadge size="large"><BuildingStorefront /></IconBadge><div className="min-w-0"><Text size="small" weight="plus" leading="compact" className="truncate">{business.name}</Text><Text size="xsmall" leading="compact" className="text-ui-fg-subtle">{subtitle}</Text></div></div>
}

export function PageHeading({ title, description, action, onAction }: { title: string; description: string; action?: string; onAction?: () => void }) {
  return <div className="flex flex-wrap items-center justify-between gap-3"><div><Heading level="h1">{title}</Heading><Text size="small" className="text-ui-fg-subtle">{description}</Text></div>{action && <Button size="small" onClick={onAction}><Plus />{action}</Button>}</div>
}

/** A Medusa container split into divided rows: a titled header, then content. */
export function Section({ title, description, actions, children, className = "" }: { title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <Container className={`divide-y divide-ui-border-base overflow-hidden p-0 ${className}`}><div className="flex items-center justify-between gap-3 px-6 py-4"><div><Heading level="h2">{title}</Heading>{description && <Text size="small" className="text-ui-fg-subtle">{description}</Text>}</div><div className="shrink-0 whitespace-nowrap">{actions}</div></div>{children}</Container>
}

export function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return <Container className="px-6 py-4"><Text size="small" weight="plus" className="text-ui-fg-subtle">{label}</Text><p className="h1-core my-1 font-medium">{value}</p><Text size="xsmall" className="text-ui-fg-muted">{note}</Text></Container>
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
  return <div className="flex flex-col items-center gap-y-1 px-6 py-16 text-center"><Text size="small" weight="plus">{title}</Text><Text size="small" className="text-ui-fg-subtle">{hint}</Text></div>
}

/** Every row is already on screen, so this reports one page rather than inventing more. */
export function SinglePagePagination({ count }: { count: number }) {
  return <Table.Pagination count={count} pageSize={Math.max(count, 1)} pageIndex={0} pageCount={1} canPreviousPage={false} canNextPage={false} previousPage={() => {}} nextPage={() => {}} />
}
