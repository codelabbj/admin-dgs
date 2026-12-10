// utils/auth.ts
// Simple authentication utility for handling JWT tokens

let refreshPromise: Promise<boolean> | null = null
let refreshTimeout: NodeJS.Timeout | null = null

// Token storage functions
export function getAccessToken(): string | null {
  return localStorage.getItem("access")
}

export function getRefreshToken(): string | null {
  return localStorage.getItem("refresh")
}

export function getTokenExp(): string | null {
  const exp = localStorage.getItem("exp")
  // Le service d'auth renvoie l'heure UTC sans fuseau ("2026-12-10T10:27:31") : sans ce "Z",
  // un navigateur en UTC+1 croit le token expiré dès sa création et rafraîchit à chaque requête
  // (refresh tokens à usage unique → refresh concurrents refusés → déconnexion).
  if (exp && /T\d{2}:\d{2}/.test(exp) && !/(Z|[+-]\d{2}:?\d{2})$/.test(exp)) return `${exp}Z`
  return exp
}

export function getUserData(): any {
  const userData = localStorage.getItem("user")
  return userData ? JSON.parse(userData) : null
}

// Store tokens and user data from login response
export function storeAuthData(response: any): void {
  console.log('storeAuthData called with:', response)
  
  // Handle both response structures:
  // 1. Direct tokens: response.access, response.refresh, response.exp
  // 2. Nested tokens: response.data.access, response.data.refresh, response.data.exp
  
  const accessToken = response.access || response.data?.access
  const refreshToken = response.refresh || response.data?.refresh
  const expiration = response.exp || response.data?.exp
  
  if (!accessToken || !refreshToken || !expiration) {
    console.error('storeAuthData: Missing required tokens in response:', {
      hasAccess: !!accessToken,
      hasRefresh: !!refreshToken,
      hasExp: !!expiration,
      response: response
    })
    return
  }
  
  localStorage.setItem("access", accessToken)
  localStorage.setItem("refresh", refreshToken)
  localStorage.setItem("exp", expiration)
  
  // Handle user data - check both locations
  const userData = response.data || response.user
  if (userData) {
    localStorage.setItem("user", JSON.stringify(userData))
    
    // Store is_staff separately for quick access
    if (userData.is_staff !== undefined) {
      localStorage.setItem("is_staff", userData.is_staff.toString())
    }
  }
  
  // Also check if is_staff is directly in the response
  if (response.is_staff !== undefined) {
    localStorage.setItem("is_staff", response.is_staff.toString())
  }
  
  console.log('Auth data stored in localStorage:', {
    access: localStorage.getItem("access"),
    refresh: localStorage.getItem("refresh"),
    exp: localStorage.getItem("exp"),
    user: localStorage.getItem("user"),
    is_staff: localStorage.getItem("is_staff")
  })
  
  // Dispatch custom event to notify components of auth state change
  if (typeof window !== 'undefined') {
    console.log('Dispatching authStateChanged event')
    window.dispatchEvent(new CustomEvent('authStateChanged', { 
      detail: { isAuthenticated: true } 
    }))
  }
}

// Clear all auth data
export function clearAuthData(): void {
  console.log('clearAuthData called - Stack trace:', new Error().stack)
  
  localStorage.removeItem("access")
  localStorage.removeItem("refresh")
  localStorage.removeItem("exp")
  localStorage.removeItem("user")
  localStorage.removeItem("is_staff")
  try {
    sessionStorage.removeItem("dgs_totp_ok")
  } catch {}
  
  // Dispatch custom event to notify components of auth state change
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('authStateChanged', { 
      detail: { isAuthenticated: false } 
    }))
  }
}

// Check if access token is expired
export function isAccessTokenExpired(): boolean {
  const exp = getTokenExp()
  if (!exp) {
    console.log('isAccessTokenExpired: No expiration time found')
    return true
  }
  
  const expDate = new Date(exp)
  const now = new Date()
  
  // Consider expired 1 minute before actual expiration to be safe
  const isExpired = expDate.getTime() - 60000 <= now.getTime()
  
  console.log('isAccessTokenExpired:', {
    exp: exp,
    expDate: expDate.toISOString(),
    now: now.toISOString(),
    timeUntilExpiry: expDate.getTime() - now.getTime(),
    timeUntilExpiryMinutes: Math.round((expDate.getTime() - now.getTime()) / 60000),
    isExpired
  })
  
  return isExpired
}

