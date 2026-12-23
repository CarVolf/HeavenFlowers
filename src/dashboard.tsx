import React, { useState } from "react"
import { Avatar, Badge, Button, Divider, Drawer, DropdownMenu, IconButton, Input, Table, Tabs, Text, clx, usePrompt } from "@medusajs/ui"
import { ArrowRightOnRectangle, ArrowUpRightMini, BarsThree, BellAlert, CogSixTooth, EllipsisHorizontal, Eye, EyeSlash, House, ChatBubbleLeftRight, PencilSquare, QuestionMarkCircle, ReceiptPercent, ShoppingBag, Swatch, Tag, Trash } from "@medusajs/icons"
import { business, day, eventDay, money, priceLabel, type Category, type DashboardData, type Product, type Quote, type Request, type Section as SectionName } from "./data"
import { Brand, EmptyState, PageHeading, ResultCount, Section, Stat, Status, TableScroll, space } from "./ui"

const navItems = [
  { name: "Overview", icon: House }, { name: "Requests", icon: ChatBubbleLeftRight }, { name: "Products", icon: ShoppingBag },
  { name: "Categories", icon: Tag }, { name: "Quotations", icon: ReceiptPercent },
] as const

const navItemStyle = "txt-compact-small-plus flex w-full items-center gap-x-2 rounded-md px-2 py-1.5 text-ui-fg-subtle outline-hidden transition-fg hover:bg-ui-bg-subtle-hover focus-visible:shadow-borders-focus"

type ShellProps = { section: SectionName; onNavigate: (section: SectionName) => void; notify: (message: string) => void; username: string; onSignOut: () => void; onShare: () => void; newRequests: number }

function Navigation({ section, onNavigate, notify, username, onSignOut, onShare, newRequests }: ShellProps) {
  return <div className="flex flex-1 flex-col">
    <nav className="flex flex-col gap-y-0.5 p-2" aria-label="Workspace">{navItems.map(({ name, icon: Icon }) => <button key={name} type="button" aria-current={section === name ? "page" : undefined} className={clx(navItemStyle, section === name && "bg-ui-bg-base text-ui-fg-base shadow-elevation-card-rest hover:bg-ui-bg-base")} onClick={() => onNavigate(name)}><Icon /><span>{name}</span>{name === "Requests" && newRequests > 0 && <Badge size="2xsmall" className="ml-auto">{newRequests}</Badge>}</button>)}</nav>
    <div className="mt-auto flex flex-col gap-y-0.5 p-2">
      <button type="button" className={navItemStyle} onClick={() => notify("Settings are coming soon")}><CogSixTooth />Settings</button>
      <button type="button" className={navItemStyle} onClick={() => notify("Help is coming soon")}><QuestionMarkCircle />Help & support</button>
      <Button size="small" variant="secondary" className="mt-2 w-full" onClick={onShare}>Share catalog</Button>
      <Button asChild size="small" variant="transparent" className="mb-1 w-full"><a href="/catalog" target="_blank" rel="noreferrer">View customer catalog<ArrowUpRightMini /></a></Button>
      <Divider variant="dashed" />
      <div className="flex items-center gap-x-2 px-2 py-1.5"><Avatar size="small" fallback={username[0].toUpperCase()} /><div className="min-w-0 flex-1"><Text size="small" weight="plus" leading="compact" className="truncate">{username}</Text><Text size="xsmall" leading="compact" className="text-ui-fg-subtle">Signed in</Text></div><IconButton size="small" variant="transparent" aria-label="Sign out" title="Sign out" onClick={onSignOut}><ArrowRightOnRectangle /></IconButton></div>
    </div>
  </div>
}

