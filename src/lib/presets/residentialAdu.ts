import type { FloorPlan } from "@/lib/types";

/**
 * 520 sq ft Modern California Backyard ADU (26'-0" x 20'-0" = 312" x 240")
 * Real architectural circulation, full bathroom with walk-in shower, open living/kitchen
 * with waterfall island, dining foyer, and primary bedroom suite.
 *
 * Planted real code violations (4 Critical):
 *  1. Bathroom ADA turning circle: 54" Ø < 60" Ø (ADA 2010 §304.3.1)
 *     -> Dragging `w-bath-e` 8" east flips circle from rose-red to emerald-green!
 *  2. Bathroom Door clear width: 26" < 32" (ADA 2010 §404.2.3)
 *  3. Entry Hallway corridor width: 32" < 36" (IRC 2024 R311.6)
 *  4. Primary Bedroom missing emergency escape window (IRC 2024 R310.1)
 */
export const RESIDENTIAL_ADU_PRESET: FloorPlan = {
  id: "residential-adu",
  name: "Residential ADU",
  subtitle: "520 sq ft · 26' × 20' · Modern Backyard ADU",
  occupancy: "residential",
  widthInches: 312,
  heightInches: 240,
  walls: [
    // Exterior structural envelope (6" thick, locked)
    {
      id: "w-ext-n",
      start: { x: 0, y: 0 },
      end: { x: 312, y: 0 },
      thickness: 6,
      isExterior: true,
      locked: true,
      label: "North Exterior Wall",
    },
    {
      id: "w-ext-e",
      start: { x: 312, y: 0 },
      end: { x: 312, y: 240 },
      thickness: 6,
      isExterior: true,
      locked: true,
      label: "East Exterior Wall",
    },
    {
      id: "w-ext-s",
      start: { x: 312, y: 240 },
      end: { x: 0, y: 240 },
      thickness: 6,
      isExterior: true,
      locked: true,
      label: "South Exterior Wall",
    },
    {
      id: "w-ext-w",
      start: { x: 0, y: 240 },
      end: { x: 0, y: 0 },
      thickness: 6,
      isExterior: true,
      locked: true,
      label: "West Exterior Wall",
    },
    // Interior partitions (4" thick, draggable)
    {
      id: "w-bath-e",
      start: { x: 54, y: 0 },
      end: { x: 54, y: 108 },
      thickness: 4,
      label: "Bathroom East Partition",
    },
    {
      id: "w-bath-s",
      start: { x: 0, y: 108 },
      end: { x: 54, y: 108 },
      thickness: 4,
      label: "Bathroom South Wall",
    },
    {
      id: "w-liv-s",
      start: { x: 54, y: 108 },
      end: { x: 148, y: 108 },
      thickness: 4,
      label: "Living Media Partition",
    },
    {
      id: "w-corr-s",
      start: { x: 0, y: 140 },
      end: { x: 148, y: 140 },
      thickness: 4,
      label: "Hallway South Partition",
    },
    {
      id: "w-bed-e",
      start: { x: 148, y: 140 },
      end: { x: 148, y: 240 },
      thickness: 4,
      label: "Bedroom East Partition",
    },
  ],
  doors: [
    {
      id: "d-bath",
      wallId: "w-bath-s",
      offset: 12,
      width: 28,
      type: "hinged",
      swingSide: -1,
      label: "Bathroom Door",
    },
    {
      id: "d-bed",
      wallId: "w-corr-s",
      offset: 102,
      width: 34,
      type: "hinged",
      swingSide: 1,
      label: "Bedroom Door",
    },
    {
      id: "d-exit",
      wallId: "w-ext-e",
      offset: 168,
      width: 36,
      type: "hinged",
      swingSide: 1,
      isExit: true,
      label: "Main Entry Door",
    },
  ],
  rooms: [
    {
      id: "r-bath",
      name: "Bathroom",
      type: "bathroom",
      polygon: [
        { x: 0, y: 0 },
        { x: 54, y: 0 },
        { x: 54, y: 108 },
        { x: 0, y: 108 },
      ],
    },
    {
      id: "r-corr",
      name: "Hallway",
      type: "corridor",
      polygon: [
        { x: 0, y: 108 },
        { x: 148, y: 108 },
        { x: 148, y: 140 },
        { x: 0, y: 140 },
      ],
    },
    {
      id: "r-bed",
      name: "Primary Bedroom",
      type: "bedroom",
      hasEgressWindow: false,
      polygon: [
        { x: 0, y: 140 },
        { x: 148, y: 140 },
        { x: 148, y: 240 },
        { x: 0, y: 240 },
      ],
    },
    {
      id: "r-living",
      name: "Living Room",
      type: "living",
      polygon: [
        { x: 54, y: 0 },
        { x: 196, y: 0 },
        { x: 196, y: 108 },
        { x: 54, y: 108 },
      ],
    },
    {
      id: "r-kitchen",
      name: "Kitchen",
      type: "kitchen",
      polygon: [
        { x: 196, y: 0 },
        { x: 312, y: 0 },
        { x: 312, y: 136 },
        { x: 196, y: 136 },
      ],
    },
    {
      id: "r-dining",
      name: "Dining & Foyer",
      type: "dining",
      polygon: [
        { x: 148, y: 108 },
        { x: 196, y: 108 },
        { x: 196, y: 136 },
        { x: 312, y: 136 },
        { x: 312, y: 240 },
        { x: 148, y: 240 },
      ],
    },
  ],
};
