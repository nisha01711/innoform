import apiClient from './apiClient'

function isTransientNetworkError(error) {
  return !error?.response && (
    error?.code === 'ERR_NETWORK' ||
    error?.code === 'ECONNABORTED' ||
    error?.message?.toLowerCase?.().includes('network')
  )
}

export async function signupUser(payload) {
  const response = await apiClient.post('/auth/signup', payload)
  return response.data
}

export async function loginUser(payload) {
  try {
    const response = await apiClient.post('/auth/login', payload)
    return response.data
  } catch (error) {
    if (!isTransientNetworkError(error)) {
      throw error
    }

    const retryResponse = await apiClient.post('/auth/login', payload)
    return retryResponse.data
  }
}