export function Shell({ children, ...props }: ShellProps & { children: React.ReactNode }) {
  const { section, onNavigate, notify, onShare } = props
  const [menuOpen, setMenuOpen] = useState(false)
  return <div className="min-h-screen lg:pl-52">
    <aside className="fixed inset-y-0 left-0 hidden w-52 flex-col overflow-y-auto border-r border-ui-border-base bg-ui-bg-subtle lg:flex"><div className={clx("flex shrink-0 items-center border-b border-ui-border-base", space.gutter, space.bar)}><Brand subtitle={business.phone} /></div><Navigation {...props} /></aside>
    <Drawer open={menuOpen} onOpenChange={setMenuOpen}><Drawer.Content className={clx("z-50 bg-ui-bg-subtle", space.drawer)} overlayProps={{ className: "z-40" }} aria-describedby={undefined}><Drawer.Header><Drawer.Title className="sr-only">Menu</Drawer.Title><Brand subtitle={business.phone} /></Drawer.Header><div className="flex flex-1 flex-col overflow-y-auto"><Navigation {...props} onNavigate={next => { onNavigate(next); setMenuOpen(false) }} onShare={() => { setMenuOpen(false); onShare() }} /></div></Drawer.Content></Drawer>
    <header className={clx("sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-ui-border-base bg-ui-bg-subtle", space.gutter, space.bar)}>
      <div className="flex items-center gap-x-2"><IconButton size="small" variant="transparent" className="-ml-1.5 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><BarsThree /></IconButton><Text size="small" weight="plus" className="text-ui-fg-subtle">{section}</Text></div>
      <div className="flex items-center gap-x-3"><Text size="small" className="hidden text-ui-fg-subtle sm:block">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</Text><IconButton size="small" variant="transparent" className="-mr-1.5" aria-label="Notifications" onClick={() => notify(props.newRequests ? `${props.newRequests} new ${props.newRequests === 1 ? "request" : "requests"} to review` : "You’re all caught up")}><BellAlert /></IconButton></div>
    </header>
    <main className={clx("mx-auto flex w-full max-w-[1200px] flex-col py-4", space.gutter, space.cards)}>{children}</main>
  </div>
}

type RequestActions = { onReview: (id: string) => void; onOpenRequest: (id: string) => void }

function RequestTable({ requests, onReview, onOpenRequest }: RequestActions & { requests: Request[] }) {
  return <TableScroll><Table className="whitespace-nowrap"><Table.Header><Table.Row><Table.HeaderCell>Customer</Table.HeaderCell><Table.HeaderCell>Request</Table.HeaderCell><Table.HeaderCell>Event</Table.HeaderCell><Table.HeaderCell>Event date</Table.HeaderCell><Table.HeaderCell className="hidden xl:table-cell">Items</Table.HeaderCell><Table.HeaderCell>Status</Table.HeaderCell><Table.HeaderCell><span className="sr-only">Actions</span></Table.HeaderCell></Table.Row></Table.Header>
    <Table.Body>{requests.map(request => <Table.Row key={request.id} className="cursor-pointer" onClick={() => onOpenRequest(request.id)}>
      <Table.Cell><button type="button" className="txt-compact-small-plus flex items-center gap-x-3 rounded text-ui-fg-base outline-hidden focus-visible:shadow-borders-focus"><Avatar size="2xsmall" fallback={request.name[0].toUpperCase()} />{request.name}</button></Table.Cell>
      <Table.Cell>{request.id}</Table.Cell><Table.Cell>{request.event}</Table.Cell><Table.Cell>{eventDay(request.eventDate)}</Table.Cell><Table.Cell className="hidden xl:table-cell">{request.items.reduce((sum, item) => sum + item.quantity, 0)}</Table.Cell><Table.Cell><Status value={request.status} /></Table.Cell>
      <Table.Cell className="text-right" onClick={event => event.stopPropagation()}><DropdownMenu><DropdownMenu.Trigger asChild><IconButton size="small" variant="transparent" aria-label={`Actions for ${request.name}`}><EllipsisHorizontal /></IconButton></DropdownMenu.Trigger><DropdownMenu.Content align="end"><DropdownMenu.Item className="gap-x-2" onSelect={() => onOpenRequest(request.id)}><Eye className="text-ui-fg-subtle" />View request</DropdownMenu.Item><DropdownMenu.Item className="gap-x-2" disabled={request.status !== "New request"} onSelect={() => onReview(request.id)}><PencilSquare className="text-ui-fg-subtle" />Move to under review</DropdownMenu.Item></DropdownMenu.Content></DropdownMenu></Table.Cell>
    </Table.Row>)}</Table.Body></Table></TableScroll>
}

/** Enquiries received and quotations created on each of the last seven days. */
function lastSevenDays({ requests, quotations }: DashboardData) {
  const today = new Date()
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + index)
    const on = (value: string) => new Date(value).toDateString() === date.toDateString()
    return { label: date.toLocaleDateString("en-IN", { weekday: "short" }), requests: requests.filter(r => on(r.submittedAt)).length, quotes: quotations.filter(q => on(q.createdAt)).length }
  })
}

