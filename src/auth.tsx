import React, { useEffect, useState } from "react"
import { Button, Container, Heading, InlineTip, Input, Text } from "@medusajs/ui"
import { clearDashboardCache } from "./api"
import { Brand, Field } from "./ui"

function LoginScreen({ notice, onSignedIn }: { notice: string; onSignedIn: (username: string) => void }) {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true); setError("")
    try {
      const response = await fetch("/api/auth/login", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) })
      const data = await response.json().catch(() => ({})) as { username?: string; error?: string }
      if (response.ok && data.username) onSignedIn(data.username)
      else setError(data.error || "Sign in failed. Please try again.")
    } catch {
      setError("Can’t reach the server. Check that it is running and try again.")
    } finally {
      setBusy(false)
    }
  }
  return <main className="flex min-h-screen items-center justify-center p-4"><div className="flex w-full max-w-sm flex-col gap-y-6">
    <Brand />
    <Container className="p-6"><form className="flex flex-col gap-y-4" onSubmit={submit}>
      <div><Heading level="h1">Sign in</Heading><Text size="small" className="text-ui-fg-subtle">Manage your catalog, customer requests and quotations.</Text></div>
      {notice && <InlineTip label="Signed out">{notice}</InlineTip>}
      <Field label="Username">{id => <Input id={id} required autoFocus autoComplete="username" autoCapitalize="none" value={username} onChange={event => setUsername(event.target.value)} />}</Field>
      <Field label="Password">{id => <Input id={id} required type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} />}</Field>
      {error && <div role="alert"><InlineTip variant="error" label="Couldn’t sign in">{error}</InlineTip></div>}
      <Button type="submit" className="w-full" isLoading={busy}>Sign in</Button>
    </form></Container>
    <Button asChild variant="transparent" size="small" className="self-center"><a href="/catalog">View the customer catalog</a></Button>
  </div></main>
}

/** Shows the dashboard only once the server confirms a session. */
export function DashboardGate({ children }: { children: (username: string, signOut: () => void) => React.ReactNode }) {
  const [user, setUser] = useState<string | null>()
  const [notice, setNotice] = useState("")
  useEffect(() => {
    fetch("/api/auth/me", { credentials: "same-origin" }).then(r => r.ok ? r.json() : null).then((data: { username: string } | null) => setUser(data?.username ?? null)).catch(() => setUser(null))
    const expired = () => { setNotice("Your session has ended. Unsaved product and category changes will sync after you sign in again."); setUser(null) }
    window.addEventListener("auth-expired", expired)
    return () => window.removeEventListener("auth-expired", expired)
  }, [])
  const signOut = async () => {
    const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null)
    if (!response?.ok) return window.alert("Couldn’t sign out because the server can’t be reached. Please try again.")
    clearDashboardCache() // customer phone numbers and emails should not stay in this browser
    setNotice(""); setUser(null)
  }
  if (user === undefined) return null // never flash the dashboard before the session is confirmed
  if (user === null) return <LoginScreen notice={notice} onSignedIn={name => { setNotice(""); setUser(name) }} />
  return children(user, () => void signOut())
}
