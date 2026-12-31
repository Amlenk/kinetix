import type { Muscle, MuscleId } from './types';

export const MUSCLES: Muscle[] = [
  { id: 'chest', name: 'Chest', view: 'front', lower: false, job: 'Pushes the arms forward and pulls them across the body.' },
  { id: 'front-delts', name: 'Front Delts', view: 'front', lower: false, job: 'Raises the arm in front and starts every press.' },
  { id: 'side-delts', name: 'Side Delts', view: 'front', lower: false, job: 'Lifts the arm out to the side and gives the shoulder its width.' },
  { id: 'rear-delts', name: 'Rear Delts', view: 'back', lower: false, job: 'Pulls the arm back and keeps the shoulder joint balanced.' },
  { id: 'biceps', name: 'Biceps', view: 'front', lower: false, job: 'Bends the elbow and turns the palm up.' },
  { id: 'triceps', name: 'Triceps', view: 'back', lower: false, job: 'Straightens the elbow. About two thirds of upper-arm size.' },
  { id: 'forearms', name: 'Forearms', view: 'front', lower: false, job: 'Grips, and bends and turns the wrist.' },
  { id: 'upper-abs', name: 'Upper Abs', view: 'front', lower: false, job: 'Curls the ribs toward the hips.' },
  { id: 'lower-abs', name: 'Lower Abs', view: 'front', lower: false, job: 'Tilts the pelvis up toward the ribs. The same muscle as the upper abs, worked from below.' },
  { id: 'obliques', name: 'Obliques', view: 'front', lower: false, job: 'Twists and side-bends the trunk, and stops it twisting under load.' },
  { id: 'quads', name: 'Quads', view: 'front', lower: true, job: 'Straightens the knee.' },
  { id: 'hamstrings', name: 'Hamstrings', view: 'back', lower: true, job: 'Bends the knee and drives the hip back.' },
  { id: 'glutes', name: 'Glutes', view: 'back', lower: true, job: 'Drives the hip forward and steadies the pelvis on one leg.' },
  { id: 'calves', name: 'Calves', view: 'back', lower: true, job: 'Points the foot and pushes you off the ground.' },
  { id: 'lats', name: 'Lats', view: 'back', lower: false, job: 'Pulls the arm down and back.' },
  { id: 'upper-back', name: 'Upper Back / Traps', view: 'back', lower: false, job: 'Moves and holds the shoulder blades.' },
  { id: 'lower-back', name: 'Lower Back', view: 'back', lower: false, job: 'Holds the spine straight while the hips move.' },
];

export const muscleById = Object.fromEntries(MUSCLES.map((m) => [m.id, m])) as Record<MuscleId, Muscle>;
