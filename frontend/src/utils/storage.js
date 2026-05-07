const USER_KEY = 'innoform_user'
const DESIGN_CONTEXT_KEY = 'innoform_design_context'
const RECENT_PROJECTS_KEY = 'innoform_recent_projects'
const MAX_RECENT_PROJECTS = 12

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

export function getRecentProjects() {
  const raw = localStorage.getItem(RECENT_PROJECTS_KEY)
  if (!raw) return []

  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function addRecentProject(project) {
  const current = getRecentProjects()
  const normalized = {
    id: project?.id || `${Date.now()}`,
    title: project?.title || 'Untitled Project',
    roomType: project?.roomType || '',
    aesthetic: project?.aesthetic || '',
    colorTheme: project?.colorTheme || '',
    roomLengthFt: Number(project?.roomLengthFt || 0),
    roomBreadthFt: Number(project?.roomBreadthFt || 0),
    targetBudget: Number(project?.targetBudget || 0),
    budgetEstimate: Number(project?.budgetEstimate || 0),
    sketchUrl: project?.sketchUrl || '',
    imageUrl: project?.imageUrl || '',
    updatedAt: Number(project?.updatedAt || Date.now()),
  }

  const deduped = current.filter((item) => item?.id !== normalized.id)
  const next = [normalized, ...deduped]
    .sort((a, b) => Number(b?.updatedAt || 0) - Number(a?.updatedAt || 0))
    .slice(0, MAX_RECENT_PROJECTS)

  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify(next))
  return next
}