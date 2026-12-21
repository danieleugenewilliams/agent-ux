'use strict';
// ===========================================================================
// #124 (#117 N5): the boys' Blender models (MODELS). Models.load fetches each .glb in the background with GLTFLoader (from
// the import map, imported only then, so a page that can't reach it still runs) and Models.prep readies it once: the
// meshes on each joint merged into one body mesh (each part's colour kept as vertex colours, so a robot's armour flashes
// all over as one material) plus one glow mesh (every part that glowed in Blender: eyes, cores, antenna tips), and the
// `keep` meshes left whole. Every robot made from it shares that geometry (geometry.userData.shared: removeRobot and
// Copier.remove leave it alone) and gets its own materials: the body (armour), the glow (its glitch colour, setGlowColor),
// and per type the Knight's blade (edge), the copier's dome and lights. Models.status: per model 'loading' | 'ready' |
// 'failed' | 'skipped' (file://: the game's own look); Models.done resolves once every load has ended either way.
// ===========================================================================
const MODEL_POSES = {knight:{stance:{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]},walk:[{J_Shoulder_L:[0,0,70],J_Shoulder_R:[0,0,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[-21.21,0,0],J_Knee_L:[28.28,0,0],J_Hip_R:[21.21,0,0],J_Shoulder_L:[0,17.68,70],J_Shoulder_R:[0,17.68,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[-30,0,0],J_Knee_L:[40,0,0],J_Hip_R:[30,0,0],J_Shoulder_L:[0,25,70],J_Shoulder_R:[0,25,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[-21.21,0,0],J_Knee_L:[28.28,0,0],J_Hip_R:[21.21,0,0],J_Shoulder_L:[0,17.68,70],J_Shoulder_R:[0,17.68,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Shoulder_L:[0,0,70],J_Shoulder_R:[0,0,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[21.21,0,0],J_Hip_R:[-21.21,0,0],J_Knee_R:[28.28,0,0],J_Shoulder_L:[0,-17.68,70],J_Shoulder_R:[0,-17.68,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[30,0,0],J_Hip_R:[-30,0,0],J_Knee_R:[40,0,0],J_Shoulder_L:[0,-25,70],J_Shoulder_R:[0,-25,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[21.21,0,0],J_Hip_R:[-21.21,0,0],J_Knee_R:[28.28,0,0],J_Shoulder_L:[0,-17.68,70],J_Shoulder_R:[0,-17.68,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]}],tl:{SLICE:{hit:0.45,keys:[[0,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}],[0.25,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,45,-15],J_Elbow_R:[0,-20,0],J_Wrist_R:[0,40,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[0,20,0]}],[0.45,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-85,-15],J_Elbow_R:[0,-15,0],J_Wrist_R:[0,40,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[0,-25,0]}],[0.85,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}]]},CHOP:{hit:0.48,keys:[[0,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}],[0.3,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-20,60],J_Elbow_R:[0,-30,0],J_Wrist_R:[-110,0,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[-8,0,0]}],[0.48,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-60,-40],J_Elbow_R:[0,-10,0],J_Wrist_R:[20,70,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[12,0,0]}],[0.6,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-60,-40],J_Elbow_R:[0,-10,0],J_Wrist_R:[20,70,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[12,0,0]}],[0.95,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}]]},STAB:{hit:0.4,keys:[[0,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}],[0.25,{J_Head:[0,-10,0],J_Shoulder_L:[0,-25,65],J_Elbow_L:[0,55,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[0,-15,0],J_Wrist_L:[90,0,0]}],[0.4,{J_Head:[0,-10,0],J_Shoulder_L:[0,60,20],J_Elbow_L:[0,-30,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-35,0,0],J_Knee_L:[30,0,0],J_Hip_R:[20,0,0],J_Knee_R:[10,0,0],J_Body:[0,20,0],J_Wrist_L:[90,0,0]}],[0.55,{J_Head:[0,-10,0],J_Shoulder_L:[0,60,20],J_Elbow_L:[0,-30,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-35,0,0],J_Knee_L:[30,0,0],J_Hip_R:[20,0,0],J_Knee_R:[10,0,0],J_Body:[0,20,0],J_Wrist_L:[90,0,0]}],[0.85,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}]]}}},ninja:{stance:{NJ_Body:[8,0,0],NJ_Shoulder_L:[0,60,40],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-60,-40],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[15,0,0],NJ_Knee_R:[20,0,0]},guard:{NJ_Body:[8,0,0],NJ_Shoulder_L:[0,80,10],NJ_Elbow_L:[0,60,0],NJ_Shoulder_R:[0,-80,-10],NJ_Elbow_R:[0,-60,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[15,0,0],NJ_Knee_R:[20,0,0]},walk:[{NJ_Body:[6,0,0],NJ_Shoulder_L:[0,0,60],NJ_Shoulder_R:[0,0,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[-21.21,0,0],NJ_Knee_L:[28.28,0,0],NJ_Hip_R:[21.21,0,0],NJ_Shoulder_L:[0,-21.21,60],NJ_Shoulder_R:[0,-21.21,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[-30,0,0],NJ_Knee_L:[40,0,0],NJ_Hip_R:[30,0,0],NJ_Shoulder_L:[0,-30,60],NJ_Shoulder_R:[0,-30,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[-21.21,0,0],NJ_Knee_L:[28.28,0,0],NJ_Hip_R:[21.21,0,0],NJ_Shoulder_L:[0,-21.21,60],NJ_Shoulder_R:[0,-21.21,-60]},{NJ_Body:[6,0,0],NJ_Shoulder_L:[0,0,60],NJ_Shoulder_R:[0,0,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[21.21,0,0],NJ_Hip_R:[-21.21,0,0],NJ_Knee_R:[28.28,0,0],NJ_Shoulder_L:[0,21.21,60],NJ_Shoulder_R:[0,21.21,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[30,0,0],NJ_Hip_R:[-30,0,0],NJ_Knee_R:[40,0,0],NJ_Shoulder_L:[0,30,60],NJ_Shoulder_R:[0,30,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[21.21,0,0],NJ_Hip_R:[-21.21,0,0],NJ_Knee_R:[28.28,0,0],NJ_Shoulder_L:[0,21.21,60],NJ_Shoulder_R:[0,21.21,-60]}],run:[{NJ_Body:[18,0,0],NJ_Knee_L:[10,0,0],NJ_Knee_R:[10,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[-31.82,0,0],NJ_Knee_L:[52.43,0,0],NJ_Hip_R:[31.82,0,0],NJ_Knee_R:[10,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[-45,0,0],NJ_Knee_L:[70,0,0],NJ_Hip_R:[45,0,0],NJ_Knee_R:[10,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[-31.82,0,0],NJ_Knee_L:[52.43,0,0],NJ_Hip_R:[31.82,0,0],NJ_Knee_R:[10,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Knee_L:[10,0,0],NJ_Knee_R:[10,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[31.82,0,0],NJ_Knee_L:[10,0,0],NJ_Hip_R:[-31.82,0,0],NJ_Knee_R:[52.43,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[45,0,0],NJ_Knee_L:[10,0,0],NJ_Hip_R:[-45,0,0],NJ_Knee_R:[70,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[31.82,0,0],NJ_Knee_L:[10,0,0],NJ_Hip_R:[-31.82,0,0],NJ_Knee_R:[52.43,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]}],tl:{KICK:{hit:0.28,keys:[[0,{NJ_Body:[8,0,0],NJ_Shoulder_L:[0,60,40],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-60,-40],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[15,0,0],NJ_Knee_R:[20,0,0]}],[0.15,{NJ_Body:[-5,0,0],NJ_Shoulder_L:[0,60,40],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-60,-40],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[-40,0,0],NJ_Knee_R:[100,0,0]}],[0.3,{NJ_Body:[-20,0,0],NJ_Shoulder_L:[0,40,-10],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-40,10],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[-95,0,0]}],[0.45,{NJ_Body:[-20,0,0],NJ_Shoulder_L:[0,40,-10],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-40,10],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[-95,0,0]}],[0.7,{NJ_Body:[8,0,0],NJ_Shoulder_L:[0,60,40],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-60,-40],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[15,0,0],NJ_Knee_R:[20,0,0]}]]}}},minion:{stance:{SprinterA_Body:[10,0,0],SprinterA_Hip_L:[-15,0,0],SprinterA_Knee_L:[20,0,0],SprinterA_Hip_R:[10,0,0],SprinterA_Knee_R:[15,0,0]},walk:[{SprinterA_Body:[13.2,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[-23.33,0,0],SprinterA_Knee_L:[39.7,0,0],SprinterA_Hip_R:[23.33,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[-33,0,0],SprinterA_Knee_L:[52,0,0],SprinterA_Hip_R:[33,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[-23.33,0,0],SprinterA_Knee_L:[39.7,0,0],SprinterA_Hip_R:[23.33,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[23.33,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-23.33,0,0],SprinterA_Knee_R:[39.7,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[33,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-33,0,0],SprinterA_Knee_R:[52,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[23.33,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-23.33,0,0],SprinterA_Knee_R:[39.7,0,0],SprinterA_Head:[-6,0,0]}],run:[{SprinterA_Body:[22,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[-38.89,0,0],SprinterA_Knee_L:[59.5,0,0],SprinterA_Hip_R:[38.89,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[-55,0,0],SprinterA_Knee_L:[80,0,0],SprinterA_Hip_R:[55,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[-38.89,0,0],SprinterA_Knee_L:[59.5,0,0],SprinterA_Hip_R:[38.89,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[38.89,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-38.89,0,0],SprinterA_Knee_R:[59.5,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[55,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-55,0,0],SprinterA_Knee_R:[80,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[38.89,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-38.89,0,0],SprinterA_Knee_R:[59.5,0,0],SprinterA_Head:[-10,0,0]}],tl:{KICK:{hit:0.28,keys:[[0,{SprinterA_Body:[10,0,0],SprinterA_Hip_L:[-15,0,0],SprinterA_Knee_L:[20,0,0],SprinterA_Hip_R:[10,0,0],SprinterA_Knee_R:[15,0,0]}],[0.12,{SprinterA_Body:[-5,0,0],SprinterA_Hip_L:[-45,0,0],SprinterA_Knee_L:[100,0,0],SprinterA_Hip_R:[5,0,0],SprinterA_Knee_R:[20,0,0]}],[0.25,{SprinterA_Body:[-22,0,0],SprinterA_Hip_L:[-100,0,0],SprinterA_Hip_R:[10,0,0],SprinterA_Knee_R:[10,0,0]}],[0.4,{SprinterA_Body:[-22,0,0],SprinterA_Hip_L:[-100,0,0],SprinterA_Hip_R:[10,0,0],SprinterA_Knee_R:[10,0,0]}],[0.6,{SprinterA_Body:[10,0,0],SprinterA_Hip_L:[-15,0,0],SprinterA_Knee_L:[20,0,0],SprinterA_Hip_R:[10,0,0],SprinterA_Knee_R:[15,0,0]}]]}}}};
// #141: a child's Centipede (centipede.poses.json, copied from: degrees, YZX). UNLIKE the others its shoulders, elbows, wrists,
// legs (∓40°) and mandibles (x 12°) rest turned, so each of its poses is whole: every one of its 36 nodes (MODELS.centipede.
// joints) with its absolute angle. To keep the page small it's written here as the stance in full (its rest: the same angles
// as the .glb's) and each pose, gait sample and timeline key as only the nodes that differ from it, made whole again as the
// page loads ({ ...stance, ...diff }): a node that isn't listed is at its stance angle, which is its rest, never at 0. The
// run is the walk (the same samples, faster). tl: each move's duration, hit time and keys [t, pose, lift m]; bite: the
// mandibles' bite through CRUNCH, [t, left mandible's y°] (the right's is its mirror)
MODEL_POSES.centipede = ((D) => {
  const S = D.stance, X = (d) => ({ ...S, ...d });
  return { stance: S, curl: X(D.poses.curl_up), laser: X(D.poses.laser), crunch: X(D.poses.crunch), dig: X(D.poses.dig), walk: D.walk.map(X),
    tl: Object.fromEntries(Object.entries(D.tl).map(([k, T]) => [k, { dur: T.dur, hit: T.hit, keys: T.keys.map(([t, d, lift]) => [t, X(d), lift ?? 0]) }])), bite: D.bite };
})({stance:{CE_Body:[0,0,0],CE_Neck_1:[0,0,0],CE_Neck_2:[0,0,0],CE_Head:[0,0,0],CE_Shoulder_L:[0,0,-20],CE_Shoulder_R:[0,0,20],CE_Elbow_L:[0,0,15],CE_Elbow_R:[0,0,-15],CE_Wrist_L:[10,0,0],CE_Wrist_R:[10,0,0],CE_Tail_1:[0,0,0],CE_Tail_2:[0,0,0],CE_Tail_3:[0,0,0],CE_Tail_4:[0,0,0],CE_Tail_5:[0,0,0],CE_Tail_6:[0,0,0],CE_Tail_7:[0,0,0],CE_Tail_8:[0,0,0],CE_Leg_1_L:[0,0,40],CE_Leg_2_L:[0,0,40],CE_Leg_3_L:[0,0,40],CE_Leg_4_L:[0,0,40],CE_Leg_5_L:[0,0,40],CE_Leg_6_L:[0,0,40],CE_Leg_7_L:[0,0,40],CE_Leg_8_L:[0,0,40],CE_Leg_1_R:[0,0,-40],CE_Leg_2_R:[0,0,-40],CE_Leg_3_R:[0,0,-40],CE_Leg_4_R:[0,0,-40],CE_Leg_5_R:[0,0,-40],CE_Leg_6_R:[0,0,-40],CE_Leg_7_R:[0,0,-40],CE_Leg_8_R:[0,0,-40],CE_Mandible_L:[12,0,0],CE_Mandible_R:[12,0,0]},poses:{laser:{CE_Neck_2:[-6,0,0]},crunch:{CE_Neck_1:[22,0,0],CE_Neck_2:[15,-10,0],CE_Shoulder_R:[0,-80,5],CE_Elbow_R:[0,0,-10]},dig:{CE_Neck_1:[25,0,0],CE_Neck_2:[25,0,0],CE_Shoulder_L:[0,70,20],CE_Wrist_L:[60,0,0]},curl_up:{CE_Neck_1:[30,0,0],CE_Neck_2:[30,0,0],CE_Shoulder_L:[0,60,30],CE_Shoulder_R:[0,-60,-30]}},walk:[{CE_Tail_1:[0,-5.8,0],CE_Tail_2:[0,-8.87,0],CE_Tail_3:[0,-7.77,0],CE_Tail_4:[0,-3.01,0],CE_Tail_5:[0,3.16,0],CE_Tail_6:[0,7.84,0],CE_Tail_7:[0,8.84,0],CE_Tail_8:[0,5.68,0],CE_Leg_1_L:[-16.61,0,40],CE_Leg_2_L:[-25.41,0,40],CE_Leg_3_L:[-22.26,0,40],CE_Leg_4_L:[-8.64,0,40],CE_Leg_5_L:[9.04,0,40],CE_Leg_6_L:[22.47,0,40],CE_Leg_7_L:[25.33,0,40],CE_Leg_8_L:[16.28,0,40],CE_Leg_1_R:[16.61,0,-40],CE_Leg_2_R:[25.41,0,-40],CE_Leg_3_R:[22.26,0,-40],CE_Leg_4_R:[8.64,0,-40],CE_Leg_5_R:[-9.04,0,-40],CE_Leg_6_R:[-22.47,0,-40],CE_Leg_7_R:[-25.33,0,-40],CE_Leg_8_R:[-16.28,0,-40]},{CE_Neck_2:[2.83,0,0],CE_Tail_1:[0,0.77,0],CE_Tail_2:[0,-5.19,0],CE_Tail_3:[0,-8.71,0],CE_Tail_4:[0,-8.13,0],CE_Tail_5:[0,-3.73,0],CE_Tail_6:[0,2.43,0],CE_Tail_7:[0,7.44,0],CE_Tail_8:[0,8.95,0],CE_Leg_1_L:[2.2,0,40],CE_Leg_2_L:[-14.87,0,40],CE_Leg_3_L:[-24.94,0,40],CE_Leg_4_L:[-23.29,0,40],CE_Leg_5_L:[-10.68,0,40],CE_Leg_6_L:[6.95,0,40],CE_Leg_7_L:[21.31,0,40],CE_Leg_8_L:[25.65,0,40],CE_Leg_1_R:[-2.2,0,-40],CE_Leg_2_R:[14.87,0,-40],CE_Leg_3_R:[24.94,0,-40],CE_Leg_4_R:[23.29,0,-40],CE_Leg_5_R:[10.68,0,-40],CE_Leg_6_R:[-6.95,0,-40],CE_Leg_7_R:[-21.31,0,-40],CE_Leg_8_R:[-25.65,0,-40]},{CE_Neck_2:[4,0,0],CE_Tail_1:[0,6.88,0],CE_Tail_2:[0,1.53,0],CE_Tail_3:[0,-4.54,0],CE_Tail_4:[0,-8.48,0],CE_Tail_5:[0,-8.43,0],CE_Tail_6:[0,-4.41,0],CE_Tail_7:[0,1.68,0],CE_Tail_8:[0,6.98,0],CE_Leg_1_L:[19.72,0,40],CE_Leg_2_L:[4.38,0,40],CE_Leg_3_L:[-13.02,0,40],CE_Leg_4_L:[-24.29,0,40],CE_Leg_5_L:[-24.14,0,40],CE_Leg_6_L:[-12.64,0,40],CE_Leg_7_L:[4.81,0,40],CE_Leg_8_L:[20,0,40],CE_Leg_1_R:[-19.72,0,-40],CE_Leg_2_R:[-4.38,0,-40],CE_Leg_3_R:[13.02,0,-40],CE_Leg_4_R:[24.29,0,-40],CE_Leg_5_R:[24.14,0,-40],CE_Leg_6_R:[12.64,0,-40],CE_Leg_7_R:[-4.81,0,-40],CE_Leg_8_R:[-20,0,-40]},{CE_Neck_2:[2.83,0,0],CE_Tail_1:[0,8.97,0],CE_Tail_2:[0,7.35,0],CE_Tail_3:[0,2.28,0],CE_Tail_4:[0,-3.86,0],CE_Tail_5:[0,-8.19,0],CE_Tail_6:[0,-8.67,0],CE_Tail_7:[0,-5.07,0],CE_Tail_8:[0,0.92,0],CE_Leg_1_L:[25.69,0,40],CE_Leg_2_L:[21.06,0,40],CE_Leg_3_L:[6.53,0,40],CE_Leg_4_L:[-11.07,0,40],CE_Leg_5_L:[-23.47,0,40],CE_Leg_6_L:[-24.83,0,40],CE_Leg_7_L:[-14.51,0,40],CE_Leg_8_L:[2.63,0,40],CE_Leg_1_R:[-25.69,0,-40],CE_Leg_2_R:[-21.06,0,-40],CE_Leg_3_R:[-6.53,0,-40],CE_Leg_4_R:[11.07,0,-40],CE_Leg_5_R:[23.47,0,-40],CE_Leg_6_R:[24.83,0,-40],CE_Leg_7_R:[14.51,0,-40],CE_Leg_8_R:[-2.63,0,-40]},{CE_Tail_1:[0,5.8,0],CE_Tail_2:[0,8.87,0],CE_Tail_3:[0,7.77,0],CE_Tail_4:[0,3.01,0],CE_Tail_5:[0,-3.16,0],CE_Tail_6:[0,-7.84,0],CE_Tail_7:[0,-8.84,0],CE_Tail_8:[0,-5.68,0],CE_Leg_1_L:[16.61,0,40],CE_Leg_2_L:[25.41,0,40],CE_Leg_3_L:[22.26,0,40],CE_Leg_4_L:[8.64,0,40],CE_Leg_5_L:[-9.04,0,40],CE_Leg_6_L:[-22.47,0,40],CE_Leg_7_L:[-25.33,0,40],CE_Leg_8_L:[-16.28,0,40],CE_Leg_1_R:[-16.61,0,-40],CE_Leg_2_R:[-25.41,0,-40],CE_Leg_3_R:[-22.26,0,-40],CE_Leg_4_R:[-8.64,0,-40],CE_Leg_5_R:[9.04,0,-40],CE_Leg_6_R:[22.47,0,-40],CE_Leg_7_R:[25.33,0,-40],CE_Leg_8_R:[16.28,0,-40]},{CE_Neck_2:[-2.83,0,0],CE_Tail_1:[0,-0.77,0],CE_Tail_2:[0,5.19,0],CE_Tail_3:[0,8.71,0],CE_Tail_4:[0,8.13,0],CE_Tail_5:[0,3.73,0],CE_Tail_6:[0,-2.43,0],CE_Tail_7:[0,-7.44,0],CE_Tail_8:[0,-8.95,0],CE_Leg_1_L:[-2.2,0,40],CE_Leg_2_L:[14.87,0,40],CE_Leg_3_L:[24.94,0,40],CE_Leg_4_L:[23.29,0,40],CE_Leg_5_L:[10.68,0,40],CE_Leg_6_L:[-6.95,0,40],CE_Leg_7_L:[-21.31,0,40],CE_Leg_8_L:[-25.65,0,40],CE_Leg_1_R:[2.2,0,-40],CE_Leg_2_R:[-14.87,0,-40],CE_Leg_3_R:[-24.94,0,-40],CE_Leg_4_R:[-23.29,0,-40],CE_Leg_5_R:[-10.68,0,-40],CE_Leg_6_R:[6.95,0,-40],CE_Leg_7_R:[21.31,0,-40],CE_Leg_8_R:[25.65,0,-40]},{CE_Neck_2:[-4,0,0],CE_Tail_1:[0,-6.88,0],CE_Tail_2:[0,-1.53,0],CE_Tail_3:[0,4.54,0],CE_Tail_4:[0,8.48,0],CE_Tail_5:[0,8.43,0],CE_Tail_6:[0,4.41,0],CE_Tail_7:[0,-1.68,0],CE_Tail_8:[0,-6.98,0],CE_Leg_1_L:[-19.72,0,40],CE_Leg_2_L:[-4.38,0,40],CE_Leg_3_L:[13.02,0,40],CE_Leg_4_L:[24.29,0,40],CE_Leg_5_L:[24.14,0,40],CE_Leg_6_L:[12.64,0,40],CE_Leg_7_L:[-4.81,0,40],CE_Leg_8_L:[-20,0,40],CE_Leg_1_R:[19.72,0,-40],CE_Leg_2_R:[4.38,0,-40],CE_Leg_3_R:[-13.02,0,-40],CE_Leg_4_R:[-24.29,0,-40],CE_Leg_5_R:[-24.14,0,-40],CE_Leg_6_R:[-12.64,0,-40],CE_Leg_7_R:[4.81,0,-40],CE_Leg_8_R:[20,0,-40]},{CE_Neck_2:[-2.83,0,0],CE_Tail_1:[0,-8.97,0],CE_Tail_2:[0,-7.35,0],CE_Tail_3:[0,-2.28,0],CE_Tail_4:[0,3.86,0],CE_Tail_5:[0,8.19,0],CE_Tail_6:[0,8.67,0],CE_Tail_7:[0,5.07,0],CE_Tail_8:[0,-0.92,0],CE_Leg_1_L:[-25.69,0,40],CE_Leg_2_L:[-21.06,0,40],CE_Leg_3_L:[-6.53,0,40],CE_Leg_4_L:[11.07,0,40],CE_Leg_5_L:[23.47,0,40],CE_Leg_6_L:[24.83,0,40],CE_Leg_7_L:[14.51,0,40],CE_Leg_8_L:[-2.63,0,40],CE_Leg_1_R:[25.69,0,-40],CE_Leg_2_R:[21.06,0,-40],CE_Leg_3_R:[6.53,0,-40],CE_Leg_4_R:[-11.07,0,-40],CE_Leg_5_R:[-23.47,0,-40],CE_Leg_6_R:[-24.83,0,-40],CE_Leg_7_R:[-14.51,0,-40],CE_Leg_8_R:[2.63,0,-40]}],tl:{LASER:{dur:0.75,hit:0.15,keys:[[0,{}],[0.1,{CE_Neck_2:[-6,0,0]}],[0.55,{CE_Neck_2:[-6,0,0]}],[0.75,{}]]},CRUNCH:{dur:0.8,hit:0.38,keys:[[0,{}],[0.15,{CE_Neck_2:[-5,10,0],CE_Shoulder_R:[0,25,35]}],[0.35,{CE_Neck_1:[22,0,0],CE_Neck_2:[15,-10,0],CE_Shoulder_R:[0,-80,5],CE_Elbow_R:[0,0,-10]}],[0.55,{CE_Neck_1:[22,0,0],CE_Neck_2:[15,-10,0],CE_Shoulder_R:[0,-80,5],CE_Elbow_R:[0,0,-10]}],[0.8,{}]]},DIG:{dur:1.5,hit:1.15,keys:[[0,{}],[0.3,{CE_Neck_1:[25,0,0],CE_Neck_2:[25,0,0],CE_Shoulder_L:[0,70,20],CE_Wrist_L:[60,0,0]},0],[0.5,{CE_Neck_1:[25,0,0],CE_Neck_2:[25,0,0],CE_Shoulder_L:[0,70,20],CE_Wrist_L:[60,0,0]},-3],[1.05,{CE_Neck_1:[25,0,0],CE_Neck_2:[25,0,0],CE_Shoulder_L:[0,70,20],CE_Wrist_L:[60,0,0]},-3],[1.25,{CE_Neck_1:[-15,0,0],CE_Shoulder_L:[0,0,-50],CE_Shoulder_R:[0,0,50]},0.5],[1.5,{}]]}},bite:[[0,0],[0.04,-3.64],[0.08,-12.32],[0.12,-22.68],[0.16,-31.36],[0.2,-35],[0.24,-35],[0.28,-35],[0.32,8],[0.36,8],[0.4,8],[0.44,8],[0.48,8],[0.52,8],[0.56,8],[0.6,0],[0.64,0],[0.68,0],[0.72,0],[0.76,0],[0.8,0]]});
// #355: Razor (degrees, YZX; its joints rest at 0, as modelled: a joint a pose leaves out is at rest). Its walk: two diagonal
// pairs of blade legs (FL + BR, then FR + BL) swinging, each lifted out as it swings forward, its arms swaying and its body
// turning a little; each move's ready pose (its wind-up) and hit pose; down, its legs splayed and its arms drooping
MODEL_POSES.razor = (() => {
  const walk = Array.from({ length: 8 }, (_, i) => {
    const a = i / 8 * Math.PI * 2, leg = (b, s) => [+(16 * Math.sin(b)).toFixed(2), 0, +(s * 10 * Math.max(0, Math.cos(b))).toFixed(2)];
    return { RZ_Hip_FL: leg(a, 1), RZ_Hip_BR: leg(a, -1), RZ_Hip_FR: leg(a + Math.PI, -1), RZ_Hip_BL: leg(a + Math.PI, 1),
      RZ_Shoulder_L: [+(5 * Math.sin(a)).toFixed(2), 0, 0], RZ_Shoulder_R: [+(-5 * Math.sin(a)).toFixed(2), 0, 0], RZ_Body: [0, +(3 * Math.sin(a)).toFixed(2), 0] };
  });
  return {
    stance: { RZ_Body: [0, 0, 0] }, walk,
    ready: {
      stomp: { RZ_Body: [-10, 0, 0], RZ_Hip_FL: [-35, 0, 12], RZ_Hip_FR: [-35, 0, -12], RZ_Shoulder_L: [0, 0, 15], RZ_Shoulder_R: [0, 0, -15] },
      shoot: { RZ_Body: [4, 0, 0], RZ_Shoulder_L: [65, -25, 0], RZ_Shoulder_R: [65, 25, 0], RZ_Elbow_L: [30, 0, 0], RZ_Elbow_R: [30, 0, 0] },
      smash: { RZ_Body: [-10, 0, 0], RZ_Shoulder_L: [0, 0, 35], RZ_Shoulder_R: [0, 0, -35], RZ_Elbow_L: [0, 0, 25], RZ_Elbow_R: [0, 0, -25] },
    },
    hit: {
      stomp: { RZ_Body: [6, 0, 0], RZ_Hip_FL: [8, 0, -4], RZ_Hip_FR: [8, 0, 4] },
      shoot: { RZ_Body: [0, 0, 0], RZ_Shoulder_L: [52, -25, 0], RZ_Shoulder_R: [52, 25, 0], RZ_Elbow_L: [8, 0, 0], RZ_Elbow_R: [8, 0, 0] },
      smash: { RZ_Body: [15, 0, 0], RZ_Shoulder_L: [110, -20, 0], RZ_Shoulder_R: [110, 20, 0], RZ_Elbow_L: [20, 0, 0], RZ_Elbow_R: [20, 0, 0] },
    },
    down: { RZ_Body: [6, 0, 0], RZ_Hip_FL: [0, 0, 25], RZ_Hip_BL: [0, 0, 25], RZ_Hip_FR: [0, 0, -25], RZ_Hip_BR: [0, 0, -25], RZ_Shoulder_L: [0, 0, -45], RZ_Shoulder_R: [0, 0, 45] },
  };
})();
const DEG = Math.PI / 180, Z3 = [0, 0, 0];
const Models = {
  ready: {}, status: {}, info: {}, done: null,
  kinds: ['knight', 'ninja', 'minion', 'satellite', 'copier', 'centipede', 'razor'],   // (#141: the Centipede; #355: Razor)
  load() {
    if (this.done) return this.done;
    if (location.protocol === 'file:') { for (const k of this.kinds) this.status[k] = 'skipped'; return (this.done = Promise.resolve(this.status)); }
    for (const k of this.kinds) this.status[k] = 'loading';
    const fail = (k) => { if (this.status[k] === 'loading') this.status[k] = 'failed'; };
    this.done = import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => {
      const L = new GLTFLoader();
      return Promise.all(this.kinds.map((k) => L.loadAsync(MODELS.dir + MODELS[k].file).then((g) => {
        try { this.ready[k] = this.prep(k, g.scene); this.status[k] = 'ready'; } catch (e) { console.warn('model not used: ' + k, e); fail(k); return; }
        for (const r of [...Game.robots]) if (r.type === k && !r.model.model) reskin(r);   // (any spawned before it was in: a squad restored at the pilot pick)
      }, () => fail(k))));
    }, () => this.kinds.forEach(fail)).then(() => this.status);
    return this.done;
  },
  // merge parts (each { g: geometry in the joint's space, c: its colour or null }) into one indexed geometry
  merge(parts) {
    let nv = 0, ni = 0;
    for (const p of parts) { nv += p.g.attributes.position.count; ni += p.g.index ? p.g.index.count : p.g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
    let v = 0, i = 0;
    for (const p of parts) {
      const P = p.g.attributes.position, N = p.g.attributes.normal, n = P.count;
      for (let k = 0; k < n; k++) {
        pos[(v + k) * 3] = P.getX(k); pos[(v + k) * 3 + 1] = P.getY(k); pos[(v + k) * 3 + 2] = P.getZ(k);
        if (N) { nor[(v + k) * 3] = N.getX(k); nor[(v + k) * 3 + 1] = N.getY(k); nor[(v + k) * 3 + 2] = N.getZ(k); }
        if (p.c) { col[(v + k) * 3] = p.c.r; col[(v + k) * 3 + 1] = p.c.g; col[(v + k) * 3 + 2] = p.c.b; }
      }
      if (p.g.index) { const I = p.g.index; for (let k = 0; k < I.count; k++) idx[i++] = I.getX(k) + v; } else for (let k = 0; k < n; k++) idx[i++] = v + k;
      v += n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (parts.some((p) => p.c)) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.userData.shared = true;
    return g;
  },
  // ready model k: drop what the game doesn't use, then on each joint (and the root) one merged body mesh, one merged glow
  // mesh (role 'glow'), a see-through one (role 'glass': the copier's dome), and each `keep` mesh on its own pivot at its
  // middle (role as MODELS says), every geometry in its joint's space
  prep(k, scene) {
    const M = MODELS[k], J = new Set(M.joints), keep = M.keep || {};
    for (const n of M.drop || []) { const o = scene.getObjectByName(n); if (o) o.parent.remove(o); }
    // #141: an anchor (a laser lens) leaves an empty marker where it is in its parent, as `name@` (the mesh itself is merged)
    for (const n of M.anchors || []) { const o = scene.getObjectByName(n); if (o) { const a = new THREE.Object3D(); a.name = n + '@'; a.position.copy(o.position); o.parent.add(a); } }
    scene.updateMatrixWorld(true);
    const jointOf = (o) => { let p = o.parent; while (p && p !== scene && !J.has(p.name)) p = p.parent; return p || scene; };
    const meshes = []; scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const bins = new Map(), inv = new THREE.Matrix4(), m4 = new THREE.Matrix4(), mats = [], src = (mt) => (mats.includes(mt) ? mats : (mats.push(mt), mats)).indexOf(mt);
    let tris = 0;
    for (const o of meshes) {
      const j = jointOf(o); inv.copy(j.matrixWorld).invert(); m4.multiplyMatrices(inv, o.matrixWorld);
      const g = o.geometry.clone(); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
      g.applyMatrix4(m4);
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      const mt = o.material, lit = mt.emissive && (mt.emissive.r + mt.emissive.g + mt.emissive.b) > 0.05;
      const role = keep[o.name] || (mt.transparent ? 'glass' : lit ? 'glow' : 'body');
      // #141: a mesh node the poses turn (a Centipede leg or mandible): a pivot in its own place and turn (its rest turn kept,
      // so a pose's absolute angle lands as in Blender), its geometry with only its own scale in it
      if (J.has(o.name)) {
        const ga = o.geometry.clone(); for (const a of Object.keys(ga.attributes)) if (a !== 'position' && a !== 'normal') ga.deleteAttribute(a);
        ga.scale(o.scale.x, o.scale.y, o.scale.z);
        const piv = new THREE.Group(); piv.name = o.name; piv.position.copy(o.position); piv.quaternion.copy(o.quaternion); o.parent.add(piv); o.parent.remove(o);
        const mesh = new THREE.Mesh(this.merge([{ g: ga, c: role === 'body' ? mt.color : null }])); mesh.userData.role = role; mesh.userData.src = src(mt); piv.add(mesh);
        continue;
      }
      o.parent.remove(o);
      if (keep[o.name]) {
        g.computeBoundingBox(); const c = g.boundingBox.getCenter(new V3()); g.translate(-c.x, -c.y, -c.z);
        const piv = new THREE.Group(); piv.name = o.name; piv.position.copy(c); j.add(piv);
        const mg = this.merge([{ g, c: role === 'body' ? mt.color : null }]), mesh = new THREE.Mesh(mg); mesh.userData.role = role; mesh.userData.src = src(mt); piv.add(mesh);
        continue;
      }
      if (!bins.has(j)) bins.set(j, {});
      const B = bins.get(j); (B[role] ||= { parts: [], mt }).parts.push({ g, c: role === 'body' ? mt.color : null });
    }
    let meshN = 0;
    for (const [j, B] of bins) for (const [role, { parts, mt }] of Object.entries(B)) {
      const mesh = new THREE.Mesh(this.merge(parts)); mesh.userData.role = role; mesh.userData.src = src(mt); j.add(mesh);
    }
    scene.traverse((o) => { if (o.isMesh) meshN++; });
    this.info[k] = { tris, meshes: meshN, parts: meshes.length };
    return { scene, mats };   // (mats: the file's own materials, by userData.src: a clone's userData is a copy, so it holds the index)
  },
  // a model k of its own: the shared template cloned (geometry shared), each mesh given mats[role] (a material, or a
  // function of the file's material for one of its own), its joints set to turn in Blender's order (YZX), all in `fit` (turned to face
  // the way a robot does, -z, grown and anchored) inside `body`
  make(k, mats) {
    const M = MODELS[k], R = this.ready[k], sc = R.scene.clone(true), joints = {}, kept = {};
    for (const n of M.joints) { const o = sc.getObjectByName(n); if (o) { o.rotation.order = 'YZX'; joints[n] = o; } }
    sc.traverse((o) => {
      if (!o.isMesh) return;
      const m = mats[o.userData.role] ?? mats.body; o.material = typeof m === 'function' ? m(R.mats[o.userData.src]) : m;
      o.castShadow = o.userData.role !== 'glass'; o.receiveShadow = true;
      if (o.parent && MODELS[k].keep?.[o.parent.name]) kept[o.parent.name] = o.parent;
    });
    const fit = new THREE.Group(); fit.rotation.y = Math.PI; fit.scale.setScalar(M.scale); fit.position.y = -M.anchor * M.scale; fit.add(sc);
    const body = new THREE.Group(); body.add(fit);
    return { body, fit, joints, kept };
  },
};
// a robot's body material for a model: white, so the vertex colours show as the boys painted them, and its emissive white
// for the hit flash (and the Ninja's tell)
const modelArmour = () => new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: MODELS.rough, metalness: MODELS.metal, emissive: '#ffffff', emissiveIntensity: 0 });
// model robot k (null until its model is in: then the code-built one). The same fields the code-built one has (root,
// body, legs, glow, armour and its HUD), legs empty (the joints walk instead: modelGait), and gl: its joints and their eased
// angles (modelPose)
function modelRobot(k, paint) {
  if (!Models.ready[k]) return null;
  const root = new THREE.Group(), armour = modelArmour();
  const glow = new THREE.MeshStandardMaterial({ color: '#1a0008', emissive: paint.glow, emissiveIntensity: 3, roughness: 0.3 });
  const mats = { body: armour, glow, glass: armour };
  let edge = null;
  if (k === 'knight') {
    edge = new THREE.MeshStandardMaterial({ color: '#ffe08a', metalness: 0.25, roughness: 0.18, emissive: '#fff2a8', emissiveIntensity: 0.15 });
    mats.edge = edge;
    const g0 = glow.dispose.bind(glow); glow.dispose = () => { g0(); edge.dispose(); };   // (removeRobot frees the blade's own material too)
  }
  const { body, joints, kept } = Models.make(k, mats); root.add(body);
  const md = { root, body, legs: [], glow, armour, gl: { k, joints, cur: {} }, model: k, ...robotHud(root, ...MODELS[k].hud) };
  if (k === 'knight') {
    // its axe where the spear was, in its other hand (at the code-built one's size: KNIGHT.scale), blade out
    const axe = buildAxe(paint), at = MODELS.knight.axeAt; axe.position.set(at[0], at[1] - 0.4 * KNIGHT.scale / MODELS.knight.scale, at[2]);
    axe.scale.setScalar(KNIGHT.scale / MODELS.knight.scale); axe.rotation.y = Math.PI; axe.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    joints.J_Wrist_L.add(axe);
    Object.assign(md, { edge, axe });
  }
  if (k === 'ninja') md.blades = [kept.NJ_FinL, kept.NJ_FinR];
  if (k === 'satellite') md.wings = [joints.SAT_Panel_L, joints.SAT_Panel_R];   // (satellitePose tilts them on x, as it does the wings built in code)
  if (k === 'centipede') centRig(md, joints, [body.getObjectByName('CE_LaserLens_L@'), body.getObjectByName('CE_LaserLens_R@')]);   // #141
  if (k === 'razor') razorRig(md, [kept.RZ_Saw_Head, kept.RZ_Saw_L, kept.RZ_Saw_R], [body.getObjectByName('RZ_Muzzle_L@'), body.getObjectByName('RZ_Muzzle_R@')]);   // #355
  return md;
}
// The model poses (MODEL_POSES: degrees, YZX, a joint missing is at rest). pmix: a + (b − a) × w, joint by joint (the Euler
// numbers themselves, never quaternions); tlAt: a move's timeline at t s; gaitAt: a gait's 8 samples at u (0..1 of a cycle);
// pmirror: the same move on the other side (L ↔ R, y and z turned the other way)
function pmix(a, b, w) {
  const o = {};
  for (const n in a) { const p = a[n], q = b[n] || Z3; o[n] = [p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w, p[2] + (q[2] - p[2]) * w]; }
  for (const n in b) if (!(n in a)) { const q = b[n]; o[n] = [q[0] * w, q[1] * w, q[2] * w]; }
  return o;
}
function tlAt(T, t) {
  const K = T.keys; if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return pmix(K[i - 1][1], K[i][1], (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]));
  return K[K.length - 1][1];
}
function gaitAt(S, u) { const x = ((u % 1) + 1) % 1 * S.length, i = Math.floor(x); return pmix(S[i], S[(i + 1) % S.length], x - i); }
function pmirror(p) {
  const o = {};
  for (const n in p) { const m = n.endsWith('_L') ? n.slice(0, -2) + '_R' : n.endsWith('_R') ? n.slice(0, -2) + '_L' : n, v = p[n]; o[m] = [v[0], -v[1], -v[2]]; }
  return o;
}
// the walk: its stance, then (from a third of its top speed) its gait at its stride's phase over it; with a run, the run
// takes over from 40% of its top speed (run: 1 forces it, as in a Ninja's dash)
function modelGait(r, P, run) {
  const k = clamp(Math.abs(r.speed) / r.spec.topSpeed, 0, 1), u = r.phase / (Math.PI * 2);
  if (k < 0.02) return P.stance;
  let g = gaitAt(P.walk, u);
  const rw = run ?? clamp((k - 0.4) / 0.6, 0, 1);
  if (P.run && rw > 0) g = pmix(g, gaitAt(P.run, u), rw);
  return pmix(P.stance, { ...P.stance, ...g }, clamp(k * 3, 0, 1));
}
// each joint eases toward the target pose at rate k (1/s), and is set
function modelPose(md, tgt, k, dt) {
  const G = md.gl;
  for (const n in G.joints) {
    const t = tgt[n] || G.rest?.[n] || Z3, c = G.cur[n] || (G.cur[n] = [...(G.rest?.[n] || Z3)]);   // (#141: G.rest, a model whose rest isn't 0: the Centipede)
    c[0] = damp(c[0], t[0], k, dt); c[1] = damp(c[1], t[1], k, dt); c[2] = damp(c[2], t[2], k, dt);
    G.joints[n].rotation.set(c[0] * DEG, c[1] * DEG, c[2] * DEG);
  }
}

