// Fixed cameras shared by the material baseline and final captures.
export const materialViews = [
  { id: 'seats', label: 'Seat plastic and precast terraces', eye: [3, 5.8, 47], target: [2, 4.9, 50], fov: 54, roof: 1 },
  { id: 'pitch-detail', label: 'Turf and painted markings', eye: [2, 1.1, -6], target: [0, 0, 0], fov: 62, roof: 1 },
  { id: 'roof-detail', label: 'Roof soffit and metalwork', eye: [20, 12, 55], target: [1, 23, 48], fov: 65, roof: 1 },
  { id: 'premium-detail', label: 'Hospitality upholstery and glass', eye: [23, 11, -52], target: [19, 10, -57], fov: 55, roof: 1 },
  { id: 'entrance', label: 'Exterior glazing and paving', eye: [5, 2.1, -101], target: [0, 8, -77], fov: 66, roof: 1 },
  { id: 'wide', label: 'Pitch-level interior', eye: [49, 1.7, -27], target: [0, 9, 43], fov: 70, roof: 1 },
  { id: 'night', label: 'Night material response', eye: [49, 1.7, -27], target: [0, 9, 43], fov: 70, roof: 1, night: true },
];
