// Fixed cameras in metres: approximate photo matches, not calibrated cameras.
export const views = [
  { id: 'aerial', eye: [155, 180, -185], target: [0, 4, 0], fov: 48, roof: 1, reference: 'roof-aerial' },
  { id: 'exterior', eye: [0, 5, -150], target: [0, 13, -55], fov: 62, roof: 1, reference: 'main-exterior' },
  { id: 'main-stand', eye: [0, 22, -4], target: [0, 7.5, -49], fov: 54, roof: 1, reference: 'main-stand' },
  { id: 'opposite-stand', eye: [0, 7, -37], target: [0, 9, 51], fov: 68, roof: 1 },
  { id: 'corner-v-b', eye: [19, 2, -18], target: [-62, 10, 46], fov: 53, roof: 1, reference: 'corner-v-b' },
  { id: 'corner-g-v', eye: [-33, 2.5, -22], target: [23, 10, 49], fov: 64, roof: 1, reference: 'corner-g-v' },
  { id: 'away', eye: [-32, 14, -47], target: [-73, 8, -35], fov: 43, roof: 1, reference: 'away' },
  { id: 'hospitality', eye: [39, 8, -37], target: [-10, 11, -53], fov: 62, roof: 1, reference: 'hospitality' },
  { id: 'pitch', eye: [49, 1.7, -27], target: [0, 9, 43], fov: 70, roof: 1 },
  { id: 'panorama-g', eye: [74, 8.7, 12], target: [0, 5, 0], fov: 85, roof: 1 },
  { id: 'night', eye: [49, 1.7, -27], target: [0, 9, 43], fov: 70, roof: 1, night: true },
];
