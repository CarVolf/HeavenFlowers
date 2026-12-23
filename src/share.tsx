import { useState } from "react"
import { Button, Drawer, InlineTip, Input, Text, Textarea, clx } from "@medusajs/ui"
import { business } from "./data"
import { Field, space } from "./ui"

function catalogUrl() {
  return import.meta.env.VITE_PUBLIC_CATALOG_URL?.trim() || `${window.location.origin}/catalog`
}
function isLocalOnly(url: string) {
  try { return /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(new URL(url).hostname) } catch { return true }
}

export function ShareCatalog({ onClose, notify, notifyError }: { onClose: () => void; notify: (message: string) => void; notifyError: (message: string) => void }) {
  const url = catalogUrl()
  const [customer, setCustomer] = useState("")
  const [phone, setPhone] = useState("")
  const digits = phone.replace(/\D/g, "")
  const number = digits.length === 10 ? `91${digits}` : digits
  const invalid = digits.length > 0 && (number.length < 11 || number.length > 15)
  const message = `Hello${customer.trim() ? ` ${customer.trim()}` : ""}! Here is the ${business.name} catalog. Browse the collection, add the pieces you love to your selection, and send it to us for a quotation:\n${url}\n\nQuestions? Call us on ${business.phone}.`
  const copy = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); notify(`${label} copied`) } catch { notifyError(`Couldn’t copy. Select the ${label.toLowerCase()} and copy it by hand.`) }
  }
  return <Drawer open onOpenChange={open => { if (!open) onClose() }}><Drawer.Content className={clx("z-50", space.drawer)} overlayProps={{ className: "z-40" }}>
    <Drawer.Header><Drawer.Title>Share your catalog</Drawer.Title><Drawer.Description className="txt-small text-ui-fg-subtle">Customers pick pieces and send them to you. Their enquiry appears in Requests.</Drawer.Description></Drawer.Header>
    <Drawer.Body className={clx("flex flex-1 flex-col overflow-y-auto", space.gutter, space.fields)}>
      {isLocalOnly(url) && <InlineTip variant="warning" label="Not public yet">This link only works on this computer. Host the app and set VITE_PUBLIC_CATALOG_URL to its public address before sending it.</InlineTip>}
      <Field label="Catalog link">{id => <div className="flex gap-x-2"><div className="flex-1"><Input id={id} readOnly value={url} onFocus={event => event.currentTarget.select()} /></div><Button type="button" variant="secondary" onClick={() => void copy(url, "Link")}>Copy</Button></div>}</Field>
      <div className={clx("grid sm:grid-cols-2", space.fields)}><Field label="Customer name (optional)">{id => <Input id={id} value={customer} onChange={event => setCustomer(event.target.value)} placeholder="e.g. Priya" />}</Field><Field label="WhatsApp number (optional)">{id => <Input id={id} type="tel" aria-invalid={invalid} value={phone} onChange={event => setPhone(event.target.value)} placeholder="10-digit mobile" />}</Field></div>
      {invalid && <Text size="small" role="alert" className="text-ui-fg-error">Enter a 10-digit mobile number, or include the country code.</Text>}
      <Field label="Message">{id => <Textarea id={id} readOnly rows={6} value={message} />}</Field>
    </Drawer.Body>
    <Drawer.Footer className={space.row}><Button variant="secondary" onClick={() => void copy(message, "Message")}>Copy message</Button>{invalid ? <Button disabled>Share on WhatsApp</Button> : <Button asChild><a href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a></Button>}</Drawer.Footer>
  </Drawer.Content></Drawer>
}