export function Overview({ username, data, onNavigate, onAddProduct, onReview, onOpenRequest }: RequestActions & { username: string; data: DashboardData; onNavigate: (section: SectionName) => void; onAddProduct: () => void }) {
  const { products, categories, requests, quotations } = data
  const withStatus = (status: string) => quotations.filter(quote => quote.status === status).length
  const activity = lastSevenDays(data)
  const highest = Math.max(1, ...activity.flatMap(d => [d.requests, d.quotes]))
  return <>
    <PageHeading title={`Welcome, ${username}`} description="Here’s what’s happening at your studio today." action="Add product" onAction={onAddProduct} />
    <div className={clx("grid grid-cols-2 xl:grid-cols-4", space.cards)}>
      <Stat label="Products" value={String(products.length)} note={`${products.filter(p => p.state === "Active").length} shown to customers`} />
      <Stat label="Categories" value={String(categories.length)} note={`${categories.filter(c => c.count > 0).length} in use`} />
      <Stat label="New requests" value={String(requests.filter(r => r.status === "New request").length)} note={`${requests.length} in total`} />
      <Stat label="Awaiting response" value={String(withStatus("Quotation sent"))} note={`${withStatus("Accepted")} accepted`} />
    </div>
    <Section title="Recent requests" description="Your latest customer enquiries" actions={<Button size="small" variant="secondary" onClick={() => onNavigate("Requests")}>View all</Button>}>{requests.length ? <RequestTable requests={requests.slice(0, 5)} onReview={onReview} onOpenRequest={onOpenRequest} /> : <EmptyState title="No requests yet" hint="Share your catalog and customer enquiries will appear here." />}</Section>
    <div className={clx("grid lg:grid-cols-2", space.cards)}>
      <Section title="Last 7 days" description="Enquiries and quotations">
        <div className={clx("flex flex-col gap-y-3", space.row)}><div className="flex h-28 items-end justify-between gap-x-2" role="img" aria-label={activity.map(d => `${d.label}: ${d.requests} enquiries, ${d.quotes} quotations`).join("; ")}>{activity.map((d, index) => <div key={index} className="flex h-full flex-1 flex-col items-center gap-y-1" title={`${d.requests} enquiries, ${d.quotes} quotations`}><div className="flex w-full flex-1 items-end justify-center gap-x-0.5 border-b border-ui-border-base"><div className="w-2.5 rounded-t-sm bg-ui-bg-interactive" style={{ height: `${d.requests / highest * 100}%` }} /><div className="w-2.5 rounded-t-sm bg-ui-border-strong" style={{ height: `${d.quotes / highest * 100}%` }} /></div><Text size="xsmall" className="text-ui-fg-muted">{d.label}</Text></div>)}</div>
          <div className="flex gap-x-4">{[["Enquiries", "bg-ui-bg-interactive"], ["Quotations", "bg-ui-border-strong"]].map(([label, color]) => <Text key={label} size="xsmall" className="flex items-center gap-x-2 text-ui-fg-subtle"><span className={clx("size-2 rounded-sm", color)} />{label}</Text>)}</div></div>
      </Section>
      <Section title="Quotations" description="Where your proposals stand" actions={<Button size="small" variant="secondary" onClick={() => onNavigate("Quotations")}>Open quotations</Button>}>{[["Drafts", "Quotation draft"], ["Awaiting response", "Quotation sent"], ["Accepted", "Accepted"]].map(([label, status]) => <div key={label} className={clx("flex items-center justify-between gap-4", space.row)}><Text size="small" weight="plus" className="text-ui-fg-subtle">{label}</Text><Text size="small">{withStatus(status)}</Text></div>)}</Section>
    </div>
  </>
}

type ListProps = { filter: string; setFilter: (value: string) => void; search: string; setSearch: (value: string) => void }

function ListToolbar({ tabs, search, setSearch, label }: { tabs: { name: string; count?: number }[]; search: string; setSearch: (value: string) => void; label: string }) {
  return <div className={clx("flex flex-wrap items-center justify-between gap-2", space.row)}><Tabs.List className="max-w-full overflow-x-auto p-0.5">{tabs.map(({ name, count }) => <Tabs.Trigger key={name} value={name} className="shrink-0">{name}{count !== undefined && <Badge size="2xsmall" className="ml-2">{count}</Badge>}</Tabs.Trigger>)}</Tabs.List><div className="w-full sm:w-60"><Input type="search" size="small" aria-label={label} placeholder={label} value={search} onChange={event => setSearch(event.target.value)} /></div></div>
}

