"use client"

import { Fragment, useCallback, useEffect, useState } from "react"
import { Loader2, MapPin, RefreshCw, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState, ErrorBanner, Pager } from "@/components/cards/cards-ui"
import { type AuthEvent, Detail, DeviceIcon, EventPill, Tag, flag, get, when } from "@/components/security-content"

const PAGE_SIZE = 20

const GROUPS: Record<string, string> = {
  all: "Tous les événements",
  logins: "Connexions / déconnexions",
  tokens: "Tokens",
  keys: "Clés API",
  account: "Compte (mot de passe, 2FA, profil)",
  admin: "Actions des admins sur ce compte",
}

const GROUP_EVENTS: Record<string, string> = {
  logins: "login_success,login_failed,login_locked,logout",
  tokens: "token_refresh,token_refresh_failed",
  keys: "api_key_generated,api_key_viewed",
  account:
    "password_changed,password_change_failed,password_reset,totp_enabled,totp_disabled,totp_failed,otp_sent,profile_sensitive_change,account_registered,account_activated",
  admin: "account_status_changed,account_verification,admin_roles_changed,fee_changed",
}

function describeExtra(extra: AuthEvent["extra"]): string | null {
  if (!extra) return null
  const parts: string[] = []
  if (extra.by_email) parts.push(`par ${extra.by_email}`)
  if (extra.from !== undefined || extra.to !== undefined) parts.push(`${fmt(extra.from)} → ${fmt(extra.to)}`)
  if (extra.status) parts.push(`statut : ${fmt(extra.status)}`)
  if (extra.reason) parts.push(`motif : ${fmt(extra.reason)}`)
  if (extra.public_key) parts.push(`clé publique ${String(extra.public_key).slice(0, 12)}…`)
  if (extra.changes && typeof extra.changes === "object") {
    Object.entries(extra.changes as Record<string, { from: unknown; to: unknown }>).forEach(([k, v]) =>
      parts.push(`${k} : ${fmt(v?.from)} → ${fmt(v?.to)}`),
    )
  }
  return parts.length ? parts.join(" · ") : null
}

const fmt = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : Array.isArray(v) ? v.join(", ") || "—" : String(v))

export function UserSecurityLog({ userId }: { userId: string }) {
  const [group, setGroup] = useState("all")
  const [success, setSuccess] = useState("all")
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<string | null>(null)
  const [data, setData] = useState<{ count: number; results: AuthEvent[] } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      setData(
        await get<{ count: number; results: AuthEvent[] }>("auth-events", {
          user_id: userId,
          page,
          page_size: PAGE_SIZE,
          event: group === "all" ? undefined : GROUP_EVENTS[group],
          success,
        }),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible")
    } finally {
      setLoading(false)
    }
  }, [userId, page, group, success])

  useEffect(() => {
    load()
  }, [load])

  const lastLogin = data?.results.find((e) => e.event === "login_success")

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            Journal de sécurité
          </CardTitle>
          <CardDescription>
            Connexions, tokens, clés API, mot de passe, 2FA et actions des admins sur ce compte, avec IP, appareil et lieu.
            {lastLogin && group === "all" && page === 1 && (
              <> Dernière connexion : {when(lastLogin.created_at)} depuis {lastLogin.ip_address || "IP inconnue"}.</>
            )}
          </CardDescription>
        </div>
        <div className="flex gap-2">
          <Select value={group} onValueChange={(v) => { setGroup(v); setPage(1) }}>
            <SelectTrigger className="w-60"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(GROUPS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={success} onValueChange={(v) => { setSuccess(v); setPage(1) }}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous</SelectItem>
              <SelectItem value="true">Réussis</SelectItem>
              <SelectItem value="false">Refusés</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={load} disabled={loading} aria-label="Rafraîchir">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}
        {!data ? (
          !error && <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : data.results.length === 0 ? (
          <EmptyState title="Aucun événement" hint="Rien d'enregistré pour ce compte avec ces filtres." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Événement</TableHead>
                    <TableHead>IP · lieu</TableHead>
                    <TableHead>Appareil</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.results.map((e) => {
                    const extra = describeExtra(e.extra)
                    return (
                      <Fragment key={e.id}>
                        <TableRow
                          className={`cursor-pointer ${!e.success ? "bg-red-50/40 dark:bg-red-500/5" : ""}`}
                          onClick={() => setOpen(open === e.id ? null : e.id)}
                        >
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{when(e.created_at)}</TableCell>
                          <TableCell>
                            <EventPill e={e} />
                            {e.reason && <p className="mt-1 text-[11px] text-muted-foreground">{e.reason}</p>}
                            {extra && <p className="mt-1 text-[11px] text-muted-foreground">{extra}</p>}
                            <div className="mt-1 flex flex-wrap gap-1">
                              {e.is_new_country && <Tag tone="red">Nouveau pays</Tag>}
                              {e.is_new_device && <Tag tone="amber">Nouvel appareil</Tag>}
                              {e.recent_failures >= 3 && <Tag tone="red">{e.recent_failures} échecs récents</Tag>}
                            </div>
                          </TableCell>
                          <TableCell>
                            <p className="font-mono text-xs">{e.ip_address || "—"}</p>
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                              <MapPin className="h-3 w-3" />
                              {flag(e.country_code)} {[e.city, e.country || e.country_code].filter(Boolean).join(", ") || "Lieu inconnu"}
                            </p>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <DeviceIcon device={e.device} />
                              <div>
                                <p className="text-sm">{e.browser || "—"} {e.browser_version ? e.browser_version.split(".")[0] : ""}</p>
                                <p className="text-xs text-muted-foreground">{e.os || e.device || "—"}</p>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                        {open === e.id && (
                          <TableRow>
                            <TableCell colSpan={4} className="bg-muted/30">
                              <dl className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                                <Detail k="User-Agent complet" v={e.user_agent} wide />
                                <Detail k="Chaîne X-Forwarded-For" v={e.forwarded_for} />
                                <Detail k="Région" v={e.region} />
                                <Detail
                                  k="Coordonnées"
                                  v={e.latitude && e.longitude ? `${e.latitude}, ${e.longitude}` : null}
                                  href={e.latitude && e.longitude ? `https://www.openstreetmap.org/?mlat=${e.latitude}&mlon=${e.longitude}#map=11/${e.latitude}/${e.longitude}` : undefined}
                                />
                                <Detail k="Empreinte du token" v={e.token_fingerprint} />
                                <Detail k="Email" v={e.email} />
                                {e.extra && <Detail k="Détails" v={JSON.stringify(e.extra)} wide />}
                              </dl>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
            <Pager page={page} pageSize={PAGE_SIZE} count={data.count} onPage={setPage} />
          </>
        )}
      </CardContent>
    </Card>
  )
}
