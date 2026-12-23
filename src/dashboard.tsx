import React, { useState } from "react"
import { Avatar, Badge, Button, Divider, Drawer, DropdownMenu, IconButton, Input, Table, Tabs, Text, clx, usePrompt } from "@medusajs/ui"
import { ArrowRightOnRectangle, ArrowUpRightMini, BarsThree, BellAlert, CogSixTooth, EllipsisHorizontal, Eye, House, ChatBubbleLeftRight, PencilSquare, QuestionMarkCircle, ReceiptPercent, ShoppingBag, Swatch, Tag, Trash } from "@medusajs/icons"
import { business, loadCategories, loadProducts, loadQuotes, money, photo, seedProducts, type Request, type Section as SectionName } from "./data"
import { Brand, EmptyState, PageHeading, Section, SinglePagePagination, Stat, Status } from "./ui"

const navItems = [
  { name: "Overview", icon: House }, { name: "Requests", icon: ChatBubbleLeftRight }, { name: "Products", icon: ShoppingBag },
  { name: "Categories", icon: Tag }, { name: "Quotations", icon: ReceiptPercent },
] as const

const navItemStyle = "txt-compact-small-plus flex w-full items-center gap-x-2 rounded-md px-2 py-1.5 text-ui-fg-subtle outline-hidden transition-fg hover:bg-ui-bg-subtle-hover focus-visible:shadow-borders-focus"

type ShellProps = { section: SectionName; onNavigate: (section: SectionName) => void; notify: (message: string) => void; username: string; onSignOut: () => void; onShare: () => void }

function Navigation({ section, onNavigate, notify, username, onSignOut, onShare }: ShellProps) {
  return <div className="flex h-full flex-col gap-y-3 p-3">
    <div className="px-1 py-1"><Brand subtitle={business.phone} /></div>
    <Divider variant="dashed" />
    <nav className="flex flex-col gap-y-1" aria-label="Workspace">{navItems.map(({ name, icon: Icon }) => <button key={name} type="button" aria-current={section === name ? "page" : undefined} className={clx(navItemStyle, section === name && "bg-ui-bg-base text-ui-fg-base shadow-elevation-card-rest hover:bg-ui-bg-base")} onClick={() => onNavigate(name)}><Icon /><span>{name}</span>{name === "Requests" && <Badge size="2xsmall" className="ml-auto">8</Badge>}</button>)}</nav>
    <div className="mt-auto flex flex-col gap-y-1">
      <button type="button" className={navItemStyle} onClick={() => notify("Settings are coming soon")}><CogSixTooth />Settings</button>
      <button type="button" className={navItemStyle} onClick={() => notify("Help center opened in a new tab")}><QuestionMarkCircle />Help & support</button>
      <Button size="small" variant="secondary" className="mt-2 w-full" onClick={onShare}>Share catalog</Button>
      <Button asChild size="small" variant="transparent" className="mb-2 w-full"><a href="/catalog" target="_blank" rel="noreferrer">View customer catalog<ArrowUpRightMini /></a></Button>
      <Divider variant="dashed" />
      <div className="flex items-center gap-x-2 px-1 pt-2"><Avatar size="small" fallback={username[0].toUpperCase()} /><div className="min-w-0 flex-1"><Text size="small" weight="plus" leading="compact" className="truncate">{username}</Text><Text size="xsmall" leading="compact" className="text-ui-fg-subtle">Signed in</Text></div><IconButton size="small" variant="transparent" aria-label="Sign out" title="Sign out" onClick={onSignOut}><ArrowRightOnRectangle /></IconButton></div>
    </div>
  </div>
}

