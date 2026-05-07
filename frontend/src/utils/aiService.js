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
  formData.append('layoutPrompt', payload.layoutPrompt || '')
  formData.append('renderRealistic', String(Boolean(payload.renderRealistic)))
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

export async function initializeLayout(payload, options = {}) {
  const response = await apiClient.post('/ai/layout/initialize', {
    roomType: payload.roomType,
    roomLengthFt: payload.roomLengthFt,
    roomBreadthFt: payload.roomBreadthFt,
    furnitureSelection: payload.furnitureSelection,
    aesthetic: payload.aesthetic,
    colorTheme: payload.colorTheme,
  }, {
    timeout: 0,
    signal: options.signal,
  })

  return response.data.result
}

export async function renderSketchFromLayout(payload, options = {}) {
  const response = await apiClient.post('/ai/layout/render-sketch', {
    roomType: payload.roomType,
    roomLengthFt: payload.roomLengthFt,
    roomBreadthFt: payload.roomBreadthFt,
    aesthetic: payload.aesthetic,
    colorTheme: payload.colorTheme,
    furnitureLayout: payload.furnitureLayout,
  }, {
    timeout: 0,
    signal: options.signal,
  })

  return response.data.result
}

export async function generateFromLayout(payload, options = {}) {
  const response = await apiClient.post('/ai/layout/generate-image', {
    roomType: payload.roomType,
    roomLengthFt: payload.roomLengthFt,
    roomBreadthFt: payload.roomBreadthFt,
    furnitureLayout: payload.furnitureLayout,
    aesthetic: payload.aesthetic,
    colorTheme: payload.colorTheme,
    targetBudget: payload.targetBudget,
    qualityProfile: payload.qualityProfile || 'balanced',
    renderRealistic: Boolean(payload.renderRealistic),
  }, {
    timeout: 0,
    signal: options.signal,
  })

  return response.data.result
}

export async function render2dImageFromLayout(payload, options = {}) {
  const response = await apiClient.post('/ai/layout/render-2d-image', {
    roomType: payload.roomType,
    roomLengthFt: payload.roomLengthFt,
    roomBreadthFt: payload.roomBreadthFt,
    furnitureLayout: payload.furnitureLayout,
    aesthetic: payload.aesthetic,
    colorTheme: payload.colorTheme,
    sketchSvg: payload.sketchSvg,
  }, {
    timeout: 0,
    signal: options.signal,
  })

  return response.data.result
}