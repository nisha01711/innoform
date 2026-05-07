// Frontend layout generator: creates initial furniture positions and SVG sketch
// Lightweight, synchronous functions to avoid backend dependency for sketch generation
import bedImg from '../assets/furniture/bed.jpeg?inline'
import bedStandImg from '../assets/furniture/bed_stand.jpeg?inline'
import chairImg from '../assets/furniture/chair.jpeg?inline'
import tableImg from '../assets/furniture/table.jpeg?inline'
import sofaImg from '../assets/furniture/sofa.jpeg?inline'
import rugImg from '../assets/furniture/rug.jpeg?inline'
import wardrobeImg from '../assets/furniture/wardrobe.jpeg?inline'
import tvImg from '../assets/furniture/desk.jpeg?inline'
import deskImg from '../assets/furniture/desk.jpeg?inline'
import cabinetImg from '../assets/furniture/cabinet.jpeg?inline'
import coffeeTableImg from '../assets/furniture/table.jpeg?inline'
import diningTableImg from '../assets/furniture/dining_table.jpeg?inline'
import diningChairImg from '../assets/furniture/chair.jpeg?inline'
import sinkImg from '../assets/furniture/sink.jpeg?inline'

const DEFAULT_FURNITURE = {
  bed: { w: 6.0, h: 5.0 },
  wardrobe: { w: 5.0, h: 2.2 },
  nightstand: { w: 1.8, h: 1.8 },
  table: { w: 4.0, h: 4.0 },
  chair: { w: 2.0, h: 2.0 },
  rug: { w: 5.0, h: 3.5 },
  sofa: { w: 6.0, h: 3.0 },
  tv: { w: 4.0, h: 1.0 },
  desk: { w: 5.0, h: 2.5 },
  cabinet: { w: 3.0, h: 1.5 },
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v))
}

export function initializeFurnitureLayout(roomLengthFt, roomBreadthFt, furnitureSelection) {
  const roomW = Math.max(Number(roomLengthFt) || 1, 1)
  const roomH = Math.max(Number(roomBreadthFt) || 1, 1)
  const layout = {}

  function addItem(key, x, y, typeKey = key) {
    const spec = DEFAULT_FURNITURE[typeKey]
    if (!spec) return
    const itemKey = key
    layout[itemKey] = { x: clamp(Number(x) || 0, 0, Math.max(0, roomW - spec.w)), y: clamp(Number(y) || 0, 0, Math.max(0, roomH - spec.h)), w: spec.w, h: spec.h }
  }

  // Reference-like bedroom placement: bed on upper-center, nightstands around it,
  // round table/ottoman on the left, wardrobe on the right.
  if (furnitureSelection.bed) addItem('bed', Math.max(0, (roomW - 6.0) / 2), 0.2)
  if (furnitureSelection.nightstand) {
    if (layout.bed) {
      const bed = layout.bed
      addItem('nightstand', clamp(bed.x - 1.6, 0, roomW - 1.8), bed.y + 0.2)
      addItem('nightstand_right', clamp(bed.x + bed.w + 0.05, 0, roomW - 1.8), bed.y + 0.2, 'nightstand')
    } else {
      addItem('nightstand', 0, 0)
    }
  }
  if (furnitureSelection.table) addItem('table', Math.max(0.6, roomW * 0.14), Math.max(roomH * 0.18, 1.0))
  if (furnitureSelection.chair) addItem('chair', Math.max(0, (roomW - 2.0) / 2), Math.max(0, roomH - 2.0))
  if (furnitureSelection.rug) addItem('rug', Math.max(0, (roomW - 5.0) / 2), Math.max(0, (roomH - 3.5) / 2))
  if (furnitureSelection.sofa) addItem('sofa', 0.4, Math.max(0, roomH - 3.2))
  if (furnitureSelection.tv) addItem('tv', Math.max(0, roomW - 4.0), 0.4)
  if (furnitureSelection.desk) addItem('desk', Math.max(0, roomW - 5.0), 0.4)
  if (furnitureSelection.cabinet) addItem('cabinet', Math.max(0, roomW - 3.2), Math.max(0, roomH - 1.8))

  return layout
}

function escapeXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function toMmLabel(ft) {
  const mm = Math.round((Number(ft) || 0) * 304.8)
  return `${mm} mm`
}