export function RequestsPage({ requests, all, filter, setFilter, search, setSearch, onReview, onOpenRequest }: RequestActions & ListProps & { requests: Request[]; all: Request[] }) {
  const exportCsv = () => {
    // Quote every value, and stop spreadsheets running customer text that looks like a formula.
    const cell = (value: string | number) => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`
    const rows = [["Request", "Customer", "Phone", "Event", "Date", "Items", "Status"], ...requests.map(r => [r.id, r.name, r.phone, r.event, r.eventDate ?? "", r.items.map(item => `${item.quantity} x ${item.name}`).join("; "), r.status])]
    const link = document.createElement("a")
    link.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map(row => row.map(cell).join(",")).join("\r\n")], { type: "text/csv" }))
    link.download = "heaven-flowers-requests.csv"; link.click(); URL.revokeObjectURL(link.href)
  }
  return <Tabs value={filter} onValueChange={setFilter}><Section title="Requests" description="Every celebration starts with a conversation." actions={<Button size="small" variant="secondary" onClick={exportCsv}>Export</Button>}>
    <ListToolbar label="Search requests" search={search} setSearch={setSearch} tabs={[{ name: "All requests" }, { name: "New request", count: all.filter(r => r.status === "New request").length }, { name: "Under review" }, { name: "Quotation sent" }, { name: "Accepted" }]} />
    <Tabs.Content value={filter}>{requests.length ? <RequestTable requests={requests} onReview={onReview} onOpenRequest={onOpenRequest} /> : all.length ? <EmptyState title="No requests found" hint="Try a different search or status filter." /> : <EmptyState title="No requests yet" hint="Share your catalog and customer enquiries will appear here." />}<ResultCount count={requests.length} /></Tabs.Content>
  </Section></Tabs>
}

export function ProductsPage({ products, filter, setFilter, search, setSearch, onAdd, onEdit, onToggle, onDelete }: ListProps & { products: Product[]; onAdd: () => void; onEdit: (product: Product) => void; onToggle: (product: Product) => void; onDelete: (product: Product) => void }) {
  const prompt = usePrompt()
  const remove = async (product: Product) => { if (await prompt({ title: "Delete product", description: `Delete “${product.name}” and its picture? This can’t be undone. To hide it from customers instead, set it inactive.`, confirmText: "Delete", cancelText: "Cancel" })) onDelete(product) }
  const filtered = products.filter(product => (filter === "All products" || product.state === filter) && `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(search.toLowerCase()))
  return <Tabs value={filter} onValueChange={setFilter}><Section title="Products" description="A considered collection for celebrations worth remembering." actions={<Button size="small" variant="secondary" onClick={onAdd}>Add product</Button>}>
    <ListToolbar label="Search products" search={search} setSearch={setSearch} tabs={[{ name: "All products", count: products.length }, { name: "Active" }, { name: "Inactive" }]} />
    <Tabs.Content value={filter}>{filtered.length ? <TableScroll><Table className="whitespace-nowrap"><Table.Header><Table.Row><Table.HeaderCell>Product</Table.HeaderCell><Table.HeaderCell>Category</Table.HeaderCell><Table.HeaderCell>SKU</Table.HeaderCell><Table.HeaderCell>Price</Table.HeaderCell><Table.HeaderCell>Status</Table.HeaderCell><Table.HeaderCell><span className="sr-only">Actions</span></Table.HeaderCell></Table.Row></Table.Header><Table.Body>{filtered.map(product => <Table.Row key={product.id}>
      <Table.Cell className="!py-1.5"><div className="txt-compact-small-plus flex items-center gap-x-2 text-ui-fg-base"><img src={product.image} alt="" className="size-8 max-w-none shrink-0 rounded-md object-cover shadow-elevation-card-rest" />{product.name}</div></Table.Cell><Table.Cell>{product.category || "–"}</Table.Cell><Table.Cell>{product.sku || "–"}</Table.Cell><Table.Cell>{priceLabel(product.price)}</Table.Cell><Table.Cell><Status value={product.state} /></Table.Cell>
      <Table.Cell className="text-right"><DropdownMenu><DropdownMenu.Trigger asChild><IconButton size="small" variant="transparent" aria-label={`Actions for ${product.name}`}><EllipsisHorizontal /></IconButton></DropdownMenu.Trigger><DropdownMenu.Content align="end"><DropdownMenu.Item className="gap-x-2" onSelect={() => onEdit(product)}><PencilSquare className="text-ui-fg-subtle" />Edit</DropdownMenu.Item><DropdownMenu.Item className="gap-x-2" onSelect={() => onToggle(product)}>{product.state === "Active" ? <EyeSlash className="text-ui-fg-subtle" /> : <Eye className="text-ui-fg-subtle" />}Set {product.state === "Active" ? "inactive" : "active"}</DropdownMenu.Item><DropdownMenu.Separator /><DropdownMenu.Item className="gap-x-2" onSelect={() => void remove(product)}><Trash className="text-ui-fg-subtle" />Delete</DropdownMenu.Item></DropdownMenu.Content></DropdownMenu></Table.Cell>
    </Table.Row>)}</Table.Body></Table></TableScroll> : <EmptyState title="No products found" hint="Try another search or filter." />}<ResultCount count={filtered.length} /></Tabs.Content>
  </Section></Tabs>
}

