import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Card from '../components/Card'
import Input from '../components/Input'
import LoadingSpinner from '../components/LoadingSpinner'
import FurnitureAdjustmentPanel from '../components/FurnitureAdjustmentPanel'
import LayoutPreviewCanvas from '../components/LayoutPreviewCanvas'
import { generateFromLayout } from '../utils/aiService'
import { initializeFurnitureLayout, generateSketchSvg } from '../utils/layoutGenerator'
import { addRecentProject, saveDesignContext } from '../utils/storage'

const ROOM_CANVAS_W = 500
const ROOM_CANVAS_H = 300
const ROOM_PADDING = 16

const ROOM_FURNITURE_OPTIONS = {
  bedroom: [
    { key: 'bed', label: 'Bed' },
    { key: 'wardrobe', label: 'Wardrobe' },
    { key: 'nightstand', label: 'Nightstand' },
    { key: 'table', label: 'Table' },
    { key: 'chair', label: 'Chair' },
    { key: 'rug', label: 'Rug' },
  ],
  living: [
    { key: 'sofa', label: 'Sofa' },
    { key: 'tv', label: 'TV Unit' },
    { key: 'table', label: 'Coffee Table' },
    { key: 'chair', label: 'Chair' },
    { key: 'rug', label: 'Rug' },
    { key: 'plant', label: 'Plant' },
  ],
  kitchen: [
    { key: 'cabinet', label: 'Cabinet' },
    { key: 'sink', label: 'Sink' },
    { key: 'island', label: 'Cooking Island' },
    { key: 'table', label: 'Dining Table' },
    { key: 'chair', label: 'Dining Chair' },
  ],
  bathroom: [
    { key: 'sink', label: 'Sink' },
    { key: 'shower', label: 'Shower' },
    { key: 'vanity', label: 'Vanity' },
    { key: 'cabinet', label: 'Cabinet' },
  ],
  office: [
    { key: 'desk', label: 'Desk' },
    { key: 'chair', label: 'Chair' },
    { key: 'cabinet', label: 'Bookshelf / Cabinet' },
    { key: 'table', label: 'Computer Table' },
  ],
}

const STEPS = [
  { id: 1, title: 'Room Setup' },
  { id: 2, title: 'Furniture Selection' },
  { id: 3, title: 'Manual Layout' },
  { id: 4, title: 'Generate Output' },
]

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function getStepChipClass(step, currentStep) {
  if (step < currentStep) {
    return 'rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700'
  }

  if (step === currentStep) {
    return 'rounded-full bg-teal-600 px-3 py-1 text-xs font-semibold text-white'
  }

  return 'rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500'
}

function getRoomCategory(roomTypeRaw) {
  const value = (roomTypeRaw || '').trim().toLowerCase()
  if (value.includes('living')) return 'living'
  if (value.includes('kitchen')) return 'kitchen'
  if (value.includes('bath')) return 'bathroom'
  if (value.includes('office') || value.includes('study')) return 'office'
  return 'bedroom'
}

