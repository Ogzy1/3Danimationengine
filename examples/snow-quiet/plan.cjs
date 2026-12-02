const {yard} = require('./yard.cjs');

const FPS = 30;
const P = [0.19, 0, 0.30];
const button = [-0.185, 1.13, 0.30];
const bellMark = [-0.68, 1.57, 0.06];
const crystalColors = ['#9DD5EA', '#C8E9F4', '#76B8DD', '#CCE1F4'];
const palette = {
  dawn: {timeOfDay: 'dawn', weather: 'snow', skyColor: '#519AC8', horizonColor: '#EED6CB', groundColor: '#D7E6F4',
    fogNear: 12, fogFar: 62, lighting: {ambientColor: '#DDEAFF', ambientIntensity: 0.95, sunColor: '#FFE0B9', sunPosition: [-4, 6, 7], sunIntensity: 1.14}},
  blue: {timeOfDay: 'dusk', weather: 'none', skyColor: '#2F4B79', horizonColor: '#7A84AC', groundColor: '#58667F',
    fogNear: 13, fogFar: 58, lighting: {ambientColor: '#BCBEEA', ambientIntensity: 0.79, sunColor: '#CFD8FF', sunPosition: [5, 6, 7], sunIntensity: 0.82}},
  macro: {timeOfDay: 'day', weather: 'none', skyColor: '#1D355C', horizonColor: '#25415F', groundColor: '#233A53',
    fogNear: 9, fogFar: 45, lighting: {ambientColor: '#88BBE7', ambientIntensity: 0.72, sunColor: '#BEE8FF', sunPosition: [4, 7, 4], sunIntensity: 1.05}},
};
const set = (id, position, primitives) => ({id, kind: 'custom_compound', position, materialStyle: 'solid', primitives});
const mesh = (shape, position, scale, color, rest) => ({shape, position, scale, color, ...rest});
const box = (...args) => mesh('box', ...args);
const bulb = (...args) => mesh('sphere', ...args);
const cyl = (...args) => mesh('cylinder', ...args);
const brass = {materialStyle: 'metal'};
const cross = [Math.PI / 2, 0, 0];
const event = (action, startTime, endTime, options, actorId = 'mira') => ({actorId, action, startTime, endTime, ...options});
const move = (startTime, endTime, startPos, targetPos) => event('walk', startTime, endTime, {startPos, targetPos, emotion: 'neutral'});
const strike = (t, startPos = P) => event('press', t, t + 1.6, {startPos, lookAtPos: button, emotion: 'cautious', pose: {leftArm:[0.04,-0.22,-0.24]}});
const look = (start, end, at, emotion = 'neutral', extra = {}) => event('watch', start, end, {lookAtPos: at, emotion, ...extra});