export function Shell({ children, ...props }: ShellProps & { children: React.ReactNode }) {
  const { section, onNavigate, notify, onShare } = props
  const [menuOpen, setMenuOpen] = useState(false)
  return <div className="min-h-screen lg:pl-[220px]">
    <aside className="fixed inset-y-0 left-0 hidden w-[220px] border-r border-ui-border-base bg-ui-bg-subtle lg:block"><Navigation {...props} /></aside>
    <Drawer open={menuOpen} onOpenChange={setMenuOpen}><Drawer.Content className="z-50 bg-ui-bg-subtle" overlayProps={{ className: "z-40" }} aria-describedby={undefined}><Drawer.Header><Drawer.Title>Menu</Drawer.Title></Drawer.Header><div className="flex-1 overflow-y-auto"><Navigation {...props} onNavigate={next => { onNavigate(next); setMenuOpen(false) }} onShare={() => { setMenuOpen(false); onShare() }} /></div></Drawer.Content></Drawer>
    <header className="sticky top-0 z-10 flex items-center justify-between border-b border-ui-border-base bg-ui-bg-subtle px-4 py-3">
      <div className="flex items-center gap-x-2"><IconButton size="small" variant="transparent" className="lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><BarsThree /></IconButton><Text size="small" weight="plus" className="text-ui-fg-subtle">{section}</Text></div>
      <div className="flex items-center gap-x-3"><Text size="small" className="hidden text-ui-fg-subtle sm:block">Monday, December 15</Text><IconButton size="small" variant="transparent" aria-label="Notifications" onClick={() => notify("You're all caught up")}><BellAlert /></IconButton></div>
    </header>
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-y-3 p-3 sm:p-4">{children}</main>
  </div>
}

type RequestActions = { onReview: (id: string) => void; onOpenRequest: (request: Request) => void }

function RequestTable({ requests, onReview, onOpenRequest }: RequestActions & { requests: Request[] }) {
  return <div className="relative overflow-x-auto"><Table className="whitespace-nowrap"><Table.Header><Table.Row><Table.HeaderCell>Customer</Table.HeaderCell><Table.HeaderCell>Request</Table.HeaderCell><Table.HeaderCell>Event</Table.HeaderCell><Table.HeaderCell>Event date</Table.HeaderCell><Table.HeaderCell className="hidden xl:table-cell">Items</Table.HeaderCell><Table.HeaderCell>Status</Table.HeaderCell><Table.HeaderCell><span className="sr-only">Actions</span></Table.HeaderCell></Table.Row></Table.Header>
    <Table.Body>{requests.map(request => <Table.Row key={request.id} className="cursor-pointer" onClick={() => onOpenRequest(request)}>
      <Table.Cell><button type="button" className="txt-compact-small-plus flex items-center gap-x-3 rounded text-ui-fg-base outline-hidden focus-visible:shadow-borders-focus"><Avatar size="2xsmall" fallback={request.initials[0]} />{request.name}</button></Table.Cell>
      <Table.Cell>{request.id}</Table.Cell><Table.Cell>{request.event}</Table.Cell><Table.Cell>{request.date}</Table.Cell><Table.Cell className="hidden xl:table-cell">{request.items}</Table.Cell><Table.Cell><Status value={request.status} /></Table.Cell>
      <Table.Cell className="text-right" onClick={event => event.stopPropagation()}><DropdownMenu><DropdownMenu.Trigger asChild><IconButton size="small" variant="transparent" aria-label={`Actions for ${request.name}`}><EllipsisHorizontal /></IconButton></DropdownMenu.Trigger><DropdownMenu.Content align="end"><DropdownMenu.Item className="gap-x-2" onSelect={() => onOpenRequest(request)}><Eye className="text-ui-fg-subtle" />View request</DropdownMenu.Item><DropdownMenu.Item className="gap-x-2" disabled={request.status !== "New request"} onSelect={() => onReview(request.id)}><PencilSquare className="text-ui-fg-subtle" />Move to under review</DropdownMenu.Item></DropdownMenu.Content></DropdownMenu></Table.Cell>
    </Table.Row>)}</Table.Body></Table></div>
}

const activity = [["Mon", 36, 28], ["Tue", 49, 39], ["Wed", 32, 46], ["Thu", 67, 53], ["Fri", 54, 71], ["Sat", 76, 57], ["Sun", 89, 69]] as const