function AiInputPage() {
  const navigate = useNavigate()

  const [step, setStep] = useState(1)
  const [isLoadingLayout, setIsLoadingLayout] = useState(false)
  const [isGeneratingFinal, setIsGeneratingFinal] = useState(false)

  const [roomType, setRoomType] = useState('bedroom')
  const [roomLengthFt, setRoomLengthFt] = useState('12')
  const [roomBreadthFt, setRoomBreadthFt] = useState('10')
  const [targetBudget, setTargetBudget] = useState('15000')
  const [aesthetic, setAesthetic] = useState('modern')
  const [colorTheme, setColorTheme] = useState('warm neutral')

  const [furnitureSelection, setFurnitureSelection] = useState(() => ({
    bed: true,
    wardrobe: true,
    nightstand: true,
    table: false,
    chair: false,
    rug: false,
  }))

  const [furnitureLayout, setFurnitureLayout] = useState({})
  const [furnitureDimensions, setFurnitureDimensions] = useState({})
  const [sketchDataUrl, setSketchDataUrl] = useState('')
  const [sketchSvg, setSketchSvg] = useState('')
  const [dragState, setDragState] = useState(null)
  const [selectedFurniture, setSelectedFurniture] = useState(null)

  const roomRef = useRef(null)

  const roomLength = Math.max(Number(roomLengthFt || 0), 1)
  const roomBreadth = Math.max(Number(roomBreadthFt || 0), 1)
  const roomCategory = useMemo(() => getRoomCategory(roomType), [roomType])
  const availableFurnitureOptions = useMemo(
    () => ROOM_FURNITURE_OPTIONS[roomCategory] || ROOM_FURNITURE_OPTIONS.bedroom,
    [roomCategory],
  )

  useEffect(() => {
    const resetSelection = {}
    availableFurnitureOptions.forEach((item, index) => {
      resetSelection[item.key] = index < 3
    })
    setFurnitureSelection(resetSelection)
    setFurnitureLayout({})
    setSketchDataUrl('')
    setSketchSvg('')
  }, [availableFurnitureOptions])

  // Real-time SVG sketch regeneration when furniture layout changes (Step 3)
  useEffect(() => {
    if (!furnitureLayout || Object.keys(furnitureLayout).length === 0) {
      return
    }

    // Only regenerate after user leaves Step 2 (Step 3+)
    if (step < 3) {
      return
    }

    const regenerateSketch = () => {
      try {
        const result = generateSketchSvg({ roomType, roomLengthFt: Number(roomLengthFt || 0), roomBreadthFt: Number(roomBreadthFt || 0), styleName: aesthetic, colorTheme, furnitureLayout })
        setSketchDataUrl(result.sketchDataUrl || '')
        setSketchSvg(result.sketchSvg || '')
      } catch (error) {
        console.error('Failed to regenerate sketch:', error)
      }
    }

    // Debounce rapid furniture position changes (e.g., during dragging)
    const debounceTimer = setTimeout(regenerateSketch, 300)
    return () => clearTimeout(debounceTimer)
  }, [furnitureLayout, step, roomType, roomLengthFt, roomBreadthFt, aesthetic, colorTheme])

  const scale = useMemo(() => {
    const sx = (ROOM_CANVAS_W - ROOM_PADDING * 2) / roomLength
    const sy = (ROOM_CANVAS_H - ROOM_PADDING * 2) / roomBreadth
    return Math.min(sx, sy)
  }, [roomLength, roomBreadth])

  const selectedCount = useMemo(
    () => Object.values(furnitureSelection).filter(Boolean).length,
    [furnitureSelection],
  )

  const updateFurnitureFlag = (key, value) => {
    setFurnitureSelection((prev) => ({ ...prev, [key]: value }))
  }

  const updateFurnitureDimension = (itemName, dimension, value) => {
    const numValue = Math.max(0.5, Number(value) || 0.5)
    setFurnitureDimensions((prev) => ({
      ...prev,
      [itemName]: {
        ...(prev[itemName] || furnitureLayout[itemName]),
        [dimension]: Number(numValue.toFixed(2)),
      },
    }))
    
    // Update the layout with new dimensions
    setFurnitureLayout((prev) => ({
      ...prev,
      [itemName]: {
        ...prev[itemName],
        [dimension === 'w' ? 'w' : 'h']: Number(numValue.toFixed(2)),
      },
    }))
  }

  const canContinueFromSetup =
    roomType.trim().length > 0 &&
    Number(roomLengthFt || 0) > 0 &&
    Number(roomBreadthFt || 0) > 0 &&
    Number(targetBudget || 0) > 0 &&
    aesthetic.trim().length > 0 &&
    colorTheme.trim().length > 0

  const beginDrag = (event, itemName) => {
    const nodeRect = roomRef.current?.getBoundingClientRect()
    const item = furnitureLayout[itemName]
    if (!nodeRect || !item) {
      return
    }

    const itemLeft = ROOM_PADDING + item.x * scale
    const itemTop = ROOM_PADDING + item.y * scale

    setDragState({
      itemName,
      offsetX: event.clientX - (nodeRect.left + itemLeft),
      offsetY: event.clientY - (nodeRect.top + itemTop),
    })
  }

  const onRoomMouseMove = (event) => {
    if (!dragState || !roomRef.current) {
      return
    }

    const rect = roomRef.current.getBoundingClientRect()
    const current = furnitureLayout[dragState.itemName]
    if (!current) {
      return
    }

    const pxX = event.clientX - rect.left - dragState.offsetX - ROOM_PADDING
    const pxY = event.clientY - rect.top - dragState.offsetY - ROOM_PADDING

    const ftXRaw = pxX / scale
    const ftYRaw = pxY / scale

    const maxX = Math.max(0, roomLength - current.w)
    const maxY = Math.max(0, roomBreadth - current.h)

    const nextX = clamp(ftXRaw, 0, maxX)
    const nextY = clamp(ftYRaw, 0, maxY)

    setFurnitureLayout((prev) => ({
      ...prev,
      [dragState.itemName]: {
        ...prev[dragState.itemName],
        x: Number(nextX.toFixed(2)),
        y: Number(nextY.toFixed(2)),
      },
    }))
  }

  const stopDrag = () => {
    if (dragState) {
      setDragState(null)
    }
  }

  const handleStepTwoNext = async () => {
    if (selectedCount === 0) {
      window.alert('Select at least one furniture item first.')
      return
    }
    // Generate initial layout entirely on the frontend (instant)
    setIsLoadingLayout(true)
    try {
      const layout = initializeFurnitureLayout(Number(roomLengthFt || 0), Number(roomBreadthFt || 0), furnitureSelection)
      setFurnitureLayout(layout || {})
      
      // Initialize custom dimensions from layout
      const dims = {}
      Object.entries(layout).forEach(([key, item]) => {
        dims[key] = { w: item.w, h: item.h }
      })
      setFurnitureDimensions(dims)
      
      // Generate an immediate SVG sketch data URL
      const svg = generateSketchSvg({ roomType, roomLengthFt: Number(roomLengthFt || 0), roomBreadthFt: Number(roomBreadthFt || 0), furnitureLayout: layout, styleName: aesthetic, colorTheme })
      setSketchDataUrl(svg.sketchDataUrl || '')
      setSketchSvg(svg.sketchSvg || '')
      setStep(3)
    } finally {
      setIsLoadingLayout(false)
    }
  }

  const handleGenerateFinal = async (regenerateSketchFirst = false) => {
    if (!Object.keys(furnitureLayout).length) {
      window.alert('Initialize and arrange the layout first.')
      return
    }

    setIsGeneratingFinal(true)
    try {
      let latestSketchDataUrl = sketchDataUrl
      let latestSketchSvg = sketchSvg

      if (regenerateSketchFirst) {
        const sketchResult = generateSketchSvg({ roomType, roomLengthFt: Number(roomLengthFt || 0), roomBreadthFt: Number(roomBreadthFt || 0), styleName: aesthetic, colorTheme, furnitureLayout })
        latestSketchDataUrl = sketchResult?.sketchDataUrl || ''
        latestSketchSvg = sketchResult?.sketchSvg || ''
        if (latestSketchDataUrl) {
          setSketchDataUrl(latestSketchDataUrl)
        }
        setSketchSvg(latestSketchSvg)
      }

      const result = await generateFromLayout({
        roomType,
        roomLengthFt: Number(roomLengthFt || 0),
        roomBreadthFt: Number(roomBreadthFt || 0),
        furnitureLayout,
        aesthetic,
        colorTheme,
        targetBudget: Number(targetBudget || 0),
        qualityProfile: 'quality',
        renderRealistic: true,
      })

      const finalResult = {
        ...result,
        sketchDataUrl: result?.sketchDataUrl || latestSketchDataUrl || '',
        sketchSvg: result?.sketchSvg || latestSketchSvg || '',
      }

      const payload = {
        roomType,
        roomLengthFt: Number(roomLengthFt || 0),
        roomBreadthFt: Number(roomBreadthFt || 0),
        roomSizeSqFt: Number(roomLengthFt || 0) * Number(roomBreadthFt || 0),
        targetBudget: Number(targetBudget || 0),
        aesthetic,
        colorTheme,
        qualityProfile: 'fast',
        renderRealistic: true,
        furnitureSelection,
        furnitureLayout,
        sketchDataUrl: latestSketchDataUrl,
        sketchSvg: latestSketchSvg,
      }

      const updatedAt = Date.now()
      saveDesignContext({ payload, result: finalResult, updatedAt })
      addRecentProject({
        id: `${updatedAt}-${Math.random().toString(16).slice(2, 8)}`,
        title: `${roomType} • ${aesthetic}`,
        roomType,
        aesthetic,
        colorTheme,
        roomLengthFt: payload.roomLengthFt,
        roomBreadthFt: payload.roomBreadthFt,
        targetBudget: payload.targetBudget,
        budgetEstimate: Number(finalResult?.budgetEstimate || payload.targetBudget || 0),
        sketchUrl: finalResult?.sketchDataUrl || finalResult?.sketchUrl || '',
        imageUrl: finalResult?.imageData || finalResult?.imageUrl || '',
        updatedAt,
      })

      navigate('/ai-result', {
        state: {
          ...payload,
          precomputedResult: finalResult,
          skipAutoGenerate: true,
        },
      })
    } catch (error) {
      window.alert(error?.response?.data?.message || 'Failed to generate final output.')
    } finally {
      setIsGeneratingFinal(false)
    }
  }

  const handleStepThreeNext = () => {
    if (!Object.keys(furnitureLayout).length) {
      window.alert('Initialize and arrange the layout first.')
      return
    }

    // Ensure latest sketch is generated in frontend before moving to final step.
    const sketchResult = generateSketchSvg({
      roomType,
      roomLengthFt: Number(roomLengthFt || 0),
      roomBreadthFt: Number(roomBreadthFt || 0),
      styleName: aesthetic,
      colorTheme,
      furnitureLayout,
    })
    setSketchDataUrl(sketchResult?.sketchDataUrl || '')
    setSketchSvg(sketchResult?.sketchSvg || '')
    setStep(4)
  }

  // For Step 3 (layout editing), use 3-column professional workspace
  if (step === 3) {
    return (
      <main className="flex h-screen bg-gradient-to-br from-slate-50 to-slate-100 overflow-hidden">
        {/* LEFT SIDEBAR */}
        <aside className="w-80 border-r border-slate-200 bg-white shadow-sm overflow-y-auto">
          <div className="p-6 space-y-6">
            {/* Header */}
            <div>
              <h1 className="font-display text-2xl font-semibold text-slate-950">Layout Editor</h1>
              <p className="mt-2 text-sm text-slate-600">Arrange furniture on your room canvas</p>
            </div>

            {/* Step Indicator */}
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Progress</p>
              <div className="flex flex-wrap gap-2">
                {STEPS.map((item) => (
                  <span key={item.id} className={getStepChipClass(item.id, step)}>
                    {item.id}
                  </span>
                ))}
              </div>
            </div>

            {/* Room Details Card */}
            <div className="bg-gradient-to-br from-teal-50 to-cyan-50 rounded-xl p-4 border border-teal-100">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-700 mb-3">Room Details</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Type:</span>
                  <span className="font-semibold text-slate-900 capitalize">{roomType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Size:</span>
                  <span className="font-semibold text-slate-900">{roomLength}×{roomBreadth} ft</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Style:</span>
                  <span className="font-semibold text-slate-900 capitalize">{aesthetic}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Budget:</span>
                  <span className="font-semibold text-slate-900">${Number(targetBudget || 0)}</span>
                </div>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                <p className="text-xs font-semibold text-slate-500 uppercase">Items</p>
                <p className="text-lg font-bold text-slate-900 mt-1">{Object.keys(furnitureLayout).length}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                <p className="text-xs font-semibold text-slate-500 uppercase">Selected</p>
                <p className="text-lg font-bold text-slate-900 mt-1">{selectedFurniture ? '1' : '0'}</p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <Button 
                variant="secondary" 
                onClick={() => setStep(2)}
                className="w-full"
              >
                ← Back
              </Button>
              <Button 
                onClick={handleStepThreeNext}
                disabled={!Object.keys(furnitureLayout).length}
                className="w-full"
              >
                Next →
              </Button>
            </div>
          </div>
        </aside>

        {/* CENTER CANVAS */}
        <section className="flex-1 flex flex-col overflow-hidden p-6 gap-4">
          {/* Canvas Header */}
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Interactive Room Layout</h2>
            <p className="text-sm text-slate-600 mt-1">Drag furniture to position • Click to select</p>
          </div>

          {/* Canvas Container - Large and dominant */}
          <div 
            ref={roomRef}
            className="flex-1 overflow-hidden rounded-2xl bg-white shadow-lg border border-slate-200"
            onMouseMove={onRoomMouseMove}
            onMouseUp={stopDrag}
            onMouseLeave={stopDrag}
          >
            <LayoutPreviewCanvas
              furnitureLayout={furnitureLayout}
              roomLength={roomLength}
              roomBreadth={roomBreadth}
              selectedFurniture={selectedFurniture}
              onFurnitureSelect={setSelectedFurniture}
              onDragStart={beginDrag}
              canvasWidth={1400}
              canvasHeight={900}
            />
          </div>
        </section>

        {/* RIGHT SIDEBAR */}
        <aside className="w-80 border-l border-slate-200 bg-white shadow-sm overflow-y-auto">
          <div className="p-6">
            <div className="space-y-1 mb-6">
              <h3 className="text-lg font-semibold text-slate-950">Furniture Controls</h3>
              <p className="text-sm text-slate-600">Edit positions & placement</p>
            </div>
            
            {/* Furniture Adjustment Panel */}
            <FurnitureAdjustmentPanel
              furnitureLayout={furnitureLayout}
              roomLength={roomLength}
              roomBreadth={roomBreadth}
              onLayoutUpdate={setFurnitureLayout}
              selectedFurniture={selectedFurniture}
              onSelectFurniture={setSelectedFurniture}
              onDimensionUpdate={updateFurnitureDimension}
            />
          </div>
        </aside>
      </main>
    )
  }

  // For other steps, use standard card layout
  return (
    <main className="app-shell page-enter">
      <Card>
        <h1 className="font-display text-2xl font-semibold text-slate-900">Interior Workflow Builder</h1>
        <p className="mt-1 text-sm text-slate-500">Complete each stage using Next to move forward through the workflow.</p>

        <div className="mt-5 flex flex-wrap gap-2">
          {STEPS.map((item) => (
            <span key={item.id} className={getStepChipClass(item.id, step)}>
              {item.id}. {item.title}
            </span>
          ))}
        </div>

        <section className="mt-6">
          {step === 1 ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-semibold text-slate-800">Step 1: Room Setup</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input id="roomType" label="Room Type" value={roomType} onChange={(e) => setRoomType(e.target.value)} required />
                <Input id="aesthetic" label="Aesthetic" value={aesthetic} onChange={(e) => setAesthetic(e.target.value)} required />
                <Input id="roomLengthFt" label="Length (ft)" type="number" value={roomLengthFt} onChange={(e) => setRoomLengthFt(e.target.value)} required />
                <Input id="roomBreadthFt" label="Breadth (ft)" type="number" value={roomBreadthFt} onChange={(e) => setRoomBreadthFt(e.target.value)} required />
                <Input id="targetBudget" label="Target Budget" type="number" value={targetBudget} onChange={(e) => setTargetBudget(e.target.value)} required />
                <Input id="colorTheme" label="Color Theme" value={colorTheme} onChange={(e) => setColorTheme(e.target.value)} required />
              </div>
              <div className="flex justify-end">
                <Button onClick={() => setStep(2)} disabled={!canContinueFromSetup}>Next</Button>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-semibold text-slate-800">Step 2: Select Furniture</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {availableFurnitureOptions.map((item) => {
                  const checked = Boolean(furnitureSelection[item.key])
                  return (
                  <label
                    key={item.key}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-all duration-300 hover:shadow-sm ${
                      checked
                        ? 'border-teal-300 bg-teal-50 text-teal-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => updateFurnitureFlag(item.key, e.target.checked)}
                      className="h-4 w-4 accent-teal-600"
                    />
                    {item.label}
                  </label>
                )})}
              </div>
              <p className="text-xs text-slate-500">Selected: {selectedCount}</p>
              <div className="flex items-center justify-between gap-2">
                <Button variant="secondary" onClick={() => setStep(1)}>Back</Button>
                <div className="flex items-center gap-2">
                  {isLoadingLayout ? <LoadingSpinner label="Building initial layout..." /> : null}
                  <Button onClick={handleStepTwoNext} disabled={isLoadingLayout}>Next</Button>
                </div>
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-semibold text-slate-800">Step 4: Generate Final Output + Cost Estimation</p>
              <p className="text-xs text-slate-600">
                Final generation includes your 2D sketch, realistic render, and estimated cost. This output will be saved to Recent Projects.
              </p>

              {sketchDataUrl ? (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-slate-800">2D Sketch Preview (Frontend)</p>
                  <img
                    src={sketchDataUrl}
                    alt="Frontend generated 2D sketch"
                    className="max-h-64 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
                  />
                </div>
              ) : null}

              <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                <p><span className="font-semibold text-slate-900">Room:</span> {roomType}</p>
                <p><span className="font-semibold text-slate-900">Size:</span> {roomLength}ft x {roomBreadth}ft</p>
                <p><span className="font-semibold text-slate-900">Target Budget:</span> ${Number(targetBudget || 0)}</p>
                <p><span className="font-semibold text-slate-900">Aesthetic:</span> {aesthetic}</p>
                <p><span className="font-semibold text-slate-900">Color Theme:</span> {colorTheme}</p>
              </div>

              <div className="flex items-center justify-between gap-2">
                <Button variant="secondary" onClick={() => setStep(3)}>Back</Button>
                <div className="flex items-center gap-2">
                  {isGeneratingFinal ? <LoadingSpinner label="Generating final output..." /> : null}
                  <Button onClick={handleGenerateFinal} disabled={isGeneratingFinal}>Generate Final Output</Button>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </Card>
    </main>
  )
}

export default AiInputPage