function bell(click, snowy, suspendedOnly = false) {
  const osc = s => click == null ? {} : {oscillation: {startFraction: click, endFraction: click + 0.30, rotation: [0.04, 0.08, s], cycles: 3.1}};
  return set('brass-bell', [0,0,0], [
    ...(!suspendedOnly ? [
      box([-0.85, 0.04, -0.17], [0.76,0.08,0.56], '#5C7683'),
      box([-0.85, 0.11, -0.17], [0.53,0.14,0.44], '#485766'),
      box([-0.93, 0.94, -0.18], [0.16,1.70,0.19], '#805445', {materialStyle: 'wood'}),
      box([-0.70, 1.83, -0.05], [0.66,0.15,0.22], '#955D45', {materialStyle: 'wood'}),
      box([-0.83, 1.61, -0.13], [0.46,0.085,0.12], '#5C3A33', {rotation: [0,0,0.92]}),
      box([-0.84, 1.89, -0.08], [0.90,0.05,0.35], '#396A72'),
      ...(snowy ? [bulb([-0.84, 1.935, -0.08], [0.95,0.12,0.41], '#E7EFF8')] : []),
      box([-0.49, 0.05, 0.30], [0.34,0.10,0.28], '#4B686C'),
      box([-0.49, 0.56, 0.30], [0.11,1.06,0.14], '#547682'),
      box([-0.45, 1.11, 0.30], [0.33,0.17,0.25], '#245562'),
      box([-0.69, 1.11, 0.17], [0.32,0.035,0.035], '#B58F61'),
      cyl([-0.266, 1.13, 0.30], [0.132,0.045,0.132], '#F1B65C', {...brass,rotation:[0,0,Math.PI/2]}),
      bulb([-0.229, 1.13, 0.30], [0.10,0.126,0.132], '#C7422F', click == null ? {} : {
        oscillation: {startFraction: click, endFraction: click + 0.1, rotation: [0,0,0.14], cycles: 1},
      }),
    ] : [box([-0.73, 1.91, -0.02], [0.69,0.16,0.25], '#805445', {materialStyle: 'wood'})]),
    cyl([-0.68, 1.792, 0.06], [0.086,0.11,0.086], '#9F622C', brass),
    mesh('lathe', [-0.68, 1.76, 0.06], [1,1,1], '#E3A14B', {...brass, ...osc(0.14), profile: [
      [0.046,-0.035], [0.082,-0.065], [0.115,-0.124], [0.145,-0.215], [0.176,-0.279],
      [0.210,-0.319], [0.237,-0.341], [0.264,-0.362], [0.265,-0.383], [0.246,-0.392],
      [0.223,-0.383], [0.203,-0.355], [0.167,-0.316], [0.142,-0.264], [0.102,-0.154], [0.053,-0.092], [0,-0.090],
    ].reverse()}),
    mesh('lathe', [-0.68, 1.76, 0.06], [1,1,1], '#825025', {...brass, ...osc(-0.18), profile: [
      [0.0,-0.439],[0.046,-0.426],[0.057,-0.397],[0.050,-0.365],[0.015,-0.347],[0.013,-0.05],[0,-0.048],
    ]}),
  ]);
}

function trays(double, click) {
  const y = double ? 1.02 : 1.06;
  const sample = (x, isCrust) => [
    box([x, y-0.038, 0.28], [0.50,0.087,0.48], '#294C60'),
    box([x, y-0.007, 0.507], [0.50,0.055,0.04], isCrust ? '#C38747' : '#518A9E'),
    box([x-0.24, y-0.008, 0.28], [0.045,0.057,0.48], '#36596B'),
    ...(!isCrust ? Array.from({length: 9}, (_, i) => bulb([x-0.14+(i%3)*0.14, y+0.024+(i%2)*0.014, 0.15+Math.floor(i/3)*0.13],
      [0.21,0.13+(i%3)*0.020,0.20], i%3 ? '#D5E8F4' : '#F3F4FB')) : [
      box([x, y+0.01, 0.28], [0.438,0.038,0.415], '#86ADC0'),
      box([x, y+0.115, 0.28], [0.41,0.065,0.405], '#9AC9D9', {motion: {startFraction: click, endFraction: click + 0.14, offset: [0,-0.065,0]}}),
      box([x, y+0.12, 0.465], [0.34,0.022,0.014], '#B6E5F2', {motion: {startFraction: click, endFraction: click + 0.14, offset: [0,-0.065,0]}}),
    ]),
  ];
  return set('snow-samples', [0,0,0], [
    box([-0.38, y-0.123, 0.24], [double ? 1.2 : 0.68,0.08,0.58], '#90654F', {materialStyle:'wood'}),
    box([-0.38, 0.44, 0.24], [0.14,0.84,0.18], '#614A49'),
    box([-0.38, 0.041, 0.24], [0.53,0.082,0.42], '#60838F'),
    ...sample(double ? -0.65 : -0.43, false), ...(double ? sample(-0.07,true) : []),
  ]);
}

