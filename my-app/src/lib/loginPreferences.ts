const EMAIL_KEY = 'sella.login.email'

export function readLoginEmail(): string {
  try {
    const email = localStorage.getItem(EMAIL_KEY) ?? ''
    return email.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : ''
  } catch { return '' }
}

export function saveLoginEmail(email: string, remember: boolean) {
  try {
    if (remember) localStorage.setItem(EMAIL_KEY, email.trim())
    else localStorage.removeItem(EMAIL_KEY)
  } catch { /* Login must still work when browser storage is unavailable. */ }
}
