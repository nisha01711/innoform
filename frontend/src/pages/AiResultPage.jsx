import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Card from '../components/Card'
import LoadingSpinner from '../components/LoadingSpinner'
import { generateDesign } from '../utils/aiService'
import { getDesignContext, saveDesignContext } from '../utils/storage'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:4010/api'

function resolveBackendImageUrl(imageUrl) {
  if (!imageUrl) {
    return ''
  }
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://') || imageUrl.startsWith('data:')) {
    return imageUrl
  }

  const apiOrigin = new URL(API_BASE_URL).origin
  return `${apiOrigin}${imageUrl}`
}

function normalizeImageSrc(result, payload) {
  const imageData = result?.imageData || ''
  if (imageData) {
    return imageData.startsWith('data:image/') ? imageData : `data:image/png;base64,${imageData}`
  }

  return resolveBackendImageUrl(result?.imageUrl) || payload?.imagePreview || ''
}

function getImageCandidates(result, payload) {
  const candidates = []
  const imageData = result?.imageData || ''
  const imageUrl = resolveBackendImageUrl(result?.imageUrl)

  if (imageData) {
    candidates.push(imageData.startsWith('data:image/') ? imageData : `data:image/png;base64,${imageData}`)
  }
  if (imageUrl) {
    candidates.push(imageUrl)
  }
  if (payload?.imagePreview) {
    candidates.push(payload.imagePreview)
  }

  return [...new Set(candidates.filter(Boolean))]
}

function AiResultPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const restoredContext = getDesignContext()
  const restoredPayload = restoredContext?.payload || null
  const restoredResult = restoredContext?.result || null
  const payloadRef = useRef(location.state || restoredPayload)
  const payload = payloadRef.current

  const [isLoading, setIsLoading] = useState(true)
  const [result, setResult] = useState(restoredResult)
  const [imageLoadFailed, setImageLoadFailed] = useState(false)
  const [imageCandidateIndex, setImageCandidateIndex] = useState(0)
  const activeRequestIdRef = useRef(0)
  const didAutoRequestRef = useRef(false)

  const requestGeneration = useCallback(async (options = {}) => {
    const preservePreview = Boolean(options.preservePreview)
    const requestId = activeRequestIdRef.current + 1
    activeRequestIdRef.current = requestId

    setIsLoading(true)
    if (!preservePreview) {
      setResult(null)
    }
    setImageLoadFailed(false)
    setImageCandidateIndex(0)
    try {
      const generated = await generateDesign(payloadRef.current || {})
      if (activeRequestIdRef.current !== requestId) {
        return
      }
      setResult(generated)
      saveDesignContext({ payload: payloadRef.current || null, result: generated, updatedAt: Date.now() })
      if (generated?.budgetExceeded) {
        window.alert('Budget exceeded according to backend estimate.')
      }
    } catch (error) {
      const canceled = error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError'
      if (canceled || activeRequestIdRef.current !== requestId) {
        return
      }
      setResult(null)
      setImageLoadFailed(true)
      const status = error?.response?.status
      const message =
        status === 504
          ? 'Generation took too long. Please try again or switch to faster settings.'
          : error?.response?.data?.message || 'Failed to generate design from backend.'
      window.alert(message)
    } finally {
      // Only the latest request can end the loading state.
      if (activeRequestIdRef.current !== requestId) {
        return
      }

      // Keep a brief pause so users can actually perceive the generation state.
      setTimeout(() => {
        if (activeRequestIdRef.current === requestId) {
          setIsLoading(false)
        }
      }, 700)
    }
  }, [])

  useEffect(() => {
    if (!payload) {
      navigate('/ai-input')
      return
    }

    if (didAutoRequestRef.current) {
      return
    }

    didAutoRequestRef.current = true
    if (restoredResult) {
      setResult(restoredResult)
      requestGeneration({ preservePreview: true })
      return
    }

    requestGeneration()

    return undefined
  }, [navigate, payload, requestGeneration])

  if (!payload) {
    return null
  }

  const imageCandidates = getImageCandidates(result, payload)
  const imageSrc = imageCandidates[imageCandidateIndex] || normalizeImageSrc(result, payload)

  return (
    <main className="app-shell page-enter">
      <Card>
        <h1 className="font-display text-2xl font-semibold text-slate-900">AI Design Result</h1>
        <p className="mt-1 text-sm text-slate-500">Here is your generated interior concept.</p>

        {isLoading ? (
          <LoadingSpinner label="AI is generating your space..." />
        ) : (
          <div className="mt-5 space-y-4">
            {imageSrc && !imageLoadFailed ? (
              <img
                src={imageSrc}
                alt="Generated interior"
                className="max-h-[28rem] w-full rounded-2xl bg-slate-100 object-contain"
                onError={() => {
                  if (imageCandidateIndex < imageCandidates.length - 1) {
                    setImageCandidateIndex((prev) => prev + 1)
                    return
                  }
                  setImageLoadFailed(true)
                }}
              />
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
                Could not load generated image. Click Regenerate to create a fresh result.
              </div>
            )}

            <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
              <p>
                <span className="font-semibold text-slate-900">Aesthetic:</span> {result?.styleName || payload.aesthetic}
              </p>
              <p>
                <span className="font-semibold text-slate-900">Color Theme:</span> {result?.colorTheme || payload.colorTheme}
              </p>
              <p>
                <span className="font-semibold text-slate-900">Room Size:</span> {result?.roomSizeSqFt || payload.roomSizeSqFt} sq ft
              </p>
              <p>
                <span className="font-semibold text-slate-900">Dimensions:</span> {result?.roomLengthFt || payload.roomLengthFt}ft x{' '}
                {result?.roomBreadthFt || payload.roomBreadthFt}ft
              </p>
              <p>
                <span className="font-semibold text-slate-900">Target Budget:</span> ${result?.targetBudget || payload.targetBudget}
              </p>
              <p>
                <span className="font-semibold text-slate-900">Budget Estimate:</span> ${result?.budgetEstimate || payload.targetBudget}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Button onClick={requestGeneration} disabled={isLoading}>Regenerate</Button>
              <Button variant="secondary" onClick={() => window.alert('Download will be enabled soon.')}
              >
                Download
              </Button>
            </div>

            <Button variant="secondary" onClick={() => navigate('/3d-view')}>
              Go to 3D View
            </Button>
          </div>
        )}
      </Card>
    </main>
  )
}

export default AiResultPage