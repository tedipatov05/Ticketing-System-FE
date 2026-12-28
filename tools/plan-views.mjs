// Fixed before/after cameras; plan scale is established independently from PDF vectors.
export const planViews = [
  { id: 'plan', eye: [0, 220, 0], target: [0, 0, 0], fov: 50, roof: 0, orthoHeight: 180 },
  { id: 'main-stand', eye: [0, 22, -4], target: [0, 7.5, -49], fov: 70, roof: 1 },
  { id: 'corner-g-v', eye: [35, 10, 14], target: [62, 5, 44], fov: 66, roof: 1 },
  { id: 'corner-v-b', eye: [-35, 10, 14], target: [-62, 5, 44], fov: 66, roof: 1 },
  { id: 'aerial', eye: [155, 180, -185], target: [0, 4, 0], fov: 48, roof: 1 },
];
