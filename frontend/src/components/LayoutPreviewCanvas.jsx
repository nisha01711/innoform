import { useMemo } from 'react'

const GRID_SIZE = 1
const VIEWBOX_WIDTH = 1200
const VIEWBOX_HEIGHT = 840

const FURNITURE_VISUALS = {
  bed: { icon: '🛏', label: 'Bed', fill: '#dbeafe', fillSelected: '#bfdbfe' },
  sofa: { icon: '🛋', label: 'Sofa', fill: '#ffd7b5', fillSelected: '#ffcb98' },
  couch: { icon: '🛋', label: 'Sofa', fill: '#ffd7b5', fillSelected: '#ffcb98' },
  table: { icon: '◫', label: 'Table', fill: '#d8f6c8', fillSelected: '#c9efb1' },
  desk: { icon: '⌂', label: 'Desk', fill: '#eadcff', fillSelected: '#dcc6ff' },
  chair: { icon: '◔', label: 'Chair', fill: '#fff0c8', fillSelected: '#ffe59d' },
  wardrobe: { icon: '▥', label: 'Wardrobe', fill: '#ffd6d6', fillSelected: '#ffc5c5' },
  closet: { icon: '▥', label: 'Wardrobe', fill: '#ffd6d6', fillSelected: '#ffc5c5' },
  tv: { icon: '▭', label: 'TV Unit', fill: '#d9f0ff', fillSelected: '#c8e8ff' },
  television: { icon: '▭', label: 'TV Unit', fill: '#d9f0ff', fillSelected: '#c8e8ff' },
  rug: { icon: '◌', label: 'Rug', fill: '#eef2f7', fillSelected: '#dde4ef' },
  plant: { icon: '✿', label: 'Plant', fill: '#d7f7da', fillSelected: '#c4efc8' },
  nightstand: { icon: '▣', label: 'Nightstand', fill: '#ffe0e0', fillSelected: '#ffd0d0' },
  vanity: { icon: '▦', label: 'Vanity', fill: '#e4dcff', fillSelected: '#d7cbff' },
  shower: { icon: '◴', label: 'Shower', fill: '#d8f1ff', fillSelected: '#c7e8ff' },
  sink: { icon: '◯', label: 'Sink', fill: '#d4e9ff', fillSelected: '#c3def9' },
  island: { icon: '⬚', label: 'Island', fill: '#fff1c6', fillSelected: '#ffe79b' },
  cabinet: { icon: '▤', label: 'Cabinet', fill: '#e6e0ff', fillSelected: '#d8d0ff' },
}

function getFurnitureMeta(itemName) {
  return FURNITURE_VISUALS[itemName] || { icon: '◼', label: itemName, fill: '#dbeafe', fillSelected: '#bfdbfe' }
}

