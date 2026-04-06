import apiClient from './apiClient'

export async function generateDesign(payload, options = {}) {
  const formData = new FormData()
  formData.append('roomType', payload.roomType || '')
  formData.append('roomSizeSqFt', String(payload.roomSizeSqFt || 0))
  formData.append('roomLengthFt', String(payload.roomLengthFt || 0))
  formData.append('roomBreadthFt', String(payload.roomBreadthFt || 0))
  formData.append('targetBudget', String(payload.targetBudget || 0))
  formData.append('aesthetic', payload.aesthetic || '')
  formData.append('colorTheme', payload.colorTheme || '')
  formData.append('qualityProfile', payload.qualityProfile || 'balanced')

  if (payload.imageFile) {
    formData.append('image', payload.imageFile)
  }

  const response = await apiClient.post('/ai/generate', formData, {
    timeout: 0,
    signal: options.signal,
  })
  return response.data.result
}