function crystals(detail) {
  return [
    set('crystal-pocket', [0,0,-0.26], [
      ...[[-0.51,1.45,0.03,0.44],[-0.68,0.83,-0.08,0.52],[0.34,0.73,0.06,0.38],[0.52,1.48,-0.27,0.62],
        [0.05,1.80,-0.35,0.42],[0.04,0.32,0.03,0.41],[-0.32,0.65,-0.25,0.36],[0.83,1.01,-0.46,0.58]].flatMap(([x,y,z,len], i) => {
        const angle = i * 0.53, color = crystalColors[i%4];
        const parts = [cyl([x,y,z], [0.13,0.077,0.13], color, {rotation: cross})];
        for (let j = 0; j < 6; j++) {
          const dir = j*Math.PI/3 + angle, cx = Math.cos(dir), cy = Math.sin(dir);
          parts.push(box([x+cx*len*0.25,y+cy*len*0.25,z], [len*0.5,0.042,0.067], color, {rotation:[0,0,dir]}));
          for (const sign of [-1,1]) {
            const r = dir + sign*0.78;
            parts.push(box([x+cx*len*0.28+Math.cos(r)*len*0.092,y+cy*len*0.28+Math.sin(r)*len*0.092,z],
              [len*0.18,0.029,0.048], color, {rotation:[0,0,r]}));
          }
        }
        return parts;
      }),
      ...Array.from({length: 18}, (_, i) => {
        const x = Math.sin(i*3.73)*0.94, y = 1+Math.cos(i*2.39)*0.77, z = ((i*29)%13)*0.06-0.64;
        const d = i%5 === 0 ? 0.067 : 0.027;
        return bulb([x,y,z], [d,d,d], ['#7CABC4','#B2D3EB','#4A86AD'][i%3]);
      }),
    ]),
    ...(detail ? [set('air-particles', [-0.18,1.13,0.03], Array.from({length: 8}, (_,i) => {
      const tick = i*0.038, y = Math.sin(i*2.3)*0.065;
      return bulb([-0.27+i*0.049,y,-0.09+0.012*i], [0.038,0.038,0.038], i%3 ? '#F4AC67' : '#FFE49C', {
        materialStyle: 'emissive', motion: {startFraction:0.22+tick,endFraction:0.50+tick,offset:[0.36,Math.sin(i*2.8)*0.11,0.12]},
      });
    }))] : []),
  ];
}

const rang = (hit, end, origin, direction, options = {}) => ({kind: 'sound_rings', startFraction: hit, endFraction: end,
  color: '#FFD992', origin, direction, ...options});

