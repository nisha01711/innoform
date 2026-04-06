const USER_KEY = 'innoform_user'
const DESIGN_CONTEXT_KEY = 'innoform_design_context'

export function saveUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function getUser() {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null

  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function clearUser() {
  localStorage.removeItem(USER_KEY)
}

export function saveDesignContext(context) {
  localStorage.setItem(DESIGN_CONTEXT_KEY, JSON.stringify(context))
}

export function getDesignContext() {
  const raw = localStorage.getItem(DESIGN_CONTEXT_KEY)
  if (!raw) return null

  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}