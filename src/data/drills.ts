import type { Drill, MuscleId } from './types';

const d = (id: string, name: string, muscles: MuscleId[], dose: string, seconds: number, how: string): Drill => ({ id, name, muscles, dose, seconds, how });

export const WARMUPS: Drill[] = [
  d('arm-circles', 'Arm Circles', ['chest', 'front-delts', 'side-delts', 'rear-delts'], '20 seconds each way', 40, 'Start small and let the circles grow. Keep your ribs still.'),
  d('band-pull-apart', 'Band Pull-Apart', ['chest', 'rear-delts', 'upper-back', 'front-delts'], '15 reps', 40, 'Hold a light band at chest height and pull it to your sternum. No band? Do it with empty hands and squeeze hard.'),
  d('scap-push-up', 'Scapular Push-up', ['chest', 'front-delts', 'triceps'], '10 reps', 30, 'In a plank with straight arms, let your shoulder blades meet, then push them apart.'),
  d('easy-push-up', 'Hands-Raised Push-up', ['chest', 'triceps'], '10 easy reps', 30, 'Use a counter or bench. This is to warm the joint, so stop well before it is hard.'),
  d('wall-slide', 'Wall Slide', ['side-delts', 'front-delts', 'upper-back', 'rear-delts'], '10 slow reps', 40, 'Forearms on a wall, slide them up and lean in slightly at the top.'),
  d('shoulder-cars', 'Slow Shoulder Circles', ['side-delts', 'lats', 'rear-delts'], '3 each arm', 45, 'Draw the biggest circle your arm can make without your body moving.'),
  d('light-curls', 'Feather-Light Curls', ['biceps', 'forearms'], '20 reps', 40, 'Use about a quarter of your working weight and squeeze at the top.'),
  d('wrist-circles', 'Wrist Circles', ['forearms', 'biceps', 'triceps'], '10 each way', 30, 'Clasp your hands and roll both wrists slowly.'),
  d('light-pushdowns', 'Easy Pushdowns', ['triceps'], '20 reps', 40, 'A light cable or band. Warm elbows feel better under load.'),
  d('cat-cow', 'Cat-Cow', ['upper-abs', 'lower-abs', 'obliques', 'lower-back', 'upper-back'], '8 slow breaths', 45, 'On hands and knees, round your back as you breathe out and arch as you breathe in.'),
  d('dead-bug-warm', 'Dead Bug Breathing', ['upper-abs', 'lower-abs', 'lower-back'], '6 each side', 45, 'Press your lower back down and breathe out fully with each reach.'),
  d('open-book', 'Open Book', ['obliques', 'upper-back', 'lats'], '6 each side', 60, 'Lie on your side with knees bent and turn your top arm open to the floor behind you.'),
  d('standing-twist', 'Standing Trunk Turn', ['obliques'], '20 easy turns', 30, 'Let your back heel lift as you turn. Keep it loose, not fast.'),
  d('leg-swings', 'Leg Swings', ['quads', 'hamstrings', 'glutes'], '12 each leg', 45, 'Hold a wall and swing front to back, then side to side.'),
  d('air-squats', 'Slow Air Squats', ['quads', 'glutes'], '10 reps', 40, 'Pause for two seconds at the bottom and push your knees out.'),
  d('walking-lunge', 'Walking Lunge and Reach', ['quads', 'glutes', 'hamstrings'], '5 each leg', 45, 'Step long and reach the same-side arm overhead.'),
  d('inchworm', 'Inchworm', ['hamstrings', 'calves', 'upper-abs'], '6 reps', 45, 'Fold, walk your hands to a plank, then walk your feet up to your hands.'),
  d('bridge-warm', 'Glute Bridge', ['glutes', 'hamstrings', 'lower-back'], '12 reps', 40, 'Squeeze for a second at the top. You want to feel glutes, not lower back.'),
  d('ankle-rocks', 'Ankle Rocks', ['calves', 'quads'], '12 each side', 40, 'Half-kneel and drive your front knee past your toes with the heel down.'),
  d('pogo-hops', 'Pogo Hops', ['calves'], '20 small hops', 20, 'Stay on the balls of your feet with stiff ankles. Skip this if your Achilles is sore.'),
  d('scap-hang', 'Active Hang', ['lats', 'biceps', 'forearms', 'upper-back'], '3 holds of 10 seconds', 40, 'Hang, then pull your shoulders down without bending your arms.'),
  d('band-pulldown', 'Easy Straight-Arm Sweep', ['lats'], '15 reps', 40, 'A light band or cable, sweeping from overhead to your thighs.'),
  d('hip-hinge-drill', 'Hip Hinge Drill', ['lower-back', 'hamstrings'], '10 reps', 40, 'Hold a stick along your spine. It should touch your head, upper back and hips throughout.'),
];

