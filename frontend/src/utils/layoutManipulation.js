/**
 * Layout Manipulation Utilities
 * Deterministic, coordinate-based furniture positioning logic
 * Ensures no overlapping, maintains boundaries and spacing
 */

const FURNITURE_SPACING = 0.5; // Minimum spacing in feet between furniture

/**
 * Check if two furniture items overlap
 */
export function checkOverlap(item1, item2) {
  const { x: x1, y: y1, w: w1, h: h1 } = item1;
  const { x: x2, y: y2, w: w2, h: h2 } = item2;

  const minSpacing = FURNITURE_SPACING;

  return !(
    x1 + w1 + minSpacing <= x2 ||
    x2 + w2 + minSpacing <= x1 ||
    y1 + h1 + minSpacing <= y2 ||
    y2 + h2 + minSpacing <= y1
  );
}

/**
 * Find all overlapping furniture for a given item
 */
export function findOverlaps(itemName, position, allFurniture) {
  const overlaps = [];
  Object.entries(allFurniture).forEach(([name, furnitureData]) => {
    if (name === itemName) return;
    if (checkOverlap(position, furnitureData)) {
      overlaps.push(name);
    }
  });
  return overlaps;
}

/**
 * Clamp position to room boundaries with furniture dimensions
 */
export function clampToBoundary(position, roomLength, roomBreadth) {
  const { x, y, w, h } = position;
  const minSpacing = 0.2; // Slightly larger minimum spacing from walls

  return {
    x: Math.max(minSpacing, Math.min(x, Math.max(minSpacing, roomLength - w - minSpacing))),
    y: Math.max(minSpacing, Math.min(y, Math.max(minSpacing, roomBreadth - h - minSpacing))),
    w,
    h,
  };
}

/**
 * Calculate position based on placement preference
 * Returns { x, y } coordinates for top-left corner of furniture
 */
export function getPositionFromPreference(preference, furniture, roomLength, roomBreadth) {
  const { w, h } = furniture;
  const padding = 1; // 1 foot from walls for preference-based positions
  let x, y;

  switch (preference) {
    case 'top-left':
      x = padding;
      y = padding;
      break;
    case 'top-center':
      x = (roomLength - w) / 2;
      y = padding;
      break;
    case 'top-right':
      x = Math.max(padding, roomLength - w - padding);
      y = padding;
      break;
    case 'middle-left':
      x = padding;
      y = (roomBreadth - h) / 2;
      break;
    case 'center':
      x = (roomLength - w) / 2;
      y = (roomBreadth - h) / 2;
      break;
    case 'middle-right':
      x = Math.max(padding, roomLength - w - padding);
      y = (roomBreadth - h) / 2;
      break;
    case 'bottom-left':
      x = padding;
      y = Math.max(padding, roomBreadth - h - padding);
      break;
    case 'bottom-center':
      x = (roomLength - w) / 2;
      y = Math.max(padding, roomBreadth - h - padding);
      break;
    case 'bottom-right':
      x = Math.max(padding, roomLength - w - padding);
      y = Math.max(padding, roomBreadth - h - padding);
      break;
    case 'near-wall-top':
      x = (roomLength - w) / 2;
      y = padding;
      break;
    case 'near-wall-bottom':
      x = (roomLength - w) / 2;
      y = Math.max(padding, roomBreadth - h - padding);
      break;
    case 'near-wall-left':
      x = padding;
      y = (roomBreadth - h) / 2;
      break;
    case 'near-wall-right':
      x = Math.max(padding, roomLength - w - padding);
      y = (roomBreadth - h) / 2;
      break;
    default:
      return furniture; // Return original position if preference not recognized
  }

  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    w,
    h,
  };
}

/**
 * Apply preference to single furniture and check for overlaps
 */
export function applyPlacementPreference(
  itemName,
  preference,
  furniture,
  allFurniture,
  roomLength,
  roomBreadth,
) {
  const newPosition = getPositionFromPreference(preference, furniture, roomLength, roomBreadth);
  const clamped = clampToBoundary(newPosition, roomLength, roomBreadth);

  // Check for overlaps
  const overlaps = findOverlaps(itemName, clamped, allFurniture);

  return {
    position: clamped,
    hasOverlaps: overlaps.length > 0,
    overlappingItems: overlaps,
  };
}

