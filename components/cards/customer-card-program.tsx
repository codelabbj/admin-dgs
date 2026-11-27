"use client"

import { useCallback, useEffect, useState } from "react"
import { CreditCard, Loader2, Pencil, RotateCcw, SlidersHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cardsApi, type Program } from "@/lib/cards-api"
import type { CustomerOption } from "@/components/customer-picker"
import { ConfirmAction, ErrorBanner, Panel } from "./cards-ui"
import { EnabledBadge, ProgramDialog, ProgramSummary, SecretDialog, WebhookRow } from "./programs-content"

/** Programme carte d'un client (fiche client) : défaut ou personnalisé, modifiable sur place. */
export function CustomerCardProgram({ customer }: { customer: CustomerOption }) {
  const [data, setData] = useState<{ source: "default" | "custom"; program: Program } | null>(null)
  const [error, setError] = useState("")
  const [editing, setEditing] = useState<{ program: Partial<Program>; isNew: boolean } | null>(null)
  const [resetting, setResetting] = useState(false)
  const [rotating, setRotating] = useState(false)
  const [secret, setSecret] = useState<{ customer_id: string; value: string } | null>(null)

  const load = useCallback(async () => {
    setError("")
    try {
      setData(await cardsApi(`programs/customer/${encodeURIComponent(customer.customer_id)}/`))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible")
    }
  }, [customer.customer_id])

  useEffect(() => {
    load()
  }, [load])

  const isCustom = data?.source === "custom"

  return (
    <>
      {error && <ErrorBanner message={error} onRetry={load} />}
      <Panel
        title="Programme carte"
        description={
          !data
            ? "Chargement…"
            : isCustom
              ? `Programme personnalisé · ${data.program.cards_alive} carte(s) vivante(s)`
              : `Programme par défaut (commun à tous les partenaires) · ${data.program.cards_alive ?? 0} carte(s) vivante(s)`
        }
        actions={
          data && (
            <>
              <EnabledBadge enabled={data.program.enabled} />
              {isCustom ? (
                <>
                  <Button size="sm" variant="outline" className="h-7" onClick={() => setEditing({ program: data.program, isNew: false })}>
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />Modifier
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7" onClick={() => setResetting(true)}>
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />Revenir au défaut
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7"
                  onClick={() => setEditing({ program: { ...data.program, customer_id: customer.customer_id }, isNew: true })}
                >
                  <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />Personnaliser
                </Button>
              )}
            </>
          )
        }
      >
        {!data ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <>
            {!isCustom && (
              <p className="flex items-center gap-2 border-b px-4 py-2 text-xs text-muted-foreground">
                <CreditCard className="h-3.5 w-3.5" />
                Ce client suit le programme par défaut. « Personnaliser » crée un programme propre à ce client, pré-rempli avec ces valeurs.
              </p>
            )}
            <ProgramSummary p={data.program} />
            {isCustom && <WebhookRow p={data.program} onRotate={() => setRotating(true)} />}
          </>
        )}
      </Panel>

      {editing && (
        <ProgramDialog
          initial={editing.program}
          isNew={editing.isNew}
          fixedCustomer={customer}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await load()
          }}
        />
      )}

      <ConfirmAction
        open={resetting}
        onOpenChange={setResetting}
        title="Revenir au programme par défaut"
        description="Le programme personnalisé de ce client est supprimé : il applique à nouveau le prix, les frais et les limites du programme par défaut."
        confirmLabel="Revenir au défaut"
        destructive
        requireReason={false}
        onConfirm={async ({ totp }) => {
          await cardsApi(`programs/${encodeURIComponent(customer.customer_id)}/`, { method: "DELETE", totp })
          setResetting(false)
          await load()
        }}
      />

      <ConfirmAction
        open={rotating}
        onOpenChange={setRotating}
        title="Générer un secret de signature"
        description="L'ancien secret cesse immédiatement de fonctionner : le partenaire doit mettre à jour sa configuration sans délai, sinon ses webhooks seront rejetés."
        confirmLabel="Générer"
        requireReason={false}
        onConfirm={async ({ totp }) => {
          const res = await cardsApi<{ customer_id: string; webhook_signing_secret: string }>(
            `programs/${encodeURIComponent(customer.customer_id)}/webhook-secret/`,
            { method: "POST", totp },
          )
          setSecret({ customer_id: res.customer_id, value: res.webhook_signing_secret })
          setRotating(false)
          await load()
        }}
      />
      <SecretDialog secret={secret} onClose={() => setSecret(null)} />
    </>
  )
}
