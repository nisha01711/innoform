import { useCallback, useMemo, useState } from 'react'
import Button from './Button'
import {
  applyPlacementPreference,
  calculateLayoutStats,
  updateFurniturePosition,
  autoResolveConflict,
} from '../utils/layoutManipulation'

const PLACEMENT_PREFERENCES = [
  { value: 'top-left', label: 'Top-Left' },
  { value: 'top-center', label: 'Top-Center' },
  { value: 'top-right', label: 'Top-Right' },
  { value: 'middle-left', label: 'Middle-Left' },
  { value: 'center', label: 'Center' },
  { value: 'middle-right', label: 'Middle-Right' },
  { value: 'bottom-left', label: 'Bottom-Left' },
  { value: 'bottom-center', label: 'Bottom-Center' },
  { value: 'bottom-right', label: 'Bottom-Right' },
  { value: 'near-wall-top', label: 'Near Wall (Top)' },
  { value: 'near-wall-bottom', label: 'Near Wall (Bottom)' },
  { value: 'near-wall-left', label: 'Near Wall (Left)' },
  { value: 'near-wall-right', label: 'Near Wall (Right)' },
]

const FURNITURE_BADGES = {
  bed: '🛏',
  sofa: '🛋',
  couch: '🛋',
  table: '◫',
  desk: '⌂',
  chair: '◔',
  wardrobe: '▥',
  closet: '▥',
  tv: '▭',
  television: '▭',
  rug: '◌',
  plant: '✿',
  nightstand: '▣',
  vanity: '▦',
  shower: '◴',
  sink: '◯',
  island: '⬚',
  cabinet: '▤',
}

function getBadge(name) {
  return FURNITURE_BADGES[name] || '◼'
}

