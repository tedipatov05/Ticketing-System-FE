// Fixed front and oblique views for checking the crest, glazing and arch reveals.
const front = { eye: [0, 5, -150], target: [0, 13, -55], fov: 62, roof: 1 };
const entrance = { eye: [5, 2.1, -101], target: [0, 8, -77], fov: 66, roof: 1 };
const oblique = { eye: [-42, 5, -113], target: [0, 9, -71], fov: 60, roof: 1 };
export const facadeViews = [
  { id: 'front-day', ...front },
  { id: 'entrance-day', ...entrance },
  { id: 'oblique-day', ...oblique },
  { id: 'front-night', ...front, night: true },
  { id: 'entrance-night', ...entrance, night: true },
  { id: 'oblique-night', ...oblique, night: true },
];
