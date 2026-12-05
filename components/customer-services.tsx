"use client"

import { useCallback, useEffect, useState } from "react"
import { Bitcoin, CreditCard, Loader2 } from "lucide-react"
import { smartFetch } from "@/utils/auth"
import { ApiError } from "@/lib/cards-api"
import { ConfirmAction, ErrorBanner, Panel } from "@/components/cards/cards-ui"
import { Switch } from "@/components/ui/switch"

interface Services {
  customer_id: string
  cards: boolean
  crypto: boolean
}

type Service = "cards" | "crypto"

const LABELS: Record<Service, { title: string; hint: string; Icon: typeof CreditCard }> = {
  cards: { title: "Carte", hint: "Création et gestion de cartes virtuelles (Maplerad).", Icon: CreditCard },
  crypto: { title: "Crypto", hint: "Dépôts et envois crypto, chez le prestataire choisi (PAL ou Maplerad).", Icon: Bitcoin },
}

async function request(customerId: string, init: RequestInit = {}): Promise<Services> {
  const url = `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/admin/customers-config/${encodeURIComponent(customerId)}/services/`
  const res = await smartFetch(url, init)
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

/** Services autorisés pour un client (fiche client) : Carte et Crypto. */
export function CustomerServices({ customerId }: { customerId: string }) {
  const [data, setData] = useState<Services | null>(null)
  const [error, setError] = useState("")
  const [pending, setPending] = useState<{ service: Service; value: boolean } | null>(null)

  const load = useCallback(async () => {
    setError("")
    try {
      setData(await request(customerId))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible")
    }
  }, [customerId])

  useEffect(() => {
    load()
  }, [load])

  return (
    <>
      {error && <ErrorBanner message={error} onRetry={load} />}
      <Panel title="Services" description="Opérations autorisées pour ce client.">
        {!data ? (
          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <div className="divide-y">
            {(Object.keys(LABELS) as Service[]).map((service) => {
              const { title, hint, Icon } = LABELS[service]
              return (
                <div key={service} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="flex items-start gap-3">
                    <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">{title}</p>
                      <p className="text-xs text-muted-foreground">{hint}</p>
                    </div>
                  </div>
                  <Switch
                    checked={data[service]}
                    onCheckedChange={(value) => setPending({ service, value })}
                    aria-label={title}
                  />
                </div>
              )
            })}
          </div>
        )}
      </Panel>

      <ConfirmAction
        open={pending !== null}
        onOpenChange={(v) => !v && setPending(null)}
        title={pending ? `${pending.value ? "Activer" : "Désactiver"} : ${LABELS[pending.service].title}` : ""}
        description={
          pending?.value
            ? "Le client pourra faire ces opérations immédiatement."
            : "Les nouvelles opérations de ce type seront refusées pour ce client."
        }
        confirmLabel="Confirmer"
        destructive={pending?.value === false}
        requireReason={false}
        onConfirm={async ({ totp }) => {
          if (!pending) return
          const headers: Record<string, string> = { "Content-Type": "application/json" }
          if (totp) headers["X-TOTP-Code"] = totp
          setData(await request(customerId, {
            method: "PUT",
            headers,
            body: JSON.stringify({ [pending.service]: pending.value }),
          }))
          setPending(null)
        }}
      />
    </>
  )
}