// Check if refresh token is expired
export function isRefreshTokenExpired(): boolean {
  const refreshToken = getRefreshToken()
  if (!refreshToken) {
    console.log('isRefreshTokenExpired: No refresh token')
    return true
  }
  
  try {
    // Decode JWT to check expiration
    const payload = JSON.parse(atob(refreshToken.split('.')[1]))
    const exp = payload.exp * 1000 // Convert to milliseconds
    const now = Date.now()
    
    // Add 5 minute buffer to be more lenient
    const bufferTime = 5 * 60 * 1000 // 5 minutes in milliseconds
    const isExpired = exp <= (now + bufferTime)
    
    console.log('isRefreshTokenExpired:', {
      exp: new Date(exp).toISOString(),
      now: new Date(now).toISOString(),
      isExpired,
      timeUntilExpiry: exp - now,
      timeUntilExpiryMinutes: Math.round((exp - now) / 60000),
      bufferTimeMinutes: 5
    })
    
    return isExpired
  } catch (error) {
    console.error('Error decoding refresh token:', error)
    console.log('Refresh token that failed to decode:', refreshToken.substring(0, 50) + '...')
    // Be more lenient - if we can't decode, assume it's still valid and let the server decide
    console.log('isRefreshTokenExpired: Could not decode token, assuming valid (server will validate)')
    return false
  }
}

// Check if user has any authentication data (for initial state check)
export function hasAuthData(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  
  const accessToken = getAccessToken()
  
  const result = !!accessToken
  console.log('hasAuthData check:', { accessToken: !!accessToken, result })
  return result
}

// Validate token format and structure - More lenient approach
export function isValidTokenFormat(token: string): boolean {
  if (!token || typeof token !== 'string') {
    console.log('isValidTokenFormat: Invalid token type or empty')
    return false
  }
  
  // JWT tokens should have 3 parts separated by dots
  const parts = token.split('.')
  if (parts.length !== 3) {
    console.log('isValidTokenFormat: Token does not have 3 parts:', parts.length)
    return false
  }
  
  // Basic validation - just check if parts exist and are not empty
  const hasValidParts = parts.every((part, index) => {
    if (!part || part.length === 0) {
      console.log(`isValidTokenFormat: Part ${index} is empty`)
      return false
    }
    return true
  })
  
  if (!hasValidParts) {
    console.log('isValidTokenFormat: Token has empty parts')
    return false
  }
  
  // Optional: Try to decode header and payload (parts 0 and 1) for basic validation
  // But don't fail if signature (part 2) has issues
  try {
    // Validate header (part 0)
    if (parts[0]) {
      try {
        atob(parts[0])
        console.log('isValidTokenFormat: Header decoded successfully')
      } catch (error) {
        console.warn('isValidTokenFormat: Header decoding failed, but continuing:', error)
      }
    }
    
    // Validate payload (part 1)
    if (parts[1]) {
      try {
        atob(parts[1])
        console.log('isValidTokenFormat: Payload decoded successfully')
      } catch (error) {
        console.warn('isValidTokenFormat: Payload decoding failed, but continuing:', error)
      }
    }
    
    console.log('isValidTokenFormat: Token format is valid (lenient check)')
    return true
  } catch (error) {
    console.warn('isValidTokenFormat: Token validation warning, but allowing:', error)
    return true // Be lenient - don't fail on decoding issues
  }
}

