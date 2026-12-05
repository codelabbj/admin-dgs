"use client"

import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ArrowLeft, User, CreditCard, Settings, Shield, Globe, Calendar, DollarSign, Loader2, AlertCircle, FileText, Download } from "lucide-react"
import { smartFetch } from "@/utils/auth"
import { CustomerCardProgram } from "@/components/cards/customer-card-program"
import { CustomerServices } from "@/components/customer-services"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"

// Interface pour les données utilisateur (depuis l'API users)
interface UserData {
  id: string
  gerant_doc: string | null
  trade_commerce: string | null
}

// Interface pour les données client détaillées
interface CustomerDetails {
  customer_id: string
  uid: string
  is_active: boolean
  webhook_url: string | null
  payin_fee_rate: string
  payout_fee_rate: string
  bank_transfer_fee_rate?: string
  payin_fee_mode?: string
  payout_fee_mode?: string
  bank_transfer_fee_mode?: string
  use_fixed_fees: boolean
  payin_fee_fixed: string | null
  payout_fee_fixed: string | null
  bank_transfer_fee_fixed?: string | null
  payin_fee_base?: number
  payout_fee_base?: number
  bank_transfer_fee_base?: number
  daily_payin_limit: string | null
  daily_payout_limit: string | null
  monthly_payin_limit: string | null
  monthly_payout_limit: string | null
  ip_whitelist: string[] | null
  require_ip_whitelist: boolean
  notes: string
  created_at: string
  grpc_info: {
    email: string
    entreprise_name: string
    phone: string
    first_name?: string
    last_name?: string
    is_verify: boolean
    is_block: boolean
    account_status: string
  }
  account: {
    balance: number
    total_payin: number
    total_payout: number
    total_fees_paid: number
    paid_commission?: number
    unpaid_commission?: number
  } | null
  wallets?: {
    uid: string
    currency_code: string
    currency_name?: string
    currency_symbol?: string
    balance: number
    formatted_balance: string
    is_default: boolean
    is_active: boolean
    is_frozen: boolean
  }[]
  default_currency?: string
  paid_commission?: number
  unpaid_commission?: number
  total_commission?: number
  paid_commissions_by_currency?: { currency: string; count: number; total: number }[]
  unpaid_commissions_by_currency?: { currency: string; count: number; total: number }[]
  commissions_by_currency?: {
    currency: string
    paid: number
    unpaid: number
    paid_count: number
    unpaid_count: number
  }[]
}

// Fonction pour traduire le statut du compte
const translateAccountStatus = (status: string | undefined): string => {
  if (!status) return "Non spécifié"
  
  const statusMap: Record<string, string> = {
    'ACTIVE': 'Actif',
    'VERIFY': 'Vérifié',
    'PENDING': 'En attente',
    'INACTIVE': 'Inactif',
    'SUSPENDED': 'Suspendu',
    'BLOCKED': 'Bloqué',
    'CANCELLED': 'Annulé',
  }
  
  return statusMap[status.toUpperCase()] || status
}