export function Overview({ username, requests, allRequests, onNavigate, onReview, onOpenRequest }: RequestActions & { username: string; requests: Request[]; allRequests: Request[]; onNavigate: (section: SectionName) => void }) {
  return <>
    <PageHeading title={`Welcome, ${username}`} description="Here’s what’s happening at your studio today." action="New product" onAction={() => onNavigate("Products")} />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Stat label="Total products" value={String(128 + Math.max(0, loadProducts().length - seedProducts.length))} note="+12 this month" />
      <Stat label="Active categories" value={String(Math.max(10, loadCategories().length))} note="Across 4 collections" />
      <Stat label="New requests" value={String(allRequests.filter(r => r.status === "New request").length + 6)} note="+3 since yesterday" />
      <Stat label="Quotations sent" value="18" note="6 awaiting response" />
    </div>
    <Section title="Recent requests" description="Your latest customer enquiries" actions={<Button size="small" variant="secondary" onClick={() => onNavigate("Requests")}>View all</Button>}><RequestTable requests={requests.slice(0, 5)} onReview={onReview} onOpenRequest={onOpenRequest} /></Section>
    <div className="grid gap-3 lg:grid-cols-2">
      <Section title="Studio activity" description="A snapshot of your week" actions={<Badge size="2xsmall" color="green">+18% this week</Badge>}>
        <div className="px-6 py-4"><div className="flex h-40 items-end justify-between gap-x-2" role="img" aria-label="Requests and quotations per day this week">{activity.map(([day, requestCount, quoteCount]) => <div key={day} className="flex h-full flex-1 flex-col items-center gap-y-2"><div className="flex w-full flex-1 items-end justify-center gap-x-0.5"><div className="w-2.5 rounded-t-sm bg-ui-bg-interactive" style={{ height: `${requestCount}%` }} /><div className="w-2.5 rounded-t-sm bg-ui-border-strong" style={{ height: `${quoteCount}%` }} /></div><Text size="xsmall" className="text-ui-fg-muted">{day}</Text></div>)}</div>
          <div className="mt-3 flex gap-x-4">{[["Requests", "bg-ui-bg-interactive"], ["Quotations", "bg-ui-border-strong"]].map(([label, color]) => <Text key={label} size="xsmall" className="flex items-center gap-x-1.5 text-ui-fg-subtle"><span className={clx("size-2 rounded-sm", color)} />{label}</Text>)}</div></div>
      </Section>
      <Section title="Quotations" description="Where your proposals stand" actions={<Button size="small" variant="secondary" onClick={() => onNavigate("Quotations")}>Open quotations</Button>}>{[["Drafts", "4"], ["Awaiting response", "6"], ["Accepted this month", "8"]].map(([label, value]) => <div key={label} className="flex items-center justify-between px-6 py-4"><Text size="small" weight="plus" className="text-ui-fg-subtle">{label}</Text><Text size="small">{value}</Text></div>)}</Section>
    </div>
  </>
}

type ListProps = { filter: string; setFilter: (value: string) => void; search: string; setSearch: (value: string) => void }

function ListToolbar({ tabs, search, setSearch, label }: { tabs: { name: string; count?: number }[]; search: string; setSearch: (value: string) => void; label: string }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"><Tabs.List className="max-w-full overflow-x-auto p-0.5">{tabs.map(({ name, count }) => <Tabs.Trigger key={name} value={name} className="shrink-0">{name}{count !== undefined && <Badge size="2xsmall" className="ml-1.5">{count}</Badge>}</Tabs.Trigger>)}</Tabs.List><div className="w-full sm:w-60"><Input type="search" size="small" aria-label={label} placeholder={label} value={search} onChange={event => setSearch(event.target.value)} /></div></div>
}

export function RequestsPage({ requests, filter, setFilter, search, setSearch, onReview, onOpenRequest }: RequestActions & ListProps & { requests: Request[] }) {
  const exportCsv = () => { const rows = ["Request,Customer,Event,Date,Items,Status", ...requests.map(r => `${r.id},${r.name},${r.event},${r.date},${r.items},${r.status}`)].join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows], { type: "text/csv" })); a.download = "heaven-flowers-requests.csv"; a.click() }
  return <Tabs value={filter} onValueChange={setFilter}><Section title="Requests" description="Every celebration starts with a conversation." actions={<Button size="small" variant="secondary" onClick={exportCsv}>Export</Button>}>
    <ListToolbar label="Search requests" search={search} setSearch={setSearch} tabs={[{ name: "All requests" }, { name: "New request", count: 8 }, { name: "Under review" }, { name: "Quotation sent" }, { name: "Accepted" }]} />
    <Tabs.Content value={filter}>{requests.length ? <RequestTable requests={requests} onReview={onReview} onOpenRequest={onOpenRequest} /> : <EmptyState title="No requests found" hint="Try a different search or status filter." />}<SinglePagePagination count={requests.length} /></Tabs.Content>
  </Section></Tabs>
}