export const STRETCHES: Drill[] = [
  d('doorway', 'Doorway Chest Stretch', ['chest', 'front-delts'], '30 seconds each side', 30, 'Forearm on the frame with your elbow at shoulder height, then step through gently.'),
  d('floor-angel', 'Lying Chest Opener', ['chest', 'front-delts'], '45 seconds', 45, 'Lie on a rolled towel along your spine and let your arms fall open.'),
  d('hands-behind', 'Hands-Clasped Shoulder Stretch', ['front-delts', 'biceps', 'chest'], '30 seconds', 30, 'Clasp your hands behind you, straighten your arms and lift a little.'),
  d('cross-body', 'Cross-Body Shoulder Stretch', ['side-delts', 'rear-delts', 'upper-back'], '30 seconds each side', 30, 'Pull your arm across your chest while keeping the shoulder down.'),
  d('behind-back-reach', 'Behind-the-Back Reach', ['side-delts'], '30 seconds each side', 30, 'Draw one wrist behind your back toward the other hip and tilt your head away.'),
  d('thread-needle', 'Thread the Needle', ['rear-delts', 'upper-back', 'obliques'], '30 seconds each side', 30, 'On hands and knees, slide one arm under your body and rest on that shoulder.'),
  d('wall-biceps', 'Wall Biceps Stretch', ['biceps', 'forearms'], '30 seconds each side', 30, 'Palm on a wall behind you at shoulder height, then turn your body away.'),
  d('overhead-triceps', 'Overhead Triceps Stretch', ['triceps', 'lats'], '30 seconds each side', 30, 'Reach down your back and ease the elbow toward your head.'),
  d('towel-triceps', 'Towel Triceps Stretch', ['triceps'], '30 seconds each side', 30, 'Hold a towel behind your back with both hands and pull down with the lower one.'),
  d('wrist-flexor', 'Palm-Up Wrist Stretch', ['forearms'], '30 seconds each side', 30, 'Straight arm, palm up. Draw your fingers down and back with the other hand.'),
  d('wrist-extensor', 'Palm-Down Wrist Stretch', ['forearms'], '30 seconds each side', 30, 'Straight arm, palm down. Press the back of your hand toward you.'),
  d('cobra', 'Cobra', ['upper-abs', 'lower-abs'], '30 seconds', 30, 'Lie face down and press your chest up, keeping your hips on the floor.'),
  d('lying-reach', 'Full-Body Lying Reach', ['upper-abs', 'lower-abs', 'lats'], '30 seconds', 30, 'Lie on your back and reach your hands and heels as far apart as you can.'),
  d('side-reach', 'Standing Side Reach', ['obliques', 'lats'], '30 seconds each side', 30, 'Cross one leg behind the other and reach overhead to the opposite side.'),
  d('supine-twist', 'Lying Twist', ['obliques', 'lower-back', 'glutes'], '45 seconds each side', 45, 'Drop both knees to one side and look the other way. Let gravity do the work.'),
  d('quad-pull', 'Standing Quad Stretch', ['quads'], '30 seconds each side', 30, 'Hold your ankle, keep your knees together and tuck your hips under.'),
  d('couch', 'Couch Stretch', ['quads'], '45 seconds each side', 45, 'Back shin up a wall, front foot planted. Squeeze your back glute.'),
  d('lying-hamstring', 'Lying Hamstring Stretch', ['hamstrings'], '45 seconds each side', 45, 'Hold behind your thigh and straighten the knee until you feel a mild pull.'),
  d('seated-fold', 'Seated Forward Fold', ['hamstrings', 'lower-back', 'calves'], '45 seconds', 45, 'Fold from your hips with a long back. Bend your knees as much as you need.'),
  d('figure-four', 'Figure Four', ['glutes'], '45 seconds each side', 45, 'On your back, cross an ankle over the other knee and pull the leg in.'),
  d('pigeon', 'Pigeon', ['glutes'], '45 seconds each side', 45, 'Bring one shin forward and fold over it. Stay high if your knee complains.'),
  d('wall-calf', 'Wall Calf Stretch', ['calves'], '30 seconds each side', 30, 'Back leg straight with the heel down, and lean into the wall.'),
  d('bent-calf', 'Bent-Knee Calf Stretch', ['calves'], '30 seconds each side', 30, 'The same position with your back knee bent, to reach the deeper soleus.'),
  d('child-pose', 'Child’s Pose', ['lats', 'lower-back', 'upper-back'], '60 seconds', 60, 'Sit back on your heels and walk your hands forward. Breathe into your back.'),
  d('upper-back-hug', 'Upper Back Hug', ['upper-back', 'rear-delts'], '30 seconds', 30, 'Hug yourself, round your upper back and push your shoulder blades apart.'),
];

export const drillsFor = (list: Drill[], muscle: MuscleId) => list.filter((x) => x.muscles.includes(muscle));