function createFilm(timeline) {
  // Acoustic Properties of Snow (ASA): https://doi.org/10.1121/1.1917020.
  // The stone/powder comparison illustrates a reflected tail, not a claim about the initial strike.
  const dawn = yard(), blue = yard({snowy:false, night:true});
  const shot = (index, id, visualAction, pos, target, fov, actorEvents, setPieces, options = {}) => {
    const startTime = index*5, endTime = startTime+5, light = options.light ?? 'dawn';
    const line = timeline?.lines[index]?.text;
    return {id, title:visualAction, visualAction, startTime, endTime, narrationLine:line,
      transition: {type:'cut'}, actorEvents, setPieces: [...(light === 'macro' ? [] : light === 'blue' ? blue : dawn), ...setPieces],
      environment: {...palette[light], biome:'countryside', setting:'exterior', features:{authoredScenery:true,
        groundFinish:light==='blue' ? 'cobblestone' : light==='dawn' ? 'powder' : 'none'}},
      camera: {shotType:'HERO_PUSH_IN', framing:'authored', startTime, endTime, startPos:pos,
        endPos:options.endPos ?? [pos[0],pos[1],pos[2]-0.16], lookAtTarget:target, fovStart:fov, fovEnd:fov, shakeIntensity:0},
      sceneEffects: options.effects ?? [],
    };
  };
  const h1 = 0.688/5, h2 = 1.338/5, h3 = 2.138/5;
  const matchPos = [-1.58,1.55,3.98], matchTarget = [-0.27,1.04,0.13];
  const scenes = [
    shot(0,'the-missing-echo','Mira presses the red striker, then waits for an echo that never arrives.', [-1.58,1.43,3.38], [-0.27,1.08,0.19], 42,
      [strike(0),look(1.6,2.63,bellMark,'worried'),event('react_surprise',2.63,3.75,{lookAtPos:bellMark,emotion:'shocked'}),look(3.75,5,[-1.2,1.52,2.7],'deadpan')], [bell(h1,true)],
      {effects:[rang(h1,h1+0.15,bellMark,[0,0.28,0.27],{scale:0.71,intensity:0.48})]}),
    shot(1,'stone-echo','Last night the stone yard bounced the sound back.', matchPos,matchTarget,43,
      [look(5,5.65,button,'neutral',{startPos:P}),strike(5.65,undefined),look(7.25,8.17,[-2.0,0.95,0.20],'surprised'),look(8.17,10,bellMark,'happy')], [bell(h2,false)],
      {light:'blue',effects:[rang(h2,h2+0.31,bellMark,[0,0.42,0.35]),rang(h2+0.11,h2+0.42,[-1.04,0.33,0.32],[0.79,0.20,0.3],{color:'#9DD6EE',scale:1.18})]}),
    shot(2,'snowfall','Fresh powder covers the courtyard as Mira walks back to the bell.', [1.55,2.5,6.85], [-0.19,1.18,-1.28], 51,
      [look(10,11.165,bellMark,'neutral',{startPos:[1.26,0,-1.71]}),move(11.165,14.525,undefined,P),look(14.525,15,button,'cautious')], [bell(null,true)], {endPos:[1.28,2.28,6.47]}),
    shot(3,'powder-echo','Mira repeats the same strike, and the reflected tail is gone.', matchPos,matchTarget,43,
      [look(15,16.45,button,'cautious'),strike(16.45,undefined),look(18.05,20,bellMark,'curious')], [bell(h3,true)],
      {effects:[rang(h3,h3+0.16,bellMark,[0,0.30,0.30],{scale:0.78,intensity:0.60})]}),
    shot(4,'direct-sound','From below, the brass lip and clapper reveal the direct sound.', [-0.85,1.00,1.75], [-0.68,1.54,0.06], 36,
      [], [bell(0.22,true,true)], {endPos:[-0.56,1.06,1.64],effects:[rang(0.22,0.69,[-0.68,1.43,0.36],[0.23,-0.16,0.26],{scale:0.82,intensity:0.81})]}),
    shot(5,'sample','Mira leans in and touches the loose snow on a shallow tray.', [-1.23,1.58,3.0], [-0.17,1.05,0.37], 42,
      [look(25,25.66,[-0.37,1.12,0.34],'curious',{startPos:[0.09,0,0.46]}),event('reach',25.66,28.65,{lookAtPos:[-0.245,1.14,0.39],emotion:'curious'}),look(28.65,30,[-0.37,1.12,0.34],'happy')], [trays(false)]),
    shot(6,'air-pockets','A macro cutaway shows sound entering the gaps between ice crystals.', [0.06,1.52,3.28], [0,1.05,-0.30], 40,
      [], crystals(false), {light:'macro',endPos:[-0.05,1.42,3.14],effects:[rang(0.07,0.80,[-0.72,1.15,-0.18],[1,0.04,0],{scale:0.92,color:'#FFD799',intensity:0.92})]}),
    shot(7,'energy-loss','Air oscillates in the narrow channels and the pressure waves diminish.', [-0.16,1.21,2.05], [0.02,1.09,-0.16], 44,
      [], crystals(true), {light:'macro',endPos:[-0.02,1.27,1.94],effects:[rang(0.06,0.66,[-0.56,1.14,-0.08],[1,0.04,0],{scale:0.73,intensity:0.93}),rang(0.54,0.97,[0.03,1.15,-0.09],[1,0,0],{scale:0.41,intensity:0.28,color:'#FFB476'})]}),
    shot(8,'the-quiet','The square goes quiet; Mira lowers her hands and listens.', [-0.61,1.42,3.04], [0.04,1.21,0.30], 36,
      [look(40,41.18,bellMark,'curious',{startPos:P}),event('gesture',41.18,43.3,{lookAtPos:[-0.32,1.45,2.5], emotion:'happy'}),look(43.3,45,[-0.32,1.45,2.5],'happy')], [bell(null,true)]),
    shot(9,'hard-crust','A press compacts the sample and sound bounces from the harder crust.', [-1.12,2.27,3.22], [-0.17,1.02,0.32], 40,
      [look(45,46.40,[-0.08,1.17,0.30],'cautious',{startPos:[0.41,0,0.51]}),event('press',46.4,48.82,{lookAtPos:[0.105,1.157,0.35],emotion:'curious'}),look(48.82,50,[-0.08,1.14,0.30],'happy')], [trays(true,0.49)],
      {effects:[rang(0.64,0.96,[-0.08,1.10,0.37],[-0.1,0.61,0.1],{scale:0.74,intensity:0.79})]}),
    shot(10,'leave-it','A friend reaches for the control; Mira gently signals to leave it alone.', [0.79,1.53,4.36], [-0.23,0.99,0.47], 43,
      [event('point',50,51.73,{startPos:[0.32,0,0.62],lookAtPos:[-0.41,1.11,1.0],emotion:'cautious'}),look(51.73,55,[-0.50,1.23,1.01],'happy'),
        event('reach',50,51.65,{startPos:[-0.67,0,0.94],lookAtPos:[-0.41,1.07,0.62],emotion:'curious'},'eli'),
        event('react_surprise',51.65,53,{lookAtTargetId:'mira',emotion:'shocked'},'eli'),event('watch',53,55,{lookAtTargetId:'mira',emotion:'happy'},'eli')], [bell(null,true)]),
    shot(11,'crunch','Boots crunch through untouched powder, breaking the morning quiet.', [0.68,0.56,2.96], [-0.04,0.36,0.64], 34,
      [look(55,1660/FPS,[0.36,0.38,1.50],'neutral',{startPos:[-0.64,0,-0.41]}),move(1660/FPS,59.3,undefined,[0.27,0,1.29]),look(59.3,60,[0.7,0.38,2.60],'deadpan')],
      [set('boot-impressions',[0,0,0], [[56.1,-0.320,-0.035],[56.9333,-0.278,0.490],[57.7333,0.135,0.815],[58.5667,0.177,1.340]].map(([t,x,z]) =>
        bulb([x+0.035,-0.028,z+0.061],[0.119,0.02,0.175],'#B5C8D8',{rotation:[0,0.491,0],
          motion:{startFraction:(t-55)/5,endFraction:(t-54.96)/5,offset:[0,0.024,0]}})))],
      {endPos:[0.57,0.57,3.72]}),
  ];
  const wordsTimeline = timeline?.lines.flatMap(line => line.words.map(w => ({word:w.word,s:w.start,e:w.end})));
  return {hideKaraoke:true, project:{id:'why-snow-makes-the-world-quiet', title:'Why Snow Makes the World Quiet', fps:FPS,
    totalDurationSeconds:60, renderStyle:'smooth_cartoon', environment:{theme:'alpine_village',biome:'countryside', setting:'exterior',...palette.dawn},
    characters:[
      {id:'mira', name:'Mira', archetype:'human_cartoon', headwear:'beanie', outfit:'parka_vest', initialPosition:P, initialRotationY:-1.43,
        colors:{skin:'#D7A287', shirt:'#3A8294', pants:'#2D3547', vest:'#286176', hat:'#BF4C36', scarf:'#E8AD58'}},
      {id:'eli', name:'Eli', archetype:'human_cartoon', headwear:'beanie', outfit:'dark_coat', scale:0.87, initialPosition:[-0.67,0,0.94], initialRotationY:1.02,
        colors:{skin:'#AA7159', shirt:'#8D5E8B', pants:'#353B5B', vest:'#684868', hat:'#5395A1', scarf:'#ECC889'}},
    ], scenes, wordsTimeline}};
}

module.exports = {createFilm};