/**
 * Update furniture position with validation
 * Returns { success, position, conflicts } object
 */
export function updateFurniturePosition(
  itemName,
  newPosition,
  allFurniture,
  roomLength,
  roomBreadth,
) {
  // Clamp to boundaries first
  const clamped = clampToBoundary(newPosition, roomLength, roomBreadth);

  // Check for overlaps with other furniture
  const overlaps = findOverlaps(itemName, clamped, allFurniture);

  return {
    success: overlaps.length === 0,
    position: clamped,
    conflicts: overlaps,
    outOfBounds: JSON.stringify(newPosition) !== JSON.stringify(clamped),
  };
}

/**
 * Attempt automatic repositioning to resolve conflicts
 * Tries different positions based on placement preferences
 */
export function autoResolveConflict(
  itemName,
  furniture,
  allFurniture,
  roomLength,
  roomBreadth,
) {
  const preferences = [
    'center',
    'top-left',
    'top-right',
    'bottom-left',
    'bottom-right',
    'middle-left',
    'middle-right',
    'top-center',
    'bottom-center',
    'near-wall-left',
    'near-wall-right',
    'near-wall-top',
    'near-wall-bottom',
  ];

  for (const preference of preferences) {
    const result = applyPlacementPreference(
      itemName,
      preference,
      furniture,
      allFurniture,
      roomLength,
      roomBreadth,
    );

    if (!result.hasOverlaps) {
      return {
        success: true,
        position: result.position,
        appliedPreference: preference,
      };
    }
  }

  // If all preferences result in overlaps, return center position anyway
  return {
    success: false,
    position: getPositionFromPreference('center', furniture, roomLength, roomBreadth),
    appliedPreference: 'center',
    warning: 'Could not resolve all conflicts. Item may still overlap.',
  };
}

/**
 * Batch update multiple furniture positions
 * Validates and repositions systematically
 */
export function batchUpdatePositions(updates, allFurniture, roomLength, roomBreadth) {
  const results = {};
  const finalLayout = { ...allFurniture };

  // Apply updates in order, checking for conflicts with previously updated items
  Object.entries(updates).forEach(([itemName, newPosition]) => {
    const updateResult = updateFurniturePosition(itemName, newPosition, finalLayout, roomLength, roomBreadth);

    results[itemName] = updateResult;

    if (updateResult.success) {
      finalLayout[itemName] = updateResult.position;
    } else {
      // Try auto-resolution if manual update failed
      const resolveResult = autoResolveConflict(
        itemName,
        allFurniture[itemName],
        finalLayout,
        roomLength,
        roomBreadth,
      );
      results[itemName] = {
        ...updateResult,
        autoResolvedTo: resolveResult.appliedPreference,
        success: resolveResult.success,
      };
      if (resolveResult.success) {
        finalLayout[itemName] = resolveResult.position;
      }
    }
  });

  return {
    finalLayout,
    results,
    successCount: Object.values(results).filter((r) => r.success).length,
    conflictCount: Object.values(results).filter((r) => !r.success).length,
  };
}

/**
 * Calculate furniture statistics
 */
export function calculateLayoutStats(furnitureLayout, roomLength, roomBreadth) {
  const stats = {
    totalItems: Object.keys(furnitureLayout).length,
    totalFurnitureArea: 0,
    roomArea: roomLength * roomBreadth,
    furniturePercentage: 0,
    hasConflicts: false,
  };

  // Calculate total furniture area
  Object.values(furnitureLayout).forEach((item) => {
    stats.totalFurnitureArea += item.w * item.h;
  });

  stats.furniturePercentage = Number(
    ((stats.totalFurnitureArea / stats.roomArea) * 100).toFixed(1),
  );

  // Check for conflicts
  const itemNames = Object.keys(furnitureLayout);
  for (let i = 0; i < itemNames.length; i++) {
    for (let j = i + 1; j < itemNames.length; j++) {
      if (checkOverlap(furnitureLayout[itemNames[i]], furnitureLayout[itemNames[j]])) {
        stats.hasConflicts = true;
        break;
      }
    }
    if (stats.hasConflicts) break;
  }

  return stats;
}