export function ProductsPage({ filter, setFilter, search, setSearch, onAdd, onToggle }: ListProps & { onAdd: () => void; onToggle: (sku: string) => void }) {
  const products = loadProducts()
  const filtered = products.filter(product => (filter === "All products" || product.state === filter) && `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(search.toLowerCase()))
  return <Tabs value={filter} onValueChange={setFilter}><Section title="Products" description="A considered collection for celebrations worth remembering." actions={<Button size="small" variant="secondary" onClick={onAdd}>Add product</Button>}>
    <ListToolbar label="Search products" search={search} setSearch={setSearch} tabs={[{ name: "All products", count: products.length }, { name: "Active" }, { name: "Inactive" }]} />
    <Tabs.Content value={filter}>{filtered.length ? <div className="relative overflow-x-auto"><Table className="whitespace-nowrap"><Table.Header><Table.Row><Table.HeaderCell>Product</Table.HeaderCell><Table.HeaderCell>Category</Table.HeaderCell><Table.HeaderCell>SKU</Table.HeaderCell><Table.HeaderCell>Price</Table.HeaderCell><Table.HeaderCell>Status</Table.HeaderCell><Table.HeaderCell><span className="sr-only">Actions</span></Table.HeaderCell></Table.Row></Table.Header><Table.Body>{filtered.map(product => <Table.Row key={product.sku}>
      <Table.Cell className="py-2"><div className="txt-compact-small-plus flex items-center gap-x-3 text-ui-fg-base"><img src={photo(product.image, 120)} alt="" className="size-10 max-w-none shrink-0 rounded-md object-cover shadow-elevation-card-rest" />{product.name}</div></Table.Cell><Table.Cell>{product.category}</Table.Cell><Table.Cell>{product.sku}</Table.Cell><Table.Cell>{product.price}</Table.Cell><Table.Cell><Status value={product.state} /></Table.Cell>
      <Table.Cell className="text-right"><DropdownMenu><DropdownMenu.Trigger asChild><IconButton size="small" variant="transparent" aria-label={`Actions for ${product.name}`}><EllipsisHorizontal /></IconButton></DropdownMenu.Trigger><DropdownMenu.Content align="end"><DropdownMenu.Item className="gap-x-2" onSelect={() => onToggle(product.sku)}><PencilSquare className="text-ui-fg-subtle" />Set {product.state === "Active" ? "inactive" : "active"}</DropdownMenu.Item></DropdownMenu.Content></DropdownMenu></Table.Cell>
    </Table.Row>)}</Table.Body></Table></div> : <EmptyState title="No products found" hint="Try another search or filter." />}<SinglePagePagination count={filtered.length} /></Tabs.Content>
  </Section></Tabs>
}

export function CategoriesPage({ onAdd, onDelete }: { onAdd: () => void; onDelete: (name: string) => void }) {
  const prompt = usePrompt()
  const categories = loadCategories()
  const products = loadProducts()
  const remove = async (name: string) => { if (await prompt({ title: "Delete category", description: `Delete “${name}”? This can’t be undone.`, confirmText: "Delete", cancelText: "Cancel" })) onDelete(name) }
  return <Section title="Categories" description="Make it effortless for clients to find their kind of beautiful." actions={<Button size="small" variant="secondary" onClick={onAdd}>New category</Button>}>
    <div><div className="relative overflow-x-auto"><Table className="whitespace-nowrap"><Table.Header><Table.Row><Table.HeaderCell>Name</Table.HeaderCell><Table.HeaderCell>Products</Table.HeaderCell><Table.HeaderCell>Status</Table.HeaderCell><Table.HeaderCell><span className="sr-only">Actions</span></Table.HeaderCell></Table.Row></Table.Header><Table.Body>{categories.map(category => <Table.Row key={category.name}>
      <Table.Cell><div className="txt-compact-small-plus flex items-center gap-x-3 text-ui-fg-base"><Swatch className="text-ui-fg-muted" />{category.name}</div></Table.Cell><Table.Cell>{products.filter(p => p.category === category.name).length || category.count}</Table.Cell><Table.Cell><Status value="Active" /></Table.Cell>
      <Table.Cell className="text-right"><DropdownMenu><DropdownMenu.Trigger asChild><IconButton size="small" variant="transparent" aria-label={`Actions for ${category.name}`}><EllipsisHorizontal /></IconButton></DropdownMenu.Trigger><DropdownMenu.Content align="end"><DropdownMenu.Item className="gap-x-2" onSelect={() => void remove(category.name)}><Trash className="text-ui-fg-subtle" />Delete</DropdownMenu.Item></DropdownMenu.Content></DropdownMenu></Table.Cell>
    </Table.Row>)}</Table.Body></Table></div><SinglePagePagination count={categories.length} /></div>
  </Section>
}

const sampleQuotes = [["QT-2025-041", "Nisha Kapoor", "Wedding reception", "₹4,85,000", "28 Dec, 2025", "Sent"], ["QT-2025-040", "Rohan & Mira", "Intimate wedding", "₹2,42,500", "26 Dec, 2025", "Accepted"], ["QT-2025-039", "Priya Sharma", "Engagement ceremony", "₹1,76,000", "30 Dec, 2025", "Draft"], ["QT-2025-038", "Aarav Mehta", "Wedding celebration", "₹6,20,000", "02 Jan, 2026", "Sent"]]

export function QuotationsPage({ onNavigate }: { onNavigate: (section: SectionName) => void }) {
  const quotes = loadQuotes()
  const countOf = (status: string) => String(quotes.filter(quote => quote.status === status).length)
  const rows = [...quotes.map(q => [q.id, q.customer, q.event, money(Number(q.total)), new Date(Date.now() + 7 * 86400000).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }), q.status === "Quotation sent" ? "Sent" : q.status === "Quotation draft" ? "Draft" : q.status, q.token]), ...sampleQuotes]
  return <>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Stat label="Awaiting response" value={countOf("Quotation sent")} note="Sent to clients" /><Stat label="Accepted this month" value={countOf("Accepted")} note="Responses from clients" /><Stat label="Draft quotations" value={countOf("Quotation draft")} note="Ready for your review" /><Stat label="Conversion rate" value="—" note="Based on sent proposals" /></div>
    <Section title="Quotations" description="Personalised proposals, made with care." actions={<Button size="small" variant="secondary" onClick={() => onNavigate("Requests")}>Create quotation</Button>}>
      <div><div className="relative overflow-x-auto"><Table className="whitespace-nowrap"><Table.Header><Table.Row><Table.HeaderCell>Quotation</Table.HeaderCell><Table.HeaderCell>Customer</Table.HeaderCell><Table.HeaderCell>Event</Table.HeaderCell><Table.HeaderCell>Amount</Table.HeaderCell><Table.HeaderCell>Valid until</Table.HeaderCell><Table.HeaderCell>Status</Table.HeaderCell><Table.HeaderCell><span className="sr-only">Actions</span></Table.HeaderCell></Table.Row></Table.Header><Table.Body>{rows.map(([id, customer, event, amount, validUntil, status, token]) => <Table.Row key={id}><Table.Cell className="txt-compact-small-plus text-ui-fg-base">{id}</Table.Cell><Table.Cell>{customer}</Table.Cell><Table.Cell>{event}</Table.Cell><Table.Cell>{amount}</Table.Cell><Table.Cell>{validUntil}</Table.Cell><Table.Cell><Status value={status} /></Table.Cell><Table.Cell className="text-right">{token && <Button asChild size="small" variant="transparent"><a href={`/quotation?token=${token}`} target="_blank" rel="noopener noreferrer">Preview</a></Button>}</Table.Cell></Table.Row>)}</Table.Body></Table></div><SinglePagePagination count={rows.length} /></div>
    </Section>
  </>
}
