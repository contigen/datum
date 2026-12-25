import type { FloorPlan } from "@/lib/types";

/**
 * 1,100 sq ft Commercial Corner Cafe (44' x 25' = 528" x 300")
 * Planted real commercial code violations (5 Critical):
 *  1. ADA Restroom turning circle: 52" Ø < 60" Ø (ADA 2010 §304.3.1)
 *  2. Restroom Door clear width: 28" < 32" (ADA 2010 §404.2.3)
 *  3. Manager Office Door clear width: 28" < 32" (ADA 2010 §404.2.3)
 *  4. Service Corridor width: 38" < 44" commercial min (IBC 2024 §1020.2)
 *  5. Kitchen Door 90° swing-arc collision with prep wing wall (ADA 2010 §404.2.4)
 */
export const CORNER_CAFE_PRESET: FloorPlan = {
  id: "corner-cafe",
  name: "Corner Cafe",
  subtitle: "1,100 sq ft · 44' × 25' · Commercial Retail / Food Service",
  occupancy: "commercial",
  widthInches: 528,
  heightInches: 300,
  walls: [
    // Exterior envelope
    {
      id: "w-ext-n",
      start: { x: 0, y: 0 },
      end: { x: 528, y: 0 },
      thickness: 6,
      isExterior: true,
      locked: true,
      label: "North Storefront Wall",
    },
    {
      id: "w-ext-e",
      start: { x: 528, y: 0 },
      end: { x: 528, y: 300 },
      thickness: 6,
      isExterior: true,
      locked: true,
      label: "East Service Wall",
    },
    {
      id: "w-ext-s",
      start: { x: 528, y: 300 },
      end: { x: 0, y: 300 },
      thickness: 6,
      isExterior: true,
      locked: true,
      label: "South Party Wall",
    },
    {
      id: "w-ext-w",
      start: { x: 0, y: 300 },
      end: { x: 0, y: 0 },
      thickness: 6,
      isExterior: true,
      locked: true,
      label: "West Entry Facade",
    },
    // Interior partitions
    {
      id: "w-wc-w",
      start: { x: 276, y: 0 },
      end: { x: 276, y: 96 },
      thickness: 4,
      label: "Restroom West Wall",
    },
    {
      id: "w-wc-e",
      start: { x: 328, y: 0 },
      end: { x: 328, y: 96 },
      thickness: 4,
      label: "Restroom East Partition",
    },
    {
      id: "w-wc-s",
      start: { x: 276, y: 96 },
      end: { x: 328, y: 96 },
      thickness: 4,
      label: "Restroom South Wall",
    },
    {
      id: "w-off-s",
      start: { x: 328, y: 96 },
      end: { x: 528, y: 96 },
      thickness: 4,
      label: "Office South Partition",
    },
    {
      id: "w-corr-s",
      start: { x: 276, y: 134 },
      end: { x: 528, y: 134 },
      thickness: 4,
      label: "Service Corridor South Wall",
    },
    {
      id: "w-kitch-w",
      start: { x: 276, y: 134 },
      end: { x: 276, y: 300 },
      thickness: 4,
      label: "Kitchen West Partition",
    },
    {
      id: "w-prep-wing",
      start: { x: 358, y: 152 },
      end: { x: 358, y: 224 },
      thickness: 4,
      label: "Prep Counter Baffle Wall",
    },
  ],
  doors: [
    {
      id: "d-exit-main",
      wallId: "w-ext-w",
      offset: 120,
      width: 38,
      type: "hinged",
      swingSide: 1,
      isExit: true,
      label: "Main Customer Entry",
    },
    {
      id: "d-exit-rear",
      wallId: "w-ext-e",
      offset: 97,
      width: 36,
      type: "hinged",
      swingSide: -1,
      isExit: true,
      label: "Rear Service Exit",
    },
    {
      id: "d-restroom",
      wallId: "w-wc-s",
      offset: 10,
      width: 30,
      type: "hinged",
      swingSide: -1,
      label: "ADA Restroom Door",
    },
    {
      id: "d-office",
      wallId: "w-off-s",
      offset: 68,
      width: 30,
      type: "hinged",
      swingSide: -1,
      label: "Manager Office Door",
    },
    {
      id: "d-kitchen",
      wallId: "w-corr-s",
      offset: 60,
      width: 36,
      type: "hinged",
      swingSide: 1,
      label: "Kitchen Entry Door",
    },
  ],
  rooms: [
    {
      id: "r-dining",
      name: "Dining & Espresso Bar",
      type: "dining",
      polygon: [
        { x: 0, y: 0 },
        { x: 276, y: 0 },
        { x: 276, y: 300 },
        { x: 0, y: 300 },
      ],
    },
    {
      id: "r-restroom",
      name: "ADA Restroom",
      type: "bathroom",
      polygon: [
        { x: 276, y: 0 },
        { x: 328, y: 0 },
        { x: 328, y: 96 },
        { x: 276, y: 96 },
      ],
    },
    {
      id: "r-office",
      name: "Manager Office",
      type: "office",
      polygon: [
        { x: 328, y: 0 },
        { x: 528, y: 0 },
        { x: 528, y: 96 },
        { x: 328, y: 96 },
      ],
    },
    {
      id: "r-corr",
      name: "Service Corridor",
      type: "corridor",
      polygon: [
        { x: 276, y: 96 },
        { x: 528, y: 96 },
        { x: 528, y: 134 },
        { x: 276, y: 134 },
      ],
    },
    {
      id: "r-kitchen",
      name: "Commercial Kitchen",
      type: "kitchen",
      polygon: [
        { x: 276, y: 134 },
        { x: 528, y: 134 },
        { x: 528, y: 300 },
        { x: 276, y: 300 },
      ],
    },
  ],
};
