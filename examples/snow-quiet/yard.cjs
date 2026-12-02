"use strict";

function yard({ snowy = true, night = false } = {}) {
  const colors = night ? {
    wall: ["#AA897C", "#98627E", "#657985"],
    gable: ["#765965", "#695065", "#525F70"],
    roof: ["#53536F", "#3D455E"],
    paint: ["#518795", "#A65771", "#536F80"],
    cedar: "#815E59", umber: "#5C434B", jamb: "#322D40", glass: "#597A91",
    stone: ["#67798E", "#77869B", "#77758C"],
    bank: ["#586C7C", "#607483"],
    snow: ["#C6D4E7", "#B2CCE2", "#94B4D1"],
    fir: ["#354F63", "#416271", "#547684"],
    ridge: ["#63758E", "#746F8B", "#536A85", "#5D6380", "#456479"],
  } : {
    wall: ["#DFB99A", "#C88D94", "#91A7AC"],
    gable: ["#98695A", "#815765", "#69848D"],
    roof: ["#715560", "#4F5C71"],
    paint: ["#539DA4", "#A9556D", "#628894"],
    cedar: "#9B6C55", umber: "#694D49", jamb: "#473747", glass: "#7DA6AF",
    stone: ["#8293A4", "#99A8B6", "#958C9A"],
    bank: ["#778985", "#869592"],
    snow: ["#F0E8E4", "#DAEBF1", "#B6D3E4"],
    fir: ["#365B66", "#47737A", "#648E91"],
    ridge: ["#A1B3CA", "#B7ACC5", "#7E9AB3", "#8D91AE", "#668B9C"],
  };
  const groups = [];
  const group = (id, position, rotationY = 0) => {
    const primitives = [];
    groups.push({ id, kind: "custom_compound", position, rotationY, materialStyle: "solid", primitives });
    return (shape, position, scale, color, rotation, materialStyle = "solid") => {
      primitives.push({ shape, position, scale, color, materialStyle, ...(rotation ? { rotation } : {}) });
    };
  };

  function window(add, front, x, y, w, h, lit = false) {
    add("box", [x, y, front + 0.033], [w, h, 0.12], colors.jamb);
    add("box", [x, y + 0.01, front + 0.10], [w - 0.13, h - 0.14, 0.024],
      night && lit ? "#FFBD7E" : colors.glass, undefined, night && lit ? "emissive" : "solid");
    add("box", [x + w * 0.07, y + 0.01, front + 0.125], [0.041, h - 0.09, 0.047], colors.umber);
    add("box", [x, y - h / 2, front + 0.09], [w + 0.12, 0.078, 0.24], colors.cedar);
  }

  function chalet(id, position, yaw, width, depth, eave, pitch, tone) {
    const add = group(id, position, yaw);
    const front = depth / 2;
    const rear = tone === 2;
    // Complementary pitches let a single rotated box fill the gable all the way to the ridge.
    const rise = width * Math.sin(pitch) * Math.cos(pitch);
    const ridgeX = rise / Math.tan(pitch) - width / 2;
    add("box", [0, 0.14, 0], [width + 0.13, 0.32, depth + 0.12], colors.stone[tone]);
    add("box", [0, (eave + 0.27) / 2, 0], [width, eave - 0.27, depth], colors.wall[tone]);
    add("box", [0, eave, 0], [rise / Math.sin(pitch), rise / Math.cos(pitch), depth - 0.04],
      colors.gable[tone], [0, 0, pitch]);
    add("box", [0, eave - 0.047, front], [width + 0.10, 0.17, 0.19], colors.umber);

    for (const side of [-1, 1]) {
      const angle = side === -1 ? pitch : pitch - Math.PI / 2;
      const run = width / 2 + 0.27 - side * ridgeX;
      const x = ridgeX + side * run / 2;
      const y = eave + rise + side * run / 2 * Math.tan(angle);
      const length = run / Math.cos(angle);
      const rotation = [0, 0, angle];
      const onPitch = (normal, z) => [x - normal * Math.sin(angle), y + normal * Math.cos(angle), z];
      add("box", onPitch(0.055, 0), [length + 0.10, 0.16, depth + 0.50], colors.roof[side === -1 ? 0 : 1], rotation);
      add("box", onPitch(0.037, front + 0.22), [length + 0.14, 0.19, 0.14], colors.umber, rotation);
      if (snowy) {
        const snow = colors.snow[side === -1 && tone === 0 ? 0 : 1];
        add("sphere", onPitch(0.19, 0), [length + 0.29, 0.36, depth + 0.88], snow, rotation);
        if (!rear) add("sphere", onPitch(0.15, front + 0.23), [length + 0.16, 0.25, 0.43], snow, rotation);
      }
    }

    if (!rear) {
      const x = tone === 0 ? -0.92 : 0.77;
      const y = eave + rise - 0.38;
      add("box", [x, y, -0.65], [0.44, 1.23, 0.43], colors.gable[tone]);
      add("box", [x, y + 0.62, -0.65], [0.58, 0.13, 0.54], colors.roof[1]);
    }

    const doorX = width * (tone === 0 ? 0.26 : -0.24);
    const doorH = rear ? 1.37 : 1.64;
    const doorW = rear ? 0.68 : 0.83;
    const doorY = 0.20 + doorH / 2;
    add("box", [doorX, doorY, front + 0.04], [doorW + 0.15, doorH + 0.11, 0.14], colors.jamb);
    add("box", [doorX, doorY, front + 0.12], [doorW, doorH, 0.073], colors.paint[tone]);
    add("box", [doorX, doorY + doorH * 0.29, front + 0.16], [doorW * 0.72, 0.23, 0.025], colors.glass);
    add("box", [doorX, 0.074, front + 0.22], [doorW + 0.24, 0.18, 0.66], colors.stone[tone]);

    if (rear) {
      window(add, front, width * 0.23, 1.10, 0.66, 0.54);
    } else {
      const x = width * (tone === 0 ? -0.21 : 0.22);
      const w = tone === 0 ? 1.14 : 1.25;
      const y = tone === 0 ? 1.43 : 1.28;
      window(add, front, x, y, w, 0.86, true);
      window(add, front - 0.02, ridgeX, eave + 0.63, 0.68, 0.50);
      for (const side of [-1, 1]) {
        add("box", [x + side * (w / 2 + 0.13), y, front + 0.069], [0.20, 0.85, 0.085], colors.paint[1 - tone]);
      }
    }
  }

  // The engine supplies the cobbles. Village thresholds sit past the rear edge at z = -11.
  chalet("yard_larch_chalet", [-4.55, 0, -14.03], 0.13, 4.30, 4.0, 2.82, 0.69, 0);
  chalet("yard_rose_chalet", [4.62, 0, -14.15], -0.21, 3.76, 3.28, 2.55, 0.89, 1);
  chalet("yard_rear_lodge", [-1.26, 0, -20.15], -0.14, 3.05, 2.55, 1.84, 0.83, 2);

  function fence(id, position, yaw, length, nearSide) {
    const add = group(id, position, yaw);
    const end = length / 2 - 0.11;
    const posts = [[-end, 0.81], [-0.92, 0.87], [0.91, 0.86], [end, 0.83]];
    for (const [x, h] of posts) {
      add("box", [x, h / 2, 0], [0.20, h, 0.19], colors.cedar);
    }
    for (const x of [-end, end]) {
      add("box", [x, 0.07, 0], [0.32, 0.17, 0.29], colors.stone[0]);
    }
    add("box", [0, 0.31, 0.052], [length, 0.125, 0.14], colors.umber, [0, 0, -0.01 * nearSide]);
    const railTilt = [0, 0, 0.016 * nearSide];
    add("box", [0, 0.65, 0.05], [length, 0.15, 0.163], colors.cedar, railTilt);
    add("box", [nearSide * (end + 0.91) / 2, 0.47, -0.045], [end - 0.77, 0.10, 0.11], colors.umber,
      [0, 0, -0.20 * nearSide]);
    if (snowy) {
      add("sphere", [0, 0.746, 0.052], [length * 1.01, 0.16, 0.29], colors.snow[1], railTilt);
      add("sphere", [nearSide * end, nearSide === 1 ? 0.83 : 0.81, 0.016], [0.33, 0.17, 0.33], colors.snow[1]);
    }
  }

  fence("yard_west_split_rail", [-5.15, 0, -7.11], -1.26, 5.60, 1);
  fence("yard_east_split_rail", [5.11, 0, -7.47], 1.27, 5.35, -1);

  function shoulder(id, side, z) {
    const add = group(id, [side * 4.99, 0, z]);
    const lobes = [
      [0.44, -0.04, -1.38, 1.56, 0.76, 4.21, 0.11],
      [0.23, -0.01, 0.60, 1.57, 0.49, 3.01, -0.27],
      [0.38, -0.038, 2.05, 1.57, 0.29, 2.56, 0.32],
    ];
    for (const [i, [x, y, z, w, h, d, yaw]] of lobes.entries()) {
      const rotation = [0, yaw * side, 0];
      add("sphere", [side * x, y, z], [w, h, d], colors.bank[i % 2], rotation);
      if (snowy && i !== 2) {
        add("sphere", [side * x, y + 0.12, z + 0.18], [w + 0.07, h + 0.045, d + 0.17],
          colors.snow[i === 0 ? 2 : 1], rotation);
      }
    }
    const setts = [[0.62, -4.70, 0.46], [0.67, -3.78, 0.35], [0.58, -1.95, 0.47], [0.63, 0.20, 0.31], [0.71, 2.56, 0.34]];
    for (const [i, [inset, z, w]] of setts.entries()) {
      add("cylinder", [-side * inset, 0.016, z], [w, 0.09, w * 1.31], colors.stone[i % 3], [0, i * 0.69, 0]);
    }
  }

  shoulder("yard_west_snowbank", -1, -4.52);
  shoulder("yard_east_snowbank", 1, -3.40);

  function fir(add, x, z, h, lean, cap = false) {
    add("cylinder", [x, h * 0.13, z], [h * 0.067, h * 0.28, h * 0.067], colors.umber);
    add("cone", [x, h * 0.395, z], [h * 0.47, h * 0.54, h * 0.42], colors.fir[0]);
    add("cone", [x + lean * 0.40, h * 0.57, z - 0.035], [h * 0.35, h * 0.47, h * 0.33], colors.fir[1]);
    add("cone", [x + lean, h * 0.76, z], [h * 0.235, h * 0.48, h * 0.23], colors.fir[2]);
    if (snowy && cap) {
      add("sphere", [x - lean * 0.56, h * 0.51, z + h * 0.083], [h * 0.25, h * 0.055, h * 0.19],
        colors.snow[2], [0, 0, lean]);
    }
  }

  const westFirs = group("yard_west_firs", [-6.77, 0, -10.20]);
  fir(westFirs, 0, 0, 4.15, 0.12, true);
  fir(westFirs, -1.38, -2.93, 3.34, -0.18);
  fir(westFirs, -1.14, -6.01, 4.73, 0.17);
  const eastFirs = group("yard_east_firs", [6.72, 0, -9.94]);
  fir(eastFirs, 0.24, 0, 3.77, -0.17, true);
  fir(eastFirs, 0.92, -7.12, 4.85, 0.14);

  // Break the distant contour into offset silhouettes, leaving a low saddle behind the action.
  const peaks = [
    ["yard_far_ridge", -44, [
      [-18.7, 4.0, 0.0, 19.2, 16.2, 6.0, -0.12, 0],
      [-8.5, 4.7, -1.7, 15.4, 17.6, 6.0, 0.19, 1],
      [8.4, 3.7, -2.5, 14.0, 16.4, 5.7, -0.16, 0],
      [18.2, 5.4, 0.3, 21.0, 19.1, 6.1, 0.13, 1],
    ]],
    ["yard_near_ridge", -32, [
      [-17.5, 3.2, -1.0, 16.9, 13.3, 5.0, 0.16, 2],
      [-8.8, 2.4, 0.0, 11.5, 10.7, 4.6, -0.19, 3],
      [-1.1, 0.2, 0.4, 14.5, 8.3, 4.4, 0.06, 3],
      [8.9, 2.2, -0.9, 14.6, 11.8, 5.4, 0.19, 2],
      [17.9, 3.3, 0.3, 14.7, 13.2, 4.2, -0.14, 3],
    ]],
  ];
  for (const [id, z, profiles] of peaks) {
    const add = group(id, [0, 0, z]);
    for (const [x, y, z, w, h, d, tilt, tone] of profiles) {
      add("cone", [x, y, z], [w, h, d], colors.ridge[tone], [0, 0, tilt]);
    }
  }
  const treeLine = group("yard_distant_fir_break", [0, 0, -23.6]);
  for (const [x, z, w, h] of [[-12, 0, 3.7, 6.0], [-8.2, -0.6, 3.2, 5.6], [-4.6, -1.2, 2.2, 4.3],
    [2.6, 0.7, 2.7, 4.2], [6.1, -0.9, 2.8, 5.6], [10.1, 0.1, 3.6, 6.2]]) {
    treeLine("cone", [x, h * 0.38, z], [w, h, w * 0.75], colors.ridge[4]);
  }

  return groups;
}

module.exports = { yard };