function LayoutPreviewCanvas({
  furnitureLayout,
  roomLength,
  roomBreadth,
  selectedFurniture = null,
  onFurnitureSelect = null,
  onDragStart = null,
  canvasWidth = 1200,
  canvasHeight = 780,
}) {
  const scale = useMemo(() => {
    const usableWidth = VIEWBOX_WIDTH - 140
    const usableHeight = VIEWBOX_HEIGHT - 180
    const sx = usableWidth / roomLength
    const sy = usableHeight / roomBreadth
    return Math.min(sx, sy)
  }, [roomLength, roomBreadth])

  const roomWidth = roomLength * scale
  const roomHeight = roomBreadth * scale
  const roomX = (VIEWBOX_WIDTH - roomWidth) / 2
  const roomY = 138

  const gridSizePx = GRID_SIZE * scale

  return (
    <section className="h-full w-full rounded-xl overflow-hidden bg-white flex flex-col">
      <div
        className="relative overflow-hidden flex-1"
      >
        <svg
          viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
          preserveAspectRatio="xMidYMid meet"
          className="workspace-grid absolute inset-0 h-full w-full"
          role="img"
          aria-label="Interactive room layout preview"
        >
          <defs>
            <linearGradient id="previewBg" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#eef4ff" />
            </linearGradient>

            <pattern id="previewGrid" width={gridSizePx} height={gridSizePx} patternUnits="userSpaceOnUse">
              <path d={`M ${gridSizePx} 0 L 0 0 0 ${gridSizePx}`} fill="none" stroke="#dbe4ee" strokeWidth="1" />
            </pattern>

            <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="16" stdDeviation="18" floodColor="#0f172a" floodOpacity="0.16" />
            </filter>

            <filter id="itemShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#0f172a" floodOpacity="0.14" />
            </filter>

            <marker id="arrowEnd" markerWidth="8" markerHeight="8" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#94a3b8" />
            </marker>
          </defs>

          <rect x="0" y="0" width={VIEWBOX_WIDTH} height={VIEWBOX_HEIGHT} fill="url(#previewBg)" />
          <rect x="56" y="56" width={VIEWBOX_WIDTH - 112} height={VIEWBOX_HEIGHT - 112} rx="32" fill="url(#previewGrid)" opacity="0.55" />

          <rect
            x={roomX}
            y={roomY}
            width={roomWidth}
            height={roomHeight}
            rx="18"
            fill="#ffffff"
            stroke="#0f172a"
            strokeWidth="6"
            filter="url(#softShadow)"
          />

          <rect
            x={roomX + 8}
            y={roomY + 8}
            width={roomWidth - 16}
            height={roomHeight - 16}
            rx="12"
            fill="transparent"
            stroke="#e2e8f0"
            strokeWidth="1"
          />

          <line x1={roomX} y1={roomY + roomHeight + 28} x2={roomX + roomWidth} y2={roomY + roomHeight + 28} stroke="#94a3b8" strokeWidth="1.5" markerEnd="url(#arrowEnd)" />
          <line x1={roomX} y1={roomY + roomHeight + 18} x2={roomX} y2={roomY + roomHeight + 38} stroke="#94a3b8" strokeWidth="1.5" />
          <line x1={roomX + roomWidth} y1={roomY + roomHeight + 18} x2={roomX + roomWidth} y2={roomY + roomHeight + 38} stroke="#94a3b8" strokeWidth="1.5" />
          <text x={roomX + roomWidth / 2} y={roomY + roomHeight + 52} fontSize="13" fontWeight="600" fill="#64748b" textAnchor="middle">
            {roomLength.toFixed(0)} ft
          </text>

          <line x1={roomX - 28} y1={roomY} x2={roomX - 28} y2={roomY + roomHeight} stroke="#94a3b8" strokeWidth="1.5" markerEnd="url(#arrowEnd)" />
          <line x1={roomX - 38} y1={roomY} x2={roomX - 18} y2={roomY} stroke="#94a3b8" strokeWidth="1.5" />

          {Object.entries(furnitureLayout).map(([itemName, furniture]) => {
            const isSelected = selectedFurniture === itemName
            const meta = getFurnitureMeta(itemName)
            const left = roomX + furniture.x * scale
            const top = roomY + furniture.y * scale
            const width = Math.max(72, furniture.w * scale)
            const height = Math.max(56, furniture.h * scale)
            const centerX = left + width / 2
            const centerY = top + height / 2

            return (
              <g
                key={itemName}
                className="cursor-grab active:cursor-grabbing"
                onMouseDown={(event) => {
                  onFurnitureSelect?.(itemName)
                  onDragStart?.(event, itemName)
                }}
                onClick={() => onFurnitureSelect?.(itemName)}
              >
                {isSelected ? (
                  <>
                    <line x1={roomX} y1={centerY} x2={left} y2={centerY} stroke="#14b8a6" strokeDasharray="6 6" strokeWidth="1.5" opacity="0.7" />
                    <line x1={centerX} y1={roomY} x2={centerX} y2={top} stroke="#14b8a6" strokeDasharray="6 6" strokeWidth="1.5" opacity="0.7" />
                  </>
                ) : null}

                <rect
                  x={left}
                  y={top}
                  width={width}
                  height={height}
                  rx="18"
                  fill={isSelected ? meta.fillSelected : meta.fill}
                  stroke={isSelected ? '#0f766e' : '#94a3b8'}
                  strokeWidth={isSelected ? '3' : '2'}
                  filter="url(#itemShadow)"
                />

                <rect
                  x={left + 12}
                  y={top + 12}
                  width={34}
                  height={34}
                  rx="12"
                  fill="rgba(255,255,255,0.92)"
                  stroke={isSelected ? '#0f766e' : '#cbd5e1'}
                  strokeWidth="1"
                />
                <text x={left + 29} y={top + 33} fontSize="18" textAnchor="middle" dominantBaseline="middle">
                  {meta.icon}
                </text>

                <text x={left + 56} y={top + 30} fontSize="14" fontWeight="700" fill="#0f172a">
                  {meta.label}
                </text>
                <text x={left + 56} y={top + 48} fontSize="11" fontWeight="600" fill="#475569">
                  {furniture.w.toFixed(1)} ft × {furniture.h.toFixed(1)} ft
                </text>

                {isSelected ? (
                  <g>
                    <rect x={left + width - 88} y={top + 10} width="78" height="26" rx="13" fill="#0f172a" opacity="0.86" />
                    <text x={left + width - 49} y={top + 28} fontSize="11" fontWeight="700" fill="white" textAnchor="middle">
                      Active
                    </text>

                    <text x={left} y={top - 14} fontSize="11" fill="#334155" fontWeight="600">
                      X {furniture.x.toFixed(1)} ft
                    </text>
                    <text x={left + 86} y={top - 14} fontSize="11" fill="#334155" fontWeight="600">
                      Y {furniture.y.toFixed(1)} ft
                    </text>
                  </g>
                ) : null}
              </g>
            )
          })}
        </svg>
      </div>

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center gap-4 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <span className="toolbar-pill">
          <span className="h-2 w-2 rounded-full bg-teal-500" />
          Soft furniture blocks
        </span>
        <span className="toolbar-pill">
          <span className="h-2 w-2 rounded-full bg-blue-400" />
          1 ft grid
        </span>
        <span className="toolbar-pill">
          <span className="h-2 w-2 rounded-full bg-cyan-500" />
          Selected item
        </span>
      </div>
    </section>
  )
}

export default LayoutPreviewCanvas