export function CategoriesPage({ categories, onAdd, onDelete }: { categories: Category[]; onAdd: () => void; onDelete: (category: Category) => void }) {
  const prompt = usePrompt()
  const remove = async (category: Category) => { if (await prompt({ title: "Delete category", description: `Delete “${category.name}”? This can’t be undone.`, confirmText: "Delete", cancelText: "Cancel" })) onDelete(category) }
  return <Section title="Categories" description="Make it effortless for clients to find their kind of beautiful." actions={<Button size="small" variant="secondary" onClick={onAdd}>New category</Button>}>
    <div><TableScroll><Table className="whitespace-nowrap"><Table.Header><Table.Row><Table.HeaderCell>Name</Table.HeaderCell><Table.HeaderCell>Products</Table.HeaderCell><Table.HeaderCell><span className="sr-only">Actions</span></Table.HeaderCell></Table.Row></Table.Header><Table.Body>{categories.map(category => <Table.Row key={category.id}>
      <Table.Cell><div className="txt-compact-small-plus flex items-center gap-x-3 text-ui-fg-base"><Swatch className="text-ui-fg-muted" />{category.name}</div></Table.Cell><Table.Cell>{category.count}</Table.Cell>
      <Table.Cell className="text-right"><DropdownMenu><DropdownMenu.Trigger asChild><IconButton size="small" variant="transparent" aria-label={`Actions for ${category.name}`}><EllipsisHorizontal /></IconButton></DropdownMenu.Trigger><DropdownMenu.Content align="end"><DropdownMenu.Item className="gap-x-2" onSelect={() => void remove(category)}><Trash className="text-ui-fg-subtle" />Delete</DropdownMenu.Item></DropdownMenu.Content></DropdownMenu></Table.Cell>
    </Table.Row>)}</Table.Body></Table></TableScroll><ResultCount count={categories.length} /></div>
  </Section>
}

export function QuotationsPage({ quotes, onNavigate }: { quotes: Quote[]; onNavigate: (section: SectionName) => void }) {
  const count = (...statuses: string[]) => quotes.filter(quote => statuses.includes(quote.status)).length
  const answered = count("Accepted", "Rejected", "Revision requested")
  return <>
    <div className={clx("grid grid-cols-2 xl:grid-cols-4", space.cards)}><Stat label="Awaiting response" value={String(count("Quotation sent"))} note="Sent to clients" /><Stat label="Accepted" value={String(count("Accepted"))} note="Responses from clients" /><Stat label="Draft quotations" value={String(count("Quotation draft"))} note="Ready for your review" /><Stat label="Acceptance rate" value={answered ? `${Math.round(count("Accepted") / answered * 100)}%` : "–"} note="Of quotations answered" /></div>
    <Section title="Quotations" description="Personalised proposals, made with care." actions={<Button size="small" variant="secondary" onClick={() => onNavigate("Requests")}>Create quotation</Button>}>
      {quotes.length ? <div><TableScroll><Table className="whitespace-nowrap"><Table.Header><Table.Row><Table.HeaderCell>Quotation</Table.HeaderCell><Table.HeaderCell>Customer</Table.HeaderCell><Table.HeaderCell>Event</Table.HeaderCell><Table.HeaderCell>Amount</Table.HeaderCell><Table.HeaderCell>Valid until</Table.HeaderCell><Table.HeaderCell>Status</Table.HeaderCell><Table.HeaderCell><span className="sr-only">Actions</span></Table.HeaderCell></Table.Row></Table.Header><Table.Body>{quotes.map(quote => <Table.Row key={quote.id}><Table.Cell className="txt-compact-small-plus text-ui-fg-base">{quote.id}</Table.Cell><Table.Cell>{quote.customer}</Table.Cell><Table.Cell>{quote.event}</Table.Cell><Table.Cell>{money(quote.total)}</Table.Cell><Table.Cell>{day(quote.validity)}</Table.Cell><Table.Cell><Status value={quote.status} /></Table.Cell><Table.Cell className="text-right"><Button asChild size="small" variant="transparent"><a href={`/quotation?token=${quote.token}`} target="_blank" rel="noopener noreferrer">Preview</a></Button></Table.Cell></Table.Row>)}</Table.Body></Table></TableScroll><ResultCount count={quotes.length} /></div> : <EmptyState title="No quotations yet" hint="Open a request to price it and prepare a quotation." />}
    </Section>
  </>
}