export default function CustomerDetails({ params }: { params: { id: string } }) {
  const router = useRouter()
  const customerId = params.id
  
  // États pour la gestion des données
  const [customer, setCustomer] = useState<CustomerDetails | null>(null)
  const [userData, setUserData] = useState<UserData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [editLoading, setEditLoading] = useState(false)
  
  // États pour le formulaire d'édition
  const [editForm, setEditForm] = useState({
    is_active: false,
    webhook_url: "",
    payin_fee_rate: "",
    payout_fee_rate: "",
    bank_transfer_fee_rate: "",
    payin_fee_mode: "percentage",
    payout_fee_mode: "percentage",
    bank_transfer_fee_mode: "percentage",
    payin_fee_fixed: "",
    payout_fee_fixed: "",
    bank_transfer_fee_fixed: "",
    payin_fee_base: "0",
    payout_fee_base: "0",
    bank_transfer_fee_base: "0",
    use_fixed_fees: false,
    ip_whitelist: [] as string[],
    require_ip_whitelist: false,
    notes: ""
  })
  const [ipInput, setIpInput] = useState("")
  const [walletsLoading, setWalletsLoading] = useState(false)

  // Fonction pour récupérer les détails du client
  const fetchCustomerDetails = async () => {
    try {
      setLoading(true)
      setError(null)
      
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL
      if (!baseUrl) {
        throw new Error("Base URL not configured")
      }

      const response = await smartFetch(`${baseUrl}/api/v2/admin/customers-config/${customerId}/`)
      
      if (!response.ok) {
        try {
          const errorData = await response.json()
          const errorMessage = errorData.detail || errorData.message || errorData.error || `Erreur ${response.status}`
          throw new Error(errorMessage)
        } catch (parseError) {
          throw new Error(`Erreur ${response.status}: ${response.statusText}`)
        }
      }

      const data = await response.json()
      setCustomer(data)
      
      // Initialiser le formulaire d'édition
      setEditForm({
        is_active: data.is_active,
        webhook_url: data.webhook_url || "",
        payin_fee_rate: data.payin_fee_rate,
        payout_fee_rate: data.payout_fee_rate,
        bank_transfer_fee_rate: data.bank_transfer_fee_rate || "1.5",
        payin_fee_mode: data.payin_fee_mode || (data.use_fixed_fees ? "fixed" : "percentage"),
        payout_fee_mode: data.payout_fee_mode || (data.use_fixed_fees ? "fixed" : "percentage"),
        bank_transfer_fee_mode: data.bank_transfer_fee_mode || (data.use_fixed_fees ? "fixed" : "percentage"),
        payin_fee_fixed: data.payin_fee_fixed || "",
        payout_fee_fixed: data.payout_fee_fixed || "",
        bank_transfer_fee_fixed: data.bank_transfer_fee_fixed || "",
        payin_fee_base: String(data.payin_fee_base ?? 0),
        payout_fee_base: String(data.payout_fee_base ?? 0),
        bank_transfer_fee_base: String(data.bank_transfer_fee_base ?? 0),
        use_fixed_fees: data.use_fixed_fees,
        ip_whitelist: data.ip_whitelist || [],
        require_ip_whitelist: data.require_ip_whitelist,
        notes: data.notes || ""
      })
    } catch (err) {
      console.error("Error fetching customer details:", err)
      const errorMessage = err instanceof Error ? err.message : "Erreur lors du chargement des détails du client"
      setError(errorMessage)
    } finally {
      setLoading(false)
    }
  }

  // Fonction pour récupérer les données utilisateur depuis l'API users
  const fetchUserData = async () => {
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL
      if (!baseUrl) {
        throw new Error("Base URL not configured")
      }

      // Fetch user data from the users API
      const response = await smartFetch(`${baseUrl}/v1/api/users`)
      
      if (!response.ok) {
        console.warn('Could not fetch user data:', response.status)
        return
      }

      const data = await response.json()
      
      // Handle different response structures
      let users: any[] = []
      if (Array.isArray(data)) {
        users = data
      } else if (data && Array.isArray(data.data)) {
        users = data.data
      } else if (data && Array.isArray(data.results)) {
        users = data.results
      }

      // Find the user with matching ID
      const foundUser = users.find((user: any) => user.id === customerId)
      
      if (foundUser) {
        setUserData({
          id: foundUser.id,
          gerant_doc: foundUser.gerant_doc || null,
          trade_commerce: foundUser.trade_commerce || null
        })
      }
    } catch (err) {
      console.error("Error fetching user data:", err)
      // Don't throw error, just log it as this is optional data
    }
  }

  // Fonction pour mettre à jour les informations du client
  const initCustomerWallets = async () => {
    try {
      setWalletsLoading(true)
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL
      if (!baseUrl) throw new Error("Base URL not configured")
      const response = await smartFetch(
        `${baseUrl}/api/v2/admin/customers-config/${customerId}/wallets/initialize/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      )
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || `Erreur ${response.status}`)
      }
      await fetchCustomerDetails()
    } catch (err) {
      console.error("Error initializing wallets:", err)
      setError(err instanceof Error ? err.message : "Erreur init wallets")
    } finally {
      setWalletsLoading(false)
    }
  }

  // Fonction pour mettre à jour les informations du client
  const updateCustomer = async () => {
    try {
      setEditLoading(true)
      setError(null)

      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL
      if (!baseUrl) {
        throw new Error("Base URL not configured")
      }

      const payload = {
        customer_id: customerId,
        is_active: editForm.is_active,
        webhook_url: editForm.webhook_url || null,
        payin_fee_rate: editForm.payin_fee_rate,
        payout_fee_rate: editForm.payout_fee_rate,
        bank_transfer_fee_rate: editForm.bank_transfer_fee_rate || "1.5",
        payin_fee_mode: editForm.payin_fee_mode,
        payout_fee_mode: editForm.payout_fee_mode,
        bank_transfer_fee_mode: editForm.bank_transfer_fee_mode,
        payin_fee_fixed: editForm.payin_fee_fixed ? parseInt(editForm.payin_fee_fixed) : null,
        payout_fee_fixed: editForm.payout_fee_fixed ? parseInt(editForm.payout_fee_fixed) : null,
        bank_transfer_fee_fixed: editForm.bank_transfer_fee_fixed ? parseInt(editForm.bank_transfer_fee_fixed) : null,
        payin_fee_base: parseInt(editForm.payin_fee_base) || 0,
        payout_fee_base: parseInt(editForm.payout_fee_base) || 0,
        bank_transfer_fee_base: parseInt(editForm.bank_transfer_fee_base) || 0,
        use_fixed_fees:
          editForm.payin_fee_mode === "fixed" &&
          editForm.payout_fee_mode === "fixed" &&
          editForm.bank_transfer_fee_mode === "fixed",
        ip_whitelist: editForm.ip_whitelist,
        require_ip_whitelist: editForm.require_ip_whitelist,
        notes: editForm.notes
      }

      const response = await smartFetch(`${baseUrl}/api/v2/admin/customers-config/${customerId}/config/`, {
        method: "PUT",
        body: JSON.stringify(payload)
      })

      if (!response.ok) {
        try {
          const errorData = await response.json()
          const errorMessage = errorData.detail || errorData.message || errorData.error || `Erreur ${response.status}`
          throw new Error(errorMessage)
        } catch (parseError) {
        throw new Error(`Erreur ${response.status}: ${response.statusText}`)
      }
      }

      const data = await response.json()
      setCustomer(data)
      setIsEditModalOpen(false)

    } catch (err) {
      console.error("Error updating customer:", err)
      const errorMessage = err instanceof Error ? err.message : "Erreur lors de la mise à jour"
      setError(errorMessage)
    } finally {
      setEditLoading(false)
    }
  }

  // Fonction pour ajouter une IP à la whitelist
  const addIpToWhitelist = () => {
    if (ipInput.trim() && !editForm.ip_whitelist.includes(ipInput.trim())) {
      setEditForm(prev => ({
        ...prev,
        ip_whitelist: [...prev.ip_whitelist, ipInput.trim()]
      }))
      setIpInput("")
    }
  }

  // Fonction pour supprimer une IP de la whitelist
  const removeIpFromWhitelist = (ip: string) => {
    setEditForm(prev => ({
      ...prev,
      ip_whitelist: prev.ip_whitelist.filter(i => i !== ip)
    }))
  }

  // Fonction pour ouvrir un document
  const openDocument = (url: string | null) => {
    if (!url) return
    
    // Si c'est une URL complète, l'ouvrir directement
    if (url.startsWith('http://') || url.startsWith('https://')) {
      window.open(url, '_blank')
    } else {
      // Sinon, construire l'URL complète avec le baseUrl
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL
      if (baseUrl) {
        const fullUrl = url.startsWith('/') 
          ? `${baseUrl}${url}` 
          : `${baseUrl}/${url}`
        window.open(fullUrl, '_blank')
      } else {
        window.open(url, '_blank')
      }
    }
  }

  // Charger les détails du client au montage
  useEffect(() => {
    fetchCustomerDetails().then(() => {
      // Fetch user data after customer details are loaded
      fetchUserData()
    })
  }, [customerId])

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin text-crimson-600" />
          <span className="ml-2 text-neutral-600 dark:text-neutral-400">Chargement des détails du client...</span>
        </div>
      </DashboardLayout>
    )
  }

  if (error) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-8">
          <div className="text-center max-w-md">
            <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl mb-4">
              <p className="text-red-800 dark:text-red-200 font-medium mb-2">⚠️ Erreur lors du chargement</p>
              <p className="text-sm text-red-700 dark:text-red-300 break-words">{error}</p>
            </div>
            <Button 
              onClick={fetchCustomerDetails} 
              className="bg-crimson-600 hover:bg-crimson-700 text-white"
            >
              🔄 Réessayer
            </Button>
          </div>
        </div>
      </DashboardLayout>
    )
  }

  if (!customer) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-8">
          <div className="text-center">
            <AlertCircle className="h-12 w-12 text-neutral-400 mx-auto mb-4" />
            <p className="text-neutral-600 dark:text-neutral-400">Client non trouvé</p>
          </div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* En-tête */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <Button
              variant="ghost"
              onClick={() => router.back()}
              className="rounded-xl"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Retour
            </Button>
            <div>
              <h1 className="text-2xl sm:text-4xl font-bold text-neutral-900 dark:text-white mb-2">
                {`${customer.grpc_info?.first_name || ""} ${customer.grpc_info?.last_name || ""}`.trim()
                  || customer.grpc_info?.entreprise_name
                  || customer.grpc_info?.email
                  || "Détails du Client"}
              </h1>
              <p className="text-neutral-600 dark:text-neutral-400 text-lg">
                {customer.grpc_info?.entreprise_name &&
                `${customer.grpc_info?.first_name || ""} ${customer.grpc_info?.last_name || ""}`.trim()
                  ? customer.grpc_info.entreprise_name
                  : customer.grpc_info?.email || ""}
              </p>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <Button
              onClick={() => setIsEditModalOpen(true)}
              className="bg-crimson-600 hover:bg-crimson-700 text-white rounded-xl"
            >
              <Settings className="h-4 w-4 mr-2" />
              Modifier
            </Button>
                </div>
              </div>

        {/* Informations générales */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Informations du client */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="bg-white/80 dark:bg-neutral-900/80 border-slate-200 dark:border-neutral-700 shadow-sm rounded-xl">
              <CardHeader className="border-b border-slate-200 dark:border-neutral-700">
                <CardTitle className="text-lg font-bold text-neutral-900 dark:text-white flex items-center">
                  <User className="h-5 w-5 mr-2 text-crimson-600" />
                  Informations du Client
                </CardTitle>
               </CardHeader>
              <CardContent className="p-4 sm:p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Nom complet</label>
                    <p className="text-neutral-900 dark:text-white text-sm">
                      {`${customer.grpc_info?.first_name || ""} ${customer.grpc_info?.last_name || ""}`.trim()
                        || customer.grpc_info?.entreprise_name
                        || "Non spécifié"}
                    </p>
                 </div>
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Email</label>
                    <p className="text-neutral-900 dark:text-white text-sm">{customer.grpc_info?.email || "Non spécifié"}</p>
                     </div>
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Statut</label>
                    <div className="mt-1">
                      <Badge className={customer.is_active ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}>
                        {customer.is_active ? "Actif" : "Inactif"}
                  </Badge>
                  </div>
              </div>
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Date de création</label>
                    <p className="text-neutral-900 dark:text-white text-sm">
                      {new Date(customer.created_at).toLocaleDateString('fr-FR', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
            </div>
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Webhook URL</label>
                    <p className="text-neutral-900 dark:text-white text-sm break-all">
                      {customer.webhook_url || "Non configuré"}
                    </p>
                </div>
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Notes</label>
                    <p className="text-neutral-900 dark:text-white text-sm whitespace-pre-wrap">
                      {customer.notes || "Aucune note"}
                    </p>
                  </div>
                  
                  {/* Informations GRPC */}
                  <div className="md:col-span-2 border-t border-slate-200 dark:border-neutral-700 pt-6 mt-2">
                    {/* <h4 className="text-md font-semibold text-neutral-900 dark:text-white mb-4 flex items-center">
                      <Globe className="h-4 w-4 mr-2 text-crimson-600" />
                      Informations GRPC
                    </h4> */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Email</label>
                        <p className="text-neutral-900 dark:text-white text-sm">{customer.grpc_info?.email || "Non spécifié"}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Entreprise</label>
                        <p className="text-neutral-900 dark:text-white text-sm">
                          {customer.grpc_info?.entreprise_name || "Non spécifié"}
                        </p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Téléphone</label>
                        <p className="text-neutral-900 dark:text-white text-sm">
                          {customer.grpc_info?.phone || "Non spécifié"}
                        </p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Statut du compte</label>
                        <div className="mt-1">
                          <Badge className={
                            customer.grpc_info?.account_status?.toUpperCase() === 'ACTIVE' || customer.grpc_info?.account_status?.toUpperCase() === 'VERIFY' ? "bg-green-100 text-green-800" :
                            customer.grpc_info?.account_status?.toUpperCase() === 'PENDING' ? "bg-yellow-100 text-yellow-800" :
                            customer.grpc_info?.account_status?.toUpperCase() === 'BLOCKED' || customer.grpc_info?.account_status?.toUpperCase() === 'SUSPENDED' ? "bg-red-100 text-red-800" :
                            customer.grpc_info?.account_status?.toUpperCase() === 'INACTIVE' ? "bg-gray-100 text-gray-800" :
                            "bg-gray-100 text-gray-800"
                          }>
                            {translateAccountStatus(customer.grpc_info?.account_status)}
                          </Badge>
                        </div>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Vérifié</label>
                        <div className="mt-1">
                          <Badge className={customer.grpc_info?.is_verify ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}>
                            {customer.grpc_info?.is_verify ? "Oui" : "Non"}
                          </Badge>
                        </div>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Bloqué</label>
                        <div className="mt-1">
                          <Badge className={customer.grpc_info?.is_block ? "bg-red-100 text-red-800" : "bg-green-100 text-green-800"}>
                            {customer.grpc_info?.is_block ? "Oui" : "Non"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </div>
            </div>
          </CardContent>
        </Card>

            {/* Services autorisés : Carte et Crypto */}
            <CustomerServices customerId={customer.customer_id} />

            {/* Programme carte : défaut ou personnalisé, modifiable ici */}
            <CustomerCardProgram customer={customer} />

            {/* Documents */}
            {(userData?.gerant_doc || userData?.trade_commerce) && (
              <Card className="bg-white/80 dark:bg-neutral-900/80 border-slate-200 dark:border-neutral-700 shadow-sm rounded-xl">
                <CardHeader className="border-b border-slate-200 dark:border-neutral-700">
                  <CardTitle className="text-lg font-bold text-neutral-900 dark:text-white flex items-center">
                    <FileText className="h-5 w-5 mr-2 text-crimson-600" />
                    Documents
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 sm:p-6">
                  <div className="space-y-4">
                    {userData.gerant_doc && (
                      <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-neutral-800 rounded-xl">
                        <div className="flex items-center space-x-3">
                          <FileText className="h-5 w-5 text-crimson-600" />
                          <div>
                            <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
                              Document du Gérant
                            </label>
                            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                              {userData.gerant_doc.length > 50 
                                ? `${userData.gerant_doc.substring(0, 50)}...` 
                                : userData.gerant_doc}
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openDocument(userData.gerant_doc)}
                          className="border-slate-200 dark:border-neutral-700"
                        >
                          <Download className="h-4 w-4 mr-2" />
                          Voir
                        </Button>
                      </div>
                    )}
                    {userData.trade_commerce && (
                      <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-neutral-800 rounded-xl">
                        <div className="flex items-center space-x-3">
                          <FileText className="h-5 w-5 text-crimson-600" />
                          <div>
                            <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
                              Registre de Commerce
                            </label>
                            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                              {userData.trade_commerce.length > 50 
                                ? `${userData.trade_commerce.substring(0, 50)}...` 
                                : userData.trade_commerce}
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openDocument(userData.trade_commerce)}
                          className="border-slate-200 dark:border-neutral-700"
                        >
                          <Download className="h-4 w-4 mr-2" />
                          Voir
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Configuration des frais */}
            <Card className="bg-white/80 dark:bg-neutral-900/80 border-slate-200 dark:border-neutral-700 shadow-sm rounded-xl">
              <CardHeader className="border-b border-slate-200 dark:border-neutral-700">
                <CardTitle className="text-lg font-bold text-neutral-900 dark:text-white flex items-center">
                  <DollarSign className="h-5 w-5 mr-2 text-crimson-600" />
                  Configuration des Frais
                </CardTitle>
             </CardHeader>
              <CardContent className="p-4 sm:p-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {([
                    ["Collecte", customer.payin_fee_mode, customer.payin_fee_rate, customer.payin_fee_fixed, customer.payin_fee_base],
                    ["Retrait", customer.payout_fee_mode, customer.payout_fee_rate, customer.payout_fee_fixed, customer.payout_fee_base],
                    ["Virement", customer.bank_transfer_fee_mode, customer.bank_transfer_fee_rate, customer.bank_transfer_fee_fixed, customer.bank_transfer_fee_base],
                  ] as const).map(([label, mode, rate, fixed, base]) => {
                    const m = mode || (customer.use_fixed_fees ? "fixed" : "percentage")
                    const modeLabel =
                      m === "fixed" ? "Frais fixe" : m === "base_percent" ? "Base + %" : "Pourcentage"
                    return (
                      <div key={label as string} className="space-y-1">
                        <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{label}</label>
                        <Badge className="bg-slate-100 text-slate-800">{modeLabel}</Badge>
                        {(m === "percentage" || m === "base_percent") && (
                          <p className="text-neutral-900 dark:text-white text-sm">{rate ?? "—"}%</p>
                        )}
                        {m === "fixed" && (
                          <p className="text-neutral-900 dark:text-white text-sm">{fixed || "Non configuré"}</p>
                        )}
                        {m === "base_percent" && (
                          <p className="text-neutral-500 text-xs">Base min. : {base ?? 0}</p>
                        )}
                      </div>
                    )
                  })}
               </div>
              </CardContent>
            </Card>

            {/* Limites */}
            <Card className="bg-white/80 dark:bg-neutral-900/80 border-slate-200 dark:border-neutral-700 shadow-sm rounded-xl">
              <CardHeader className="border-b border-slate-200 dark:border-neutral-700">
                <CardTitle className="text-lg font-bold text-neutral-900 dark:text-white flex items-center">
                  <Shield className="h-5 w-5 mr-2 text-crimson-600" />
                  Limites
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 sm:p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                 <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Limite quotidienne Payin</label>
                    <p className="text-neutral-900 dark:text-white text-sm">
                      {customer.daily_payin_limit || "Non configuré"}
                    </p>
                   </div>
                 <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Limite quotidienne Payout</label>
                    <p className="text-neutral-900 dark:text-white text-sm">
                      {customer.daily_payout_limit || "Non configuré"}
                    </p>
                   </div>
                   <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Limite mensuelle Payin</label>
                    <p className="text-neutral-900 dark:text-white text-sm">
                      {customer.monthly_payin_limit || "Non configuré"}
                    </p>
                   </div>
                   <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Limite mensuelle Payout</label>
                    <p className="text-neutral-900 dark:text-white text-sm">
                      {customer.monthly_payout_limit || "Non configuré"}
                    </p>
                   </div>
                 </div>
             </CardContent>
           </Card>

            {/* IP Whitelist */}
            <Card className="bg-white/80 dark:bg-neutral-900/80 border-slate-200 dark:border-neutral-700 shadow-sm rounded-xl">
              <CardHeader className="border-b border-slate-200 dark:border-neutral-700">
                <CardTitle className="text-lg font-bold text-neutral-900 dark:text-white flex items-center">
                  <Shield className="h-5 w-5 mr-2 text-crimson-600" />
                  IP Whitelist
                </CardTitle>
           </CardHeader>
              <CardContent className="p-4 sm:p-6">
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">IP Whitelist requise</label>
                    <div className="mt-1">
                      <Badge className={customer.require_ip_whitelist ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}>
                        {customer.require_ip_whitelist ? "Oui" : "Non"}
                      </Badge>
                 </div>
               </div>
                             <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Adresses IP autorisées</label>
                    <div className="mt-2 space-y-2">
                      {!customer.ip_whitelist || customer.ip_whitelist.length === 0 ? (
                        <p className="text-neutral-500 dark:text-neutral-400 text-sm">Aucune IP configurée</p>
                      ) : (
                        customer.ip_whitelist.map((ip, index) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-neutral-800 rounded-lg">
                            <span className="text-neutral-900 dark:text-white font-mono text-sm">{ip}</span>
                               </div>
                        ))
                      )}
                               </div>
                             </div>
                             </div>
           </CardContent>
         </Card>
          </div>

          {/* Compte et statistiques */}
          <div className="space-y-6">
            {/* Informations du compte */}
            <Card className="bg-white/80 dark:bg-neutral-900/80 border-slate-200 dark:border-neutral-700 shadow-sm rounded-xl">
              <CardHeader className="border-b border-slate-200 dark:border-neutral-700">
                <CardTitle className="text-lg font-bold text-neutral-900 dark:text-white flex items-center">
                  <CreditCard className="h-5 w-5 mr-2 text-crimson-600" />
                  Compte
             </CardTitle>
           </CardHeader>
              <CardContent className="p-4 sm:p-6">
               <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Wallets</label>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={walletsLoading}
                        onClick={initCustomerWallets}
                      >
                        {walletsLoading ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : null}
                        Initialiser
                      </Button>
                    </div>
                    {customer.wallets && customer.wallets.length > 0 ? (
                      <div className="space-y-2">
                        {customer.wallets.map((wallet) => (
                          <div
                            key={wallet.uid}
                            className={`flex items-center justify-between p-3 rounded-xl border ${wallet.is_default ? "border-blue-400 bg-blue-50/50 dark:bg-blue-950/20" : "border-slate-200 dark:border-neutral-700"}`}
                          >
                            <div>
                              <p className="font-semibold text-neutral-900 dark:text-white">
                                {wallet.currency_code}
                                {wallet.is_default ? " · default" : ""}
                              </p>
                              <p className="text-xs text-neutral-500">{wallet.currency_name || wallet.currency_code}</p>
                            </div>
                            <p className="text-lg font-bold text-neutral-900 dark:text-white">
                              {wallet.formatted_balance || `${wallet.balance.toLocaleString()} ${wallet.currency_code}`}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-neutral-500">Aucun wallet — cliquez Initialiser</p>
                    )}
                  </div>
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Solde legacy (XOF)</label>
                    <p className="text-2xl font-bold text-neutral-900 dark:text-white">
                      {customer.account?.balance?.toLocaleString() || "0"} XOF
                    </p>
                       </div>
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Total Payin</label>
                    <p className="text-lg font-semibold text-green-600 dark:text-green-400">
                      {customer.account?.total_payin?.toLocaleString() || "0"} XOF
                    </p>
                       </div>
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Total Payout</label>
                    <p className="text-lg font-semibold text-blue-600 dark:text-blue-400">
                      {customer.account?.total_payout?.toLocaleString() || "0"} XOF
                    </p>
                       </div>
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Total des frais payés</label>
                    <p className="text-lg font-semibold text-orange-600 dark:text-orange-400">
                      {customer.account?.total_fees_paid?.toLocaleString() || "0"} XOF
                    </p>
                       </div>
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Commissions encaissées</label>
                    <div className="space-y-1 mt-1">
                      {(customer.paid_commissions_by_currency?.length
                        ? customer.paid_commissions_by_currency
                        : [{ currency: "XOF", total: customer.paid_commission ?? customer.account?.paid_commission ?? 0, count: 0 }]
                      ).map((row) => (
                        <p key={`paid-${row.currency}`} className="text-lg font-semibold text-green-600 dark:text-green-400">
                          {(row.total ?? 0).toLocaleString()} {row.currency}
                        </p>
                      ))}
                    </div>
                       </div>
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Commissions à encaisser</label>
                    <div className="space-y-1 mt-1">
                      {(customer.unpaid_commissions_by_currency?.length
                        ? customer.unpaid_commissions_by_currency
                        : [{ currency: "XOF", total: customer.unpaid_commission ?? customer.account?.unpaid_commission ?? 0, count: 0 }]
                      ).map((row) => (
                        <p key={`unpaid-${row.currency}`} className="text-lg font-semibold text-yellow-600 dark:text-yellow-400">
                          {(row.total ?? 0).toLocaleString()} {row.currency}
                          {row.count ? <span className="text-xs text-neutral-500 ml-2">({row.count})</span> : null}
                        </p>
                      ))}
                    </div>
                       </div>
                  <div>
                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Commissions Total</label>
                    <div className="space-y-1 mt-1">
                      {(customer.commissions_by_currency?.length
                        ? customer.commissions_by_currency
                        : [{
                            currency: "XOF",
                            paid: customer.paid_commission || 0,
                            unpaid: customer.unpaid_commission || 0,
                            paid_count: 0,
                            unpaid_count: 0,
                          }]
                      ).map((row) => (
                        <p key={`total-${row.currency}`} className="text-lg font-semibold text-purple-600 dark:text-purple-400">
                          {((row.paid || 0) + (row.unpaid || 0)).toLocaleString()} {row.currency}
                        </p>
                      ))}
                    </div>
                       </div>
                       </div>
              </CardContent>
            </Card>

            {/* Actions rapides */}
            <Card className="bg-white/80 dark:bg-neutral-900/80 border-slate-200 dark:border-neutral-700 shadow-sm rounded-xl">
              <CardHeader className="border-b border-slate-200 dark:border-neutral-700">
                <CardTitle className="text-lg font-bold text-neutral-900 dark:text-white">
                  Actions Rapides
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 space-y-3">
                <Button 
                  variant="outline" 
                  className="w-full justify-start rounded-xl border-slate-200 dark:border-neutral-700"
                  onClick={() => router.push(`/customers/${customerId}/transactions`)}
                >
                  <CreditCard className="h-4 w-4 mr-2" />
                  Voir les Transactions
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full justify-start rounded-xl border-slate-200 dark:border-neutral-700"
                  onClick={() => router.push(`/customers/${customerId}/permissions`)}
                >
                  <Shield className="h-4 w-4 mr-2" />
                  Gérer les Permissions
                </Button>
                {/* <Button 
                  variant="outline" 
                  className="w-full justify-start rounded-xl border-slate-200 dark:border-neutral-700"
                  onClick={() => router.push(`/customers/${customerId}/refunds`)}
                >
                  <AlertCircle className="h-4 w-4 mr-2" />
                  Demandes de Remboursement
                </Button> */}
              </CardContent>
            </Card>
                     </div>
                   </div>

        {/* Modal d'édition */}
        <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-neutral-900 dark:text-white flex items-center">
                <Settings className="h-5 w-5 mr-2 text-crimson-600" />
                Modifier les Informations du Client
              </DialogTitle>
              <DialogDescription className="text-neutral-600 dark:text-neutral-400">
                Modifiez les informations de configuration de ce client
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-6">
              {/* Statut actif */}
              <div className="flex items-center space-x-3">
                <input
                  type="checkbox"
                  id="is_active"
                  checked={editForm.is_active}
                  onChange={(e) => setEditForm(prev => ({ ...prev, is_active: e.target.checked }))}
                  className="rounded border-slate-300 text-crimson-600 focus:ring-crimson-500"
                />
                <label htmlFor="is_active" className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
                  Client actif
                </label>
                   </div>

              {/* Webhook URL */}
              <div>
                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2 block">
                  Webhook URL
                </label>
                <Input
                  placeholder="https://example.com/webhook"
                  value={editForm.webhook_url}
                  onChange={(e) => setEditForm(prev => ({ ...prev, webhook_url: e.target.value }))}
                  className="rounded-xl border-slate-200 dark:border-neutral-700"
                />
                   </div>

              {/* Frais par flux */}
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-neutral-900 dark:text-white">Frais client (par flux)</h4>
                {([
                  ["payin", "Collecte"],
                  ["payout", "Retrait"],
                  ["bank_transfer", "Virement"],
                ] as const).map(([flow, label]) => {
                  const modeKey = `${flow}_fee_mode` as keyof typeof editForm
                  const rateKey = `${flow}_fee_rate` as keyof typeof editForm
                  const fixedKey = `${flow}_fee_fixed` as keyof typeof editForm
                  const baseKey = `${flow}_fee_base` as keyof typeof editForm
                  const mode = String(editForm[modeKey] || "percentage")
                  return (
                    <div key={flow} className="p-3 rounded-xl border border-slate-200 dark:border-neutral-700 space-y-2">
                      <label className="text-sm font-medium">{label}</label>
                      <select
                        className="w-full rounded-xl border border-slate-200 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                        value={mode}
                        onChange={(e) => setEditForm(prev => ({ ...prev, [modeKey]: e.target.value }))}
                      >
                        <option value="percentage">Pourcentage (actuel)</option>
                        <option value="fixed">Frais fixe</option>
                        <option value="base_percent">Base + %</option>
                      </select>
                      {(mode === "percentage" || mode === "base_percent") && (
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Taux %"
                          value={String(editForm[rateKey] ?? "")}
                          onChange={(e) => setEditForm(prev => ({ ...prev, [rateKey]: e.target.value }))}
                          className="rounded-xl border-slate-200 dark:border-neutral-700"
                        />
                      )}
                      {mode === "fixed" && (
                        <Input
                          type="number"
                          placeholder="Montant fixe"
                          value={String(editForm[fixedKey] ?? "")}
                          onChange={(e) => setEditForm(prev => ({ ...prev, [fixedKey]: e.target.value }))}
                          className="rounded-xl border-slate-200 dark:border-neutral-700"
                        />
                      )}
                      {mode === "base_percent" && (
                        <Input
                          type="number"
                          placeholder="Frais de base (minimum)"
                          value={String(editForm[baseKey] ?? "0")}
                          onChange={(e) => setEditForm(prev => ({ ...prev, [baseKey]: e.target.value }))}
                          className="rounded-xl border-slate-200 dark:border-neutral-700"
                        />
                      )}
                    </div>
                  )
                })}
              </div>

              {/* IP Whitelist */}
                 <div className="space-y-4">
                <div className="flex items-center space-x-3">
                  <input
                    type="checkbox"
                    id="require_ip_whitelist"
                    checked={editForm.require_ip_whitelist}
                    onChange={(e) => setEditForm(prev => ({ ...prev, require_ip_whitelist: e.target.checked }))}
                    className="rounded border-slate-300 text-crimson-600 focus:ring-crimson-500"
                  />
                  <label htmlFor="require_ip_whitelist" className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
                    IP Whitelist requise
                  </label>
                         </div>

                <div>
                  <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2 block">
                    Adresses IP autorisées
                  </label>
                  <div className="flex space-x-2 mb-2">
                    <Input
                      placeholder="192.168.1.1"
                      value={ipInput}
                      onChange={(e) => setIpInput(e.target.value)}
                      className="rounded-xl border-slate-200 dark:border-neutral-700"
                      onKeyPress={(e) => e.key === 'Enter' && addIpToWhitelist()}
                    />
                    <Button
                      onClick={addIpToWhitelist}
                      disabled={!ipInput.trim()}
                      className="bg-crimson-600 hover:bg-crimson-700 text-white rounded-xl"
                    >
                      Ajouter
                    </Button>
                     </div>
                     <div className="space-y-2">
                    {editForm.ip_whitelist.map((ip, index) => (
                      <div key={index} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-neutral-800 rounded-lg">
                        <span className="text-neutral-900 dark:text-white font-mono text-sm">{ip}</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => removeIpFromWhitelist(ip)}
                          className="text-red-600 hover:text-red-700"
                        >
                          Supprimer
                        </Button>
                           </div>
                         ))}
                       </div>
                     </div>
                           </div>

              {/* Notes */}
              <div>
                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2 block">
                  Notes
                </label>
                <textarea
                  placeholder="Notes sur ce client..."
                  value={editForm.notes}
                  onChange={(e) => setEditForm(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full p-3 border border-slate-200 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white"
                  rows={4}
                />
                       </div>

              {/* Actions */}
              <div className="flex justify-end space-x-3">
                <Button
                  variant="outline"
                  onClick={() => setIsEditModalOpen(false)}
                  disabled={editLoading}
                  className="rounded-xl"
                >
                  Annuler
                </Button>
                <Button
                  onClick={updateCustomer}
                  disabled={editLoading}
                  className="bg-crimson-600 hover:bg-crimson-700 text-white rounded-xl"
                >
                  {editLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Mise à jour...
                    </>
                  ) : (
                    <>
                      <Settings className="h-4 w-4 mr-2" />
                      Mettre à jour
                    </>
                  )}
                </Button>
             </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  )
}