function FurnitureAdjustmentPanel({
  furnitureLayout,
  roomLength,
  roomBreadth,
  onLayoutUpdate,
  selectedFurniture,
  onSelectFurniture,
  onDimensionUpdate,
}) {
  const [adjustments, setAdjustments] = useState({})
  const [preferenceModes, setPreferenceModes] = useState({})

  const roomStats = useMemo(
    () => calculateLayoutStats(furnitureLayout, roomLength, roomBreadth),
    [furnitureLayout, roomLength, roomBreadth],
  )

  const selectedItem = selectedFurniture ? furnitureLayout[selectedFurniture] : null

  const handlePositionChange = useCallback((itemName, axis, value) => {
    const numValue = Math.max(0, Number(value) || 0)
    setAdjustments((prev) => ({
      ...prev,
      [itemName]: {
        ...(prev[itemName] || furnitureLayout[itemName]),
        [axis]: Number(numValue.toFixed(2)),
      },
    }))
  }, [furnitureLayout])

  const handlePreferenceChange = useCallback((itemName, preference) => {
    const furniture = furnitureLayout[itemName]
    const result = applyPlacementPreference(
      itemName,
      preference,
      furniture,
      furnitureLayout,
      roomLength,
      roomBreadth,
    )

    setPreferenceModes((prev) => ({
      ...prev,
      [itemName]: preference,
    }))

    setAdjustments((prev) => ({
      ...prev,
      [itemName]: result.position,
    }))
  }, [furnitureLayout, roomLength, roomBreadth])

  const handleApplyAdjustments = useCallback(() => {
    if (Object.keys(adjustments).length === 0) {
      return
    }

    const newLayout = { ...furnitureLayout }
    const conflicts = {}

    // Apply each adjustment and check for issues
    Object.entries(adjustments).forEach(([itemName, newPosition]) => {
      const result = updateFurniturePosition(
        itemName,
        newPosition,
        newLayout,
        roomLength,
        roomBreadth,
      )

      if (result.success) {
        newLayout[itemName] = result.position
      } else {
        conflicts[itemName] = result.conflicts
      }
    })

    // If there are conflicts, try auto-resolution
    if (Object.keys(conflicts).length > 0) {
      Object.entries(conflicts).forEach(([itemName, _]) => {
        const resolveResult = autoResolveConflict(
          itemName,
          furnitureLayout[itemName],
          newLayout,
          roomLength,
          roomBreadth,
        )
        if (resolveResult.success) {
          newLayout[itemName] = resolveResult.position
          delete conflicts[itemName]
        }
      })

      if (Object.keys(conflicts).length > 0) {
        alert(
          `Could not fully resolve conflicts for: ${Object.keys(conflicts).join(', ')}. Adjustments have been applied with best effort.`,
        )
      }
    }

    onLayoutUpdate(newLayout)
    setAdjustments({})
    setPreferenceModes({})
  }, [adjustments, furnitureLayout, roomLength, roomBreadth, onLayoutUpdate])

  const handleAutoResolveAll = useCallback(() => {
    const newLayout = { ...furnitureLayout }
    let resolved = 0

    Object.keys(furnitureLayout).forEach((itemName) => {
      const result = autoResolveConflict(
        itemName,
        furnitureLayout[itemName],
        newLayout,
        roomLength,
        roomBreadth,
      )
      if (result.success) {
        newLayout[itemName] = result.position
        resolved++
      }
    })

    onLayoutUpdate(newLayout)
    setAdjustments({})
    setPreferenceModes({})
    alert(`Auto-repositioned ${resolved} items to resolve conflicts.`)
  }, [furnitureLayout, roomLength, roomBreadth, onLayoutUpdate])

  const hasAdjustments = Object.keys(adjustments).length > 0

  return (
    <section className="flex flex-col gap-4 h-full">
      {/* Header Stats */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
          <p className="text-xs font-bold text-blue-700 uppercase tracking-wide">Items</p>
          <p className="text-2xl font-bold text-blue-900 mt-1">{roomStats.totalItems}</p>
        </div>
        <div className={`rounded-lg p-3 border text-center ${
          roomStats.hasConflicts 
            ? 'bg-rose-50 border-rose-200' 
            : 'bg-emerald-50 border-emerald-200'
        }`}>
          <p className={`text-xs font-bold uppercase tracking-wide ${
            roomStats.hasConflicts ? 'text-rose-700' : 'text-emerald-700'
          }`}>
            Status
          </p>
          <p className={`text-lg font-bold mt-1 ${
            roomStats.hasConflicts ? 'text-rose-900' : 'text-emerald-900'
          }`}>
            {roomStats.hasConflicts ? 'Issues' : 'Clear'}
          </p>
        </div>
      </div>

      {/* Scrollable Furniture List */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-2">
        {Object.entries(furnitureLayout).map(([itemName, furniture]) => {
          const isSelected = selectedFurniture === itemName
          const currentAdjustment = adjustments[itemName] || furniture

          return (
            <div
              key={itemName}
              className={`rounded-lg border p-3 cursor-pointer transition-all duration-200 ${
                isSelected
                  ? 'border-teal-400 bg-teal-50 shadow-md'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
              onClick={() => onSelectFurniture(itemName)}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <p className="font-semibold text-sm text-slate-900 capitalize">{itemName}</p>
                  <p className="text-xs text-slate-500">{furniture.w.toFixed(1)}×{furniture.h.toFixed(1)} ft</p>
                </div>
                <span className={`text-[10px] font-bold px-2 py-1 rounded-full whitespace-nowrap ${
                  isSelected 
                    ? 'bg-teal-200 text-teal-700' 
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {isSelected ? '✓ Selected' : 'Select'}
                </span>
              </div>

              {isSelected && (
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block mb-1">Width (ft)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.5"
                        value={currentAdjustment.w !== undefined ? currentAdjustment.w : 1}
                        onChange={(e) => onDimensionUpdate && onDimensionUpdate(itemName, 'w', e.target.value)}
                        className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block mb-1">Height (ft)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.5"
                        value={currentAdjustment.h !== undefined ? currentAdjustment.h : 1}
                        onChange={(e) => onDimensionUpdate && onDimensionUpdate(itemName, 'h', e.target.value)}
                        className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block mb-1">X (ft)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={currentAdjustment.x !== undefined ? currentAdjustment.x : 0}
                      onChange={(e) => handlePositionChange(itemName, 'x', e.target.value)}
                      className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block mb-1">Y (ft)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={currentAdjustment.y !== undefined ? currentAdjustment.y : 0}
                      onChange={(e) => handlePositionChange(itemName, 'y', e.target.value)}
                      className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block mb-1">Quick Placement</label>
                    <select
                      value={preferenceModes[itemName] || ''}
                      onChange={(e) => e.target.value && handlePreferenceChange(itemName, e.target.value)}
                      className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md focus:border-teal-400 focus:ring-2 focus:ring-teal-100 bg-white cursor-pointer"
                    >
                      <option value="">Select location...</option>
                      {PLACEMENT_PREFERENCES.map((pref) => (
                        <option key={pref.value} value={pref.value}>
                          {pref.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Action Buttons */}
      <div className="border-t border-slate-200 pt-4 space-y-2">
        <Button 
          onClick={handleApplyAdjustments} 
          disabled={!hasAdjustments}
          className="w-full !text-sm"
        >
          Apply Changes
        </Button>
        <Button 
          variant="secondary" 
          onClick={handleAutoResolveAll}
          className="w-full !text-sm"
        >
          Auto Resolve
        </Button>
      </div>
    </section>
  )
}

export default FurnitureAdjustmentPanel