// Enhanced authentication check with token validation
export function isAuthenticated(): boolean {
  // Check if we're in a browser environment
  if (typeof window === 'undefined') {
    return false
  }

  const accessToken = getAccessToken()
  const refreshToken = getRefreshToken()
  
  console.log('isAuthenticated check:', {
    hasAccessToken: !!accessToken,
    hasRefreshToken: !!refreshToken
  })
  
  if (!accessToken) {
    console.log('isAuthenticated: No access token')
    return false
  }
  
  // For initial login, be more lenient with token validation
  // Check if we have both tokens (indicating recent login)
  const hasBothTokens = !!(accessToken && refreshToken)
  
  if (hasBothTokens) {
    // During login process, be more lenient
    console.log('isAuthenticated: Both tokens present, using lenient validation')
    
    // Basic format check - just ensure it has 3 parts
    const parts = accessToken.split('.')
    if (parts.length === 3) {
      console.log('isAuthenticated: Token has correct structure, allowing access')
      return true
    }
  }
  
  // Validate token format for existing sessions
  const accessValid = isValidTokenFormat(accessToken)
  
  console.log('isAuthenticated token validation:', {
    accessValid,
    hasBothTokens
  })
  
  if (!accessValid) {
    console.log('isAuthenticated: Invalid token format')
    // Don't clear tokens immediately, let smartFetch handle it
    return false
  }
  
  // Check if access token is expired
  const accessExpired = isAccessTokenExpired()
  console.log('isAuthenticated access token check:', {
    accessExpired
  })
  
  if (accessExpired) {
    console.log('isAuthenticated: Access token expired, but allowing access - smartFetch will handle refresh')
    // Don't clear tokens here, let smartFetch handle the refresh
    return true
  }
  
  console.log('isAuthenticated: All checks passed, user is authenticated')
  return true
}

// More lenient authentication check for initial state
export function isAuthenticatedLenient(): boolean {
  // Check if we're in a browser environment
  if (typeof window === 'undefined') {
    return false
  }

  const accessToken = getAccessToken()
  
  // Just check if access token exists, don't validate format or expiration
  const result = !!accessToken
  console.log('isAuthenticatedLenient check:', { accessToken: !!accessToken, result })
  return result
}