function titleCase(text) {
  return String(text || '')
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

// Furniture image mapping: map each furniture key to its corresponding image
const FURNITURE_IMAGES = {
  bed: bedImg,
  nightstand: bedStandImg,
  nightstand_right: bedStandImg,
  chair: chairImg,
  table: tableImg,
  sofa: sofaImg,
  rug: rugImg,
  wardrobe: wardrobeImg,
  tv: tvImg,
  desk: deskImg,
  cabinet: cabinetImg,
  coffee_table: coffeeTableImg,
  dining_table: diningTableImg,
  dining_chair: diningChairImg,
  sink: sinkImg,
}

function getFurnitureImage(key) {
  const keyLower = String(key || '').toLowerCase()
  return FURNITURE_IMAGES[keyLower] || null
}

function renderFurnitureSymbol(name, x, y, w, h) {
  const key = String(name || '').toLowerCase()
  const imageHref = getFurnitureImage(key)
  
  if (!imageHref) {
    // Fallback: simple outline + text
    return `
    <g data-key="${escapeXml(key)}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#111111" stroke-width="1.2" rx="1"/>
      <text x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" font-size="8" fill="#111111">${escapeXml(titleCase(key))}</text>
    </g>`
  }

  // Render individual furniture image with proper aspect ratio scaling
  return `
  <g data-key="${escapeXml(key)}">
    <image x="${x}" y="${y}" width="${w}" height="${h}" href="${imageHref}" preserveAspectRatio="xMidYMid slice"/>
  </g>`
}

export function generateSketchSvg({ roomType = 'room', roomLengthFt = 10, roomBreadthFt = 10, furnitureLayout = {}, styleName = '', colorTheme = '' } = {}) {
  // Architectural-style single-room floor plan rendered fully in frontend SVG.
  const VIEW_W = 1400
  const VIEW_H = 980
  const roomWft = Math.max(Number(roomLengthFt) || 1, 1)
  const roomHft = Math.max(Number(roomBreadthFt) || 1, 1)

  const marginLeft = 220
  const marginTop = 150
  const drawW = 1020
  const drawH = 760
  const wall = 20

  const scale = Math.min(drawW / roomWft, drawH / roomHft)
  const roomPxW = roomWft * scale
  const roomPxH = roomHft * scale
  const roomX = marginLeft + (drawW - roomPxW) / 2
  const roomY = marginTop + (drawH - roomPxH) / 2
  const innerX = roomX + wall
  const innerY = roomY + wall
  const innerW = Math.max(1, roomPxW - wall * 2)
  const innerH = Math.max(1, roomPxH - wall * 2)

  // Top wall opening (door) for technical look
  const doorW = Math.min(innerW * 0.24, 200)
  const doorX = innerX + innerW * 0.32
  const doorY = innerY

  const thirdA = roomWft * 0.33
  const thirdB = roomWft * 0.34
  const thirdC = Math.max(0, roomWft - thirdA - thirdB)

  let furnitureRects = ''
  Object.entries(furnitureLayout).forEach(([key, f]) => {
    const x = innerX + (f.x || 0) * scale
    const y = innerY + (f.y || 0) * scale
    const w = Math.max(26, (f.w || 1) * scale)
    const h = Math.max(22, (f.h || 1) * scale)
    furnitureRects += renderFurnitureSymbol(key, x, y, w, h)
  })

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="980" viewBox="0 0 1400 980">
  <defs>
    <pattern id="wallHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <line x1="0" y1="0" x2="0" y2="8" stroke="#a9afb6" stroke-width="2"/>
    </pattern>
    <marker id="arrow" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
      <path d="M0,0 L8,4 L0,8 Z" fill="#1f2937"/>
    </marker>
  </defs>

  <rect x="0" y="0" width="1400" height="980" fill="#f7f8fa"/>

  <text x="700" y="58" text-anchor="middle" font-size="28" fill="#111827" font-family="Segoe UI, Arial, sans-serif">${escapeXml(titleCase(roomType))} Floor Plan</text>
  <text x="700" y="88" text-anchor="middle" font-size="16" fill="#4b5563" font-family="Segoe UI, Arial, sans-serif">${escapeXml(titleCase(styleName))} | ${escapeXml(titleCase(colorTheme))}</text>

  <rect x="${roomX}" y="${roomY}" width="${roomPxW}" height="${roomPxH}" fill="none" stroke="#111111" stroke-width="8" vector-effect="non-scaling-stroke"/>
  <rect x="${innerX}" y="${innerY}" width="${innerW}" height="${innerH}" fill="#ffffff" stroke="#111111" stroke-width="1.2" vector-effect="non-scaling-stroke"/>

  <rect x="${doorX}" y="${doorY - 2}" width="${doorW}" height="${wall + 4}" fill="#ffffff"/>
  <line x1="${doorX}" y1="${doorY}" x2="${doorX + doorW}" y2="${doorY}" stroke="#111111" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
  <path d="M ${doorX} ${doorY + wall} A ${doorW} ${doorW} 0 0 1 ${doorX + doorW} ${doorY + wall}" fill="none" stroke="#111111" stroke-width="1.1" vector-effect="non-scaling-stroke"/>

  <g stroke="#eeeeee" stroke-opacity="0.65" stroke-width="1">
    <line x1="${innerX + innerW * 0.25}" y1="${innerY}" x2="${innerX + innerW * 0.25}" y2="${innerY + innerH}"/>
    <line x1="${innerX + innerW * 0.5}" y1="${innerY}" x2="${innerX + innerW * 0.5}" y2="${innerY + innerH}"/>
    <line x1="${innerX + innerW * 0.75}" y1="${innerY}" x2="${innerX + innerW * 0.75}" y2="${innerY + innerH}"/>
    <line x1="${innerX}" y1="${innerY + innerH * 0.33}" x2="${innerX + innerW}" y2="${innerY + innerH * 0.33}"/>
    <line x1="${innerX}" y1="${innerY + innerH * 0.66}" x2="${innerX + innerW}" y2="${innerY + innerH * 0.66}"/>
  </g>

  <text x="${innerX + innerW / 2}" y="${innerY + innerH / 2}" text-anchor="middle" font-size="14" fill="#111111" fill-opacity="0.7" font-family="Segoe UI, Arial, sans-serif">${escapeXml(titleCase(roomType))}</text>

  ${furnitureRects}

  <g stroke="#111111" stroke-width="1.2" fill="none">
    <line x1="${roomX}" y1="${roomY - 54}" x2="${roomX + roomPxW}" y2="${roomY - 54}" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
    <line x1="${roomX}" y1="${roomY - 66}" x2="${roomX}" y2="${roomY - 8}"/>
    <line x1="${roomX + roomPxW}" y1="${roomY - 66}" x2="${roomX + roomPxW}" y2="${roomY - 8}"/>
  </g>
  <text x="${roomX + roomPxW / 2}" y="${roomY - 66}" text-anchor="middle" font-size="12" fill="#111111" font-family="Segoe UI, Arial, sans-serif">${toMmLabel(roomWft)}</text>

  <g stroke="#111111" stroke-width="1" fill="none">
    <line x1="${roomX}" y1="${roomY - 96}" x2="${roomX + roomPxW * 0.33}" y2="${roomY - 96}" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
    <line x1="${roomX + roomPxW * 0.33}" y1="${roomY - 96}" x2="${roomX + roomPxW * 0.67}" y2="${roomY - 96}" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
    <line x1="${roomX + roomPxW * 0.67}" y1="${roomY - 96}" x2="${roomX + roomPxW}" y2="${roomY - 96}" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
    <line x1="${roomX + roomPxW * 0.33}" y1="${roomY - 106}" x2="${roomX + roomPxW * 0.33}" y2="${roomY - 8}"/>
    <line x1="${roomX + roomPxW * 0.67}" y1="${roomY - 106}" x2="${roomX + roomPxW * 0.67}" y2="${roomY - 8}"/>
  </g>
  <text x="${roomX + roomPxW * 0.165}" y="${roomY - 106}" text-anchor="middle" font-size="11" fill="#111111">${toMmLabel(thirdA)}</text>
  <text x="${roomX + roomPxW * 0.5}" y="${roomY - 106}" text-anchor="middle" font-size="11" fill="#111111">${toMmLabel(thirdB)}</text>
  <text x="${roomX + roomPxW * 0.835}" y="${roomY - 106}" text-anchor="middle" font-size="11" fill="#111111">${toMmLabel(thirdC)}</text>

  <g stroke="#111111" stroke-width="1.1" fill="none">
    <line x1="${roomX - 58}" y1="${roomY}" x2="${roomX - 58}" y2="${roomY + roomPxH}" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
    <line x1="${roomX - 68}" y1="${roomY}" x2="${roomX - 8}" y2="${roomY}"/>
    <line x1="${roomX - 68}" y1="${roomY + roomPxH}" x2="${roomX - 8}" y2="${roomY + roomPxH}"/>
  </g>
  <text x="${roomX - 78}" y="${roomY + roomPxH / 2}" text-anchor="middle" transform="rotate(-90 ${roomX - 78} ${roomY + roomPxH / 2})" font-size="12" fill="#111111">${toMmLabel(roomHft)}</text>
</svg>`

  const dataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
  return { sketchSvg: svg, sketchDataUrl: dataUrl }
}

export default {
  initializeFurnitureLayout,
  generateSketchSvg,
}
