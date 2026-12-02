"use client"

import React, { useCallback, useEffect, useState } from "react"
import { smartFetch } from "@/utils/auth"
import { ApiError } from "@/lib/cards-api"
import { ConfirmAction } from "@/components/cards/cards-ui"
import { Badge } from "@/components/ui/badge"
import { CustomerPicker, customerLabel, type CustomerOption } from "@/components/customer-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

const URL = `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/admin/crypto-provider/`

const CHOICES = [
  { value: "maplerad", label: "Maplerad", hint: "Dépôts USDT et USDC. Envois sur Solana." },
  { value: "pal", label: "PAL", hint: "Dépôts et envois USDT." },
  { value: "", label: "Les deux", hint: "Aucune restriction." },
]

interface CryptoOperator {
  uid: string
  operator_code: string
  operator_name: string
  currency: string
  provider: string
  is_active: boolean
  environment: string | null
  has_secret_key: boolean | null
  has_webhook_secret: boolean | null
}

interface CryptoProviderData {
  provider: string
  customers: string[]
  operators: CryptoOperator[]
}

async function request(init: { method: string; headers?: Record<string, string>; body?: string }): Promise<CryptoProviderData> {
  const res = await smartFetch(URL, init)
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const error = typeof data?.error === "string" ? data.error : undefined
    throw new ApiError(
      data?.message || error || data?.detail || `Erreur ${res.status}`,
      res.status,
      data?.code || (error?.startsWith("totp") ? error : undefined),
      data,
    )
  }
  return data
}

/** Prestataire utilisé pour les nouvelles opérations crypto de tous les partenaires. */
export function CryptoProviderCard({ refreshKey }: { refreshKey?: unknown }) {
  const [data, setData] = useState<CryptoProviderData | null>(null)
  const [error, setError] = useState("")
  // Action en attente de confirmation (+ 2FA si activée)
  const [pending, setPending] = useState<{ title: string; body: Record<string, unknown> } | null>(null)
  const [secretKey, setSecretKey] = useState("")
  const [webhookSecret, setWebhookSecret] = useState("")
  const [customer, setCustomer] = useState<CustomerOption | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [editKeys, setEditKeys] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await request({ method: "GET" }))
      setError("")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible")
    }
  }, [])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  const maplerad = (data?.operators || []).filter((o) => o.provider === "maplerad")
  const missingKeys = maplerad.some((o) => !o.has_secret_key || !o.has_webhook_secret)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Opérations crypto</CardTitle>
        <CardDescription>
          Prestataire des nouveaux dépôts et envois crypto, pour tous les clients. Les opérations en cours restent chez leur prestataire.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {data && (
          <>
            <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Prestataire crypto">
              {CHOICES.map((c) => {
                const active = data.provider === c.value
                return (
                  <Button
                    key={c.value || "all"}
                    type="button"
                    variant={active ? "default" : "outline"}
                    aria-pressed={active}
                    className="h-auto flex-col items-start whitespace-normal py-3 text-left"
                    onClick={() => !active && setPending({ title: `Crypto : utiliser ${c.label}`, body: { provider: c.value } })}
                  >
                    <span className="font-semibold">{c.label}</span>
                    <span className="text-xs font-normal opacity-80">{c.hint}</span>
                  </Button>
                )
              })}
            </div>
            {data.provider === "maplerad" && (missingKeys || editKeys) && (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">Connecter Maplerad</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="crypto-secret">Clé secrète</Label>
                    <Input id="crypto-secret" type="password" autoComplete="new-password" value={secretKey} onChange={(e) => setSecretKey(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="crypto-webhook">Secret webhook</Label>
                    <Input id="crypto-webhook" type="password" autoComplete="new-password" value={webhookSecret} onChange={(e) => setWebhookSecret(e.target.value)} />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Adresse à coller chez Maplerad (webhook) :{" "}
                  <code className="break-all">{`${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/webhooks/maplerad/`}</code>
                </p>
                <Button
                  size="sm"
                  disabled={!secretKey.trim() && !webhookSecret.trim()}
                  onClick={() => setPending({ title: "Enregistrer les clés Maplerad", body: { secret_key: secretKey, webhook_secret: webhookSecret } })}
                >
                  Enregistrer
                </Button>
              </div>
            )}
            {data.provider === "maplerad" && maplerad.length > 0 && !missingKeys && !editKeys && (
              <div className="flex items-center gap-2 text-sm">
                <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Clés Maplerad enregistrées</Badge>
                {maplerad[0].environment === "sandbox" && <Badge variant="secondary">Mode test (sandbox)</Badge>}
                <Button size="sm" variant="ghost" onClick={() => setEditKeys(true)}>Changer les clés</Button>
              </div>
            )}
            {data.operators.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Clients autorisés à utiliser la crypto</p>
                {data.customers.length === 0 && <p className="text-sm text-muted-foreground">Aucun client pour le moment.</p>}
                <div className="flex flex-wrap gap-2">
                  {data.customers.map((id) => (
                    <Badge key={id} variant="outline" className="gap-2">
                      {names[id] || `Client ${id.slice(0, 8)}`}
                      <button
                        type="button"
                        className="text-red-600"
                        onClick={() => setPending({ title: "Retirer la crypto à ce client", body: { customer_id: id, allowed: false } })}
                      >
                        Retirer
                      </button>
                    </Badge>
                  ))}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:max-w-lg">
                  <CustomerPicker value={customer} onChange={setCustomer} exclude={data.customers} />
                  <Button
                    disabled={!customer}
                    onClick={() =>
                      customer &&
                      setPending({ title: `Autoriser ${customerLabel(customer)}`, body: { customer_id: customer.customer_id, allowed: true } })
                    }
                  >
                    Autoriser
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
      <ConfirmAction
        open={pending !== null}
        onOpenChange={(v) => !v && setPending(null)}
        title={pending?.title || ""}
        description="Le changement est visible dans les applications des clients en quelques minutes."
        confirmLabel="Confirmer"
        requireReason={false}
        onConfirm={async ({ totp }) => {
          const headers: Record<string, string> = { "Content-Type": "application/json" }
          if (totp) headers["X-TOTP-Code"] = totp
          setData(await request({ method: "PUT", headers, body: JSON.stringify(pending?.body || {}) }))
          if (pending?.body.secret_key || pending?.body.webhook_secret) {
            setSecretKey("")
            setWebhookSecret("")
            setEditKeys(false)
          }
          if (customer && pending?.body.customer_id === customer.customer_id) {
            setNames((n) => ({ ...n, [customer.customer_id]: customerLabel(customer) }))
            setCustomer(null)
          }
        }}
      />
    </Card>
  )
}