// Refresh access token using refresh token
export async function refreshAccessTokenInBackground(): Promise<boolean> {
  // Prevent multiple simultaneous refresh attempts
  if (refreshPromise) {
    console.log('Refresh already in progress, waiting...')
    return refreshPromise
  }

  refreshPromise = (async () => {
    try {
      const refreshToken = getRefreshToken()
      if (!refreshToken) {
        console.error('refreshAccessTokenInBackground: No refresh token available')
        throw new Error("No refresh token available")
      }

      console.log('refreshAccessTokenInBackground: Starting token refresh process')

      // Validate refresh token format before attempting refresh - but be lenient
      if (!isValidTokenFormat(refreshToken)) {
        console.warn('Refresh token format validation failed, but attempting refresh anyway')
        // Don't throw error immediately - let the server decide
      }

      // Don't check if refresh token is expired - let the server decide
      // The server will reject it if it's truly expired
      console.log('refreshAccessTokenInBackground: Skipping refresh token expiration check, letting server validate')

      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL
      if (!baseUrl) {
        throw new Error("Base URL not configured")
      }

      console.log('refreshAccessTokenInBackground: Attempting token refresh...', {
        baseUrl,
        refreshEndpoint: `${baseUrl}/v1/api/refresh-token`,
        hasRefreshToken: !!refreshToken
      })
      
      const response = await fetch(`${baseUrl}/v1/api/refresh-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh: refreshToken }),
      })

      console.log('refreshAccessTokenInBackground: Refresh response received', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
      })

      if (!response.ok) {
        let errorText = ''
        try {
          const errorData = await response.json()
          errorText = JSON.stringify(errorData)
          console.error('refreshAccessTokenInBackground: Refresh failed with error data:', errorData)
        } catch (parseError) {
          errorText = await response.text()
          console.error('refreshAccessTokenInBackground: Refresh failed with text:', errorText)
        }
        
        console.error(`Token refresh failed: ${response.status} - ${errorText}`)
        throw new Error(`Token refresh failed: ${response.status}`)
      }

      const data = await response.json()
      console.log('refreshAccessTokenInBackground: Refresh response data:', {
        hasAccess: !!data.access,
        hasRefresh: !!data.refresh,
        hasExp: !!data.exp,
        dataKeys: Object.keys(data)
      })
      
      // Validate response data
      if (!data.access || !data.refresh || !data.exp) {
        console.error('refreshAccessTokenInBackground: Invalid refresh response format:', data)
        throw new Error("Invalid refresh response format")
      }
      
      // Store new tokens
      localStorage.setItem("access", data.access)
      localStorage.setItem("refresh", data.refresh)
      localStorage.setItem("exp", data.exp)
      
      console.log('refreshAccessTokenInBackground: Token refresh successful, new tokens stored')
      
      // Dispatch auth state change event
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('authStateChanged', { 
          detail: { isAuthenticated: true, refreshed: true } 
        }))
      }
      
      // Schedule next refresh
      scheduleNextRefresh()
      
      return true
    } catch (error) {
      console.error("refreshAccessTokenInBackground: Token refresh failed:", error)
      
      // If refresh fails, clear auth data and redirect to login
      console.log('refreshAccessTokenInBackground: Clearing auth data due to refresh failure')
      clearAuthData()
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        console.log('refreshAccessTokenInBackground: Redirecting to login due to refresh failure')
        window.location.href = '/login'
      }
      
      return false
    } finally {
      refreshPromise = null
    }
  })()

  return refreshPromise
}

// Schedule next token refresh
export function scheduleNextRefresh(): void {
  // Clear existing timeout
  if (refreshTimeout) {
    clearTimeout(refreshTimeout)
    refreshTimeout = null
  }

  const exp = getTokenExp()
  if (!exp) {
    console.log('No expiration time available, cannot schedule refresh')
    return
  }

  const expDate = new Date(exp)
  const now = new Date()
  
  // Refresh 5 minutes before expiration
  const timeUntilRefresh = Math.max(0, expDate.getTime() - now.getTime() - 300000)
  
  console.log(`Scheduling next refresh in ${Math.round(timeUntilRefresh / 1000)} seconds`)
  
  if (timeUntilRefresh > 0) {
    refreshTimeout = setTimeout(() => {
      console.log('Scheduled refresh triggered')
      refreshAccessTokenInBackground()
    }, timeUntilRefresh)
  } else {
    console.log('Token expires soon, refreshing immediately')
    refreshAccessTokenInBackground()
  }
}

// Start background token refresh system - DISABLED
export function startBackgroundTokenRefresh(): void {
  console.log('startBackgroundTokenRefresh called - DISABLED (refresh only on 401 errors)')
  // Background refresh is disabled - tokens will only be refreshed on 401 errors
}

// Stop background token refresh
export function stopBackgroundTokenRefresh(): void {
  if (refreshTimeout) {
    clearTimeout(refreshTimeout)
    refreshTimeout = null
  }
  refreshPromise = null
}

/**
 * Requête authentifiée. Si le serveur exige la double authentification :
 *  - totp_setup_required → page d'activation du 2FA ;
 *  - totp_required / totp_invalid → fenêtre de saisie du code puis requête rejouée avec X-TOTP-Code.
 * Une requête qui envoie déjà X-TOTP-Code est laissée à son appelant.
 */
export async function smartFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const { askTotpCode, goToTotpSetup, readTotpErrorCode, totpPromptDone } = await import("./totp-prompt")
  let res = await smartFetchBase(url, options)
  if (new Headers(options.headers as HeadersInit | undefined).has("X-TOTP-Code")) return res
  const withCode = (totp: string): HeadersInit => {
    if (options.headers instanceof Headers) {
      const h = new Headers(options.headers)
      h.set("X-TOTP-Code", totp)
      return h
    }
    return { ...((options.headers as Record<string, string>) || {}), "X-TOTP-Code": totp }
  }
  let code = await readTotpErrorCode(res)
  if (code === "totp_setup_required") {
    goToTotpSetup()
    return res
  }
  try {
    for (let attempt = 0; attempt < 3 && (code === "totp_required" || code === "totp_invalid"); attempt++) {
      const totp = await askTotpCode(attempt > 0)
      if (!totp) return res
      res = await smartFetchBase(url, { ...options, headers: withCode(totp) })
      code = await readTotpErrorCode(res)
    }
  } finally {
    totpPromptDone()
  }
  return res
}

async function smartFetchBase(url: string, options: RequestInit = {}): Promise<Response> {
  // Get current tokens
  const accessToken = getAccessToken()
  const refreshToken = getRefreshToken()
  
  // If no access token available, throw a clear error
  if (!accessToken) {
    console.error('smartFetch: No access token available', { 
      hasAccessToken: !!accessToken,
      url 
    })
    throw new Error("No access token available")
  }

  // Validate token format before making request - but don't clear tokens immediately
  if (!isValidTokenFormat(accessToken)) {
    console.error('smartFetch: Invalid token format', { url })
    // Don't clear tokens immediately - let the server response determine if we should
    // The server will return 401 if the token is truly invalid
    console.warn('smartFetch: Proceeding with potentially invalid token, server will validate')
  }

  // Make request with access token
  const headers = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${accessToken}`,
    ...(options.headers instanceof Headers ? Object.fromEntries(options.headers.entries()) : options.headers),
  }

  console.log('smartFetch: Making request with token', { url, hasToken: !!accessToken })

  const response = await fetch(url, {
    ...options,
    headers,
  })

  // Log response details for debugging
  console.log('smartFetch: Response received', { 
    url, 
    status: response.status, 
    statusText: response.statusText 
  })

  // Check for token expiration in response body (for non-401 responses)
  let isTokenExpired = false
  let responseBodyRead = false
  let clonedResponse = response.clone()
  
  if (!response.ok) {
    try {
      const errorData = await clonedResponse.json()
      responseBodyRead = true
      console.log('smartFetch: Error response data:', errorData)
      
      // Check if the error message indicates token expiration
      const errorMessage = errorData.detail || errorData.message || errorData.error || ''
      isTokenExpired = errorMessage.toLowerCase().includes('token expired') || 
                      errorMessage.toLowerCase().includes('token has expired') ||
                      errorMessage.toLowerCase().includes('expired')
      
      console.log('smartFetch: Token expiration check:', { 
        errorMessage, 
        isTokenExpired 
      })
    } catch (parseError) {
      console.log('smartFetch: Could not parse error response:', parseError)
    }
  }

  // 401 = token invalide/expiré → refresh.
  // 403 = permission métier (compte non vérifié, etc.) → NE PAS refresh.
  const is403or401 = response.status === 401
  const shouldRefresh = (is403or401 || isTokenExpired) && refreshToken
  
  console.log('smartFetch: Checking if refresh needed', {
    status: response.status,
    is403or401,
    isTokenExpired,
    hasRefreshToken: !!refreshToken,
    shouldRefresh
  })
  
  if (shouldRefresh) {
    console.log('smartFetch: Token expired or 401 error, attempting token refresh...', {
      status: response.status,
      isTokenExpired,
      hasRefreshToken: !!refreshToken
    })
    
    try {
      const refreshed = await refreshAccessTokenInBackground()
      console.log('smartFetch: Token refresh result:', { refreshed })
      
      if (refreshed) {
        const newAccessToken = getAccessToken()
        console.log('smartFetch: Got new access token after refresh:', { 
          newAccessToken: !!newAccessToken 
        })
        
        if (newAccessToken) {
          const retryHeaders = {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${newAccessToken}`,
            ...(options.headers instanceof Headers ? Object.fromEntries(options.headers.entries()) : options.headers),
          }
          
          console.log('smartFetch: Retrying request with new token')
          const retryResponse = await fetch(url, {
            ...options,
            headers: retryHeaders,
          })
          
          console.log('smartFetch: Retry response received', { 
            url, 
            status: retryResponse.status, 
            statusText: retryResponse.statusText 
          })
          
          return retryResponse
        } else {
          console.error('smartFetch: Failed to get new access token after refresh')
        }
      } else {
        // Refresh failed, redirect to login
        console.log('smartFetch: Token refresh failed, redirecting to login')
        clearAuthData()
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          window.location.href = '/login'
        }
      }
    } catch (refreshError) {
      console.error('smartFetch: Error during token refresh:', refreshError)
      clearAuthData()
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
  } else if ((is403or401 || isTokenExpired) && !refreshToken) {
    console.warn('smartFetch: 403/401 or token expired but no refresh token available', {
      status: response.status,
      is403or401,
      isTokenExpired,
      hasRefreshToken: !!refreshToken
    })
  }

  return response
}

// Check if user has staff privileges
export function isStaff(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  
  // First check direct is_staff field in localStorage
  const directStaffStatus = localStorage.getItem("is_staff")
  if (directStaffStatus !== null) {
    const isStaffDirect = directStaffStatus === 'true'
    console.log('isStaff check (direct):', { 
      directStaffStatus, 
      isStaffDirect 
    })
    return isStaffDirect
  }
  
  // Fallback to user data
  const userData = getUserData()
  if (!userData) {
    console.log('isStaff: No user data found')
    return false
  }
  
  const hasStaffPrivileges = userData.is_staff === true
  console.log('isStaff check (userData):', { 
    userData: userData, 
    is_staff: userData.is_staff, 
    hasStaffPrivileges 
  })
  
  return hasStaffPrivileges
}

// Check if user is authenticated AND has staff privileges
export function isAuthenticatedStaff(): boolean {
  const isAuth = isAuthenticated()
  const isStaffUser = isStaff()
  
  console.log('isAuthenticatedStaff check:', { 
    isAuth, 
    isStaffUser, 
    result: isAuth && isStaffUser 
  })
  
  return isAuth && isStaffUser
}

// Debug function to check all auth-related data
export function debugAuthState(): void {
  if (typeof window === 'undefined') {
    console.log('debugAuthState: Not in browser environment')
    return
  }
  
  console.log('=== AUTH DEBUG STATE ===')
  console.log('Access Token:', localStorage.getItem("access") ? 'Present' : 'Missing')
  console.log('Refresh Token:', localStorage.getItem("refresh") ? 'Present' : 'Missing')
  console.log('Expiration:', localStorage.getItem("exp"))
  console.log('User Data:', localStorage.getItem("user"))
  console.log('Is Staff:', localStorage.getItem("is_staff"))
  console.log('isAuthenticated():', isAuthenticated())
  console.log('isStaff():', isStaff())
  console.log('isAuthenticatedStaff():', isAuthenticatedStaff())
  console.log('isAccessTokenExpired():', isAccessTokenExpired())
  console.log('isRefreshTokenExpired():', isRefreshTokenExpired())
  console.log('========================')
}

// Enhanced debug function for token refresh issues
export function debugTokenRefresh(): void {
  if (typeof window === 'undefined') {
    console.log('debugTokenRefresh: Not in browser environment')
    return
  }
  
  console.log('=== TOKEN REFRESH DEBUG ===')
  
  const accessToken = getAccessToken()
  const refreshToken = getRefreshToken()
  const exp = getTokenExp()
  
  console.log('Access Token Present:', !!accessToken)
  console.log('Refresh Token Present:', !!refreshToken)
  console.log('Expiration Time:', exp)
  
  if (accessToken) {
    console.log('Access Token Valid Format:', isValidTokenFormat(accessToken))
    console.log('Access Token Expired:', isAccessTokenExpired())
  }
  
  if (refreshToken) {
    console.log('Refresh Token Valid Format:', isValidTokenFormat(refreshToken))
    console.log('Refresh Token Expired:', isRefreshTokenExpired())
  }
  
  if (exp) {
    const expDate = new Date(exp)
    const now = new Date()
    const timeUntilExpiry = expDate.getTime() - now.getTime()
    console.log('Time Until Expiry (ms):', timeUntilExpiry)
    console.log('Time Until Expiry (minutes):', Math.round(timeUntilExpiry / 60000))
  }
  
  console.log('Base URL:', process.env.NEXT_PUBLIC_BASE_URL)
  console.log('Refresh Endpoint:', process.env.NEXT_PUBLIC_BASE_URL ? `${process.env.NEXT_PUBLIC_BASE_URL}/v1/api/refresh-token` : 'Not configured')
  console.log('========================')
}

// Legacy function for backward compatibility
export async function authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
  return smartFetch(url, options)
}
