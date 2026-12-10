import * as T from './assets/three.module.min.js';

const { text: t } = SiteLanguage;

const stationZ = [-7.4, -20.4, -33.4, -46.4];
const metals = {};
const geometryCache = new Map();

function material(color, metalness = 0, roughness = .65) {
  return new T.MeshStandardMaterial({color, metalness, roughness});
}

function emissive(color, intensity = 1) {
  return new T.MeshStandardMaterial({color, emissive: color, emissiveIntensity: intensity, roughness: .38});
}

function place(parent, geometry, surface, x, y, z) {
  const mesh = new T.Mesh(geometry, surface);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function box(parent, surface, w, h, d, x, y, z) {
  const key = [w, h, d].join(',');
  if (!geometryCache.has(key)) geometryCache.set(key, new T.BoxGeometry(w, h, d));
  return place(parent, geometryCache.get(key), surface, x, y, z);
}

function shell(parent, surface, w, h, d, x, y, z) {
  const shape = new T.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();
  const bevelSize = Math.min(w, h, d) * .12;
  const geometry = new T.ExtrudeGeometry(shape, {depth:d, bevelSize, bevelThickness:bevelSize, bevelSegments:3, steps:1});
  geometry.translate(0, 0, -d / 2);
  return place(parent, geometry, surface, x, y, z);
}

function cylinder(parent, surface, r1, r2, h, x, y, z, sides = 48) {
  return place(parent, new T.CylinderGeometry(r1, r2, h, sides), surface, x, y, z);
}

function tube(parent, surface, r, radius, x, y, z) {
  return place(parent, new T.TorusGeometry(r, radius, 12, 64), surface, x, y, z);
}

function group(parent, x = 0, y = 0, z = 0) {
  const result = new T.Group();
  result.position.set(x, y, z);
  parent.add(result);
  return result;
}

function seedGenerator(initial) {
  let state = initial;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function canvasTexture(width, height, paint) {
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  paint(image.getContext('2d'), width, height);
  const texture = new T.CanvasTexture(image);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function localizedTexture(width, height, paint) {
  const render = (ctx, w, h) => {
    ctx.save();
    paint(ctx, w, h);
    ctx.restore();
  };
  const texture = canvasTexture(width, height, render);
  texture.userData.updateLanguage = () => {
    render(texture.image.getContext('2d'), width, height);
    texture.needsUpdate = true;
  };
  return texture;
}

function concrete() {
  const texture = canvasTexture(256, 256, (ctx, w, h) => {
    const pixels = ctx.createImageData(w, h);
    const rand = seedGenerator(853);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const brightness = 148 + rand() * 17 + Math.sin(i / 3500) * 3;
      pixels.data.set([brightness, brightness + 5, brightness + 8, 255], i);
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.strokeStyle = '#454f58';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w, h);
  });
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  return texture;
}

function environment(scene, renderer) {
  const map = canvasTexture(512, 256, (ctx, w, h) => {
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, '#54778f');
    fade.addColorStop(.5, '#32444c');
    fade.addColorStop(1, '#0a1821');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#bfd7e5';
    ctx.fillRect(100, 32, 90, 21);
    ctx.fillStyle = '#f2ded0';
    ctx.fillRect(325, 65, 29, 105);
  });
  map.mapping = T.EquirectangularReflectionMapping;
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(map).texture;
  map.dispose();
  pmrem.dispose();
}

function buildHall(scene) {
  const floorMap = concrete();
  floorMap.repeat.set(5, 28);
  const floor = new T.MeshStandardMaterial({color:0x353f49, roughness:.63, metalness:.22, map:floorMap});
  metals.hallFloor = floor;
  box(scene, floor, 12.8, .26, 71, 0, -.14, -24);
  const walls = concrete();
  walls.repeat.set(29, 3);
  const wall = new T.MeshStandardMaterial({color:0x465961, roughness:.76, map:walls});
  metals.hallWall = wall;
  box(scene, wall, .2, 5.5, 71, 6.4, 2.75, -24);
  box(scene, wall, .2, 5.5, 71, -6.4, 2.75, -24);
  box(scene, metals.dark, 12.8, .25, 71, 0, 5.5, -24);
  box(scene, metals.rail, 12.8, 5.5, .4, 0, 2.75, -57);
  for (const x of [-6.25, 6.25]) {
    box(scene, metals.rail, .22, .2, 71, x, .11, -24);
    box(scene, metals.dimCyan, .04, .032, 71, x * .995, .23, -24);
    box(scene, metals.rail, .42, .12, 71, x * .988, 4.65, -24);
  }
  for (let z = 4; z >= -53; z -= 6.5) {
    box(scene, metals.rail, 12.6, .31, .26, 0, 5.2, z);
    for (const x of [-3.55, 3.55]) {
      box(scene, metals.light, 2.45, .04, .13, x, 5.035, z);
      box(scene, metals.rail, .26, 5.05, .39, Math.sign(x) * 6.15, 2.53, z);
    }
  }
  for (const z of stationZ) {
    const backdrop = group(scene, 1.95, 0, z - 2.55);
    shell(backdrop, metals.rail, 7.6, 3.55, .33, 0, 2.11, 0);
    box(backdrop, metals.floorPanel, 7.34, 3.34, .035, 0, 2.12, .207);
    for (let x = -3.34; x <= 3.5; x += 1.12) box(backdrop, metals.dark, .02, 3.28, .028, x, 2.12, .235);
    box(backdrop, metals.dimCyan, 7.25, .035, .035, 0, .52, .24);
    box(backdrop, metals.dimCyan, 7.25, .035, .035, 0, 3.71, .24);
    box(scene, metals.dark, .08, .012, 11.8, -2.45, .002, z);
    box(scene, metals.dimAmber, .018, .013, 10.5, -2.45, .012, z);
  }
}

function sign(parent, first, second, accent, x, y, z, width = 2.2) {
  const texture = localizedTexture(768, 224, (ctx,w,h) => {
    ctx.fillStyle = '#101c24';
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle = '#5d7883';
    ctx.lineWidth = 3;
    ctx.strokeRect(2,2,w - 4,h - 4);
    ctx.fillStyle = accent;
    ctx.fillRect(30,34,6,h - 68);
    ctx.font = '500 30px monospace';
    ctx.fillText(t(...first),58,83,w - 90);
    ctx.fillStyle = '#daf0f0';
    ctx.font = '600 47px sans-serif';
    ctx.fillText(t(...second),58,153,w - 90);
  });
  return place(parent, new T.PlaneGeometry(width, width * 224 / 768),
    new T.MeshBasicMaterial({map:texture}), x, y, z);
}

function screen(parent, kind, x, y, z, w, h) {
  const amber = '#f4ac63', teal = '#77e3d5';
  shell(parent, metals.rail, w, h, .12, x, y, z);
  const texture = localizedTexture(704, 400, (ctx, width, height) => {
    ctx.fillStyle = '#0b1923';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#4c758555';
    ctx.lineWidth = 1;
    for (let n = 1; n < 11; n++) {
      ctx.beginPath();
      ctx.moveTo(n * 64, 48);
      ctx.lineTo(n * 64, 352);
      ctx.stroke();
    }
    for (let n = 1; n < 6; n++) {
      ctx.beginPath();
      ctx.moveTo(40, n * 63);
      ctx.lineTo(width - 40, n * 63);
      ctx.stroke();
    }
    ctx.font = '22px monospace';
    ctx.fillStyle = '#a4c5cc';
    const title = {
      cells:['ĐÁP ỨNG · MÔ HÌNH LQ', 'RESPONSE · LQ MODEL'],
      time:['THAY ĐỔI BED THEO THỜI GIAN', 'BED OVER TIME'],
      eqd:['QUY ĐỔI · BED / EQD2', 'CONVERSION · BED / EQD2'],
      qa:['KIỂM TRA · NHẬT KÝ CHIẾU', 'VERIFICATION · DELIVERY LOG']
    };
    ctx.fillText(t(...title[kind]), 30, 31, width - 60);
    ctx.strokeStyle = teal;
    ctx.lineWidth = 4;
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let i = 39; i <= 665; i++) {
      const p = (i - 39) / 626;
      const value = {
        cells:93 + 213 * Math.pow(p,.61),
        time:102 + Math.max(0, p - .35) * 238,
        eqd:235 - 139 * p,
        qa:180 + Math.sin(p * 16) * (12 + Math.pow(p,4) * 63)
      }[kind];
      if (i === 39) ctx.moveTo(i,value); else ctx.lineTo(i,value);
    }
    ctx.stroke();
    ctx.strokeStyle = amber;
    ctx.setLineDash([10, 9]);
    ctx.beginPath();
    ctx.moveTo(39, kind === 'time' ? 102 : 288);
    ctx.lineTo(665, kind === 'time' ? 102 : 130);
    ctx.stroke();
    ctx.fillStyle = amber;
    ctx.fillRect(kind === 'time' ? 256 : 535, 53, 2, 293);
  });
  place(parent,new T.PlaneGeometry(w * .97,h * .93),new T.MeshBasicMaterial({map:texture}),x,y,z + .083);
}

function floorShadow(parent, x, z, w, d) {
  const texture = canvasTexture(128, 128, (ctx, width, height) => {
    const shadow = ctx.createRadialGradient(64,64,2,64,64,63);
    shadow.addColorStop(0,'#020508ed');
    shadow.addColorStop(.42,'#020508ac');
    shadow.addColorStop(1,'#02050800');
    ctx.fillStyle = shadow;
    ctx.fillRect(0,0,width,height);
  });
  const surface = new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});
  place(parent,new T.PlaneGeometry(w,d),surface,x,.015,z).rotation.x = -Math.PI / 2;
}

function base(parent, w, d, x = 0, z = 0) {
  floorShadow(parent,x,z,w + 1.3,d + 1.25);
  shell(parent,metals.rail,w,.63,d,x,.38,z);
  box(parent,metals.floorPanel,w * .9,.09,d * .94,x,.758,z);
  box(parent,metals.dimCyan,w * .79,.033,.04,x,.58,z + d / 2 + .1);
  for (const dx of [-1,1]) box(parent,metals.dark,.13,.21,d * .91,x + dx * w * .40,.14,z);
}

function cell(parent, tint, x, y, z, size, seed) {
  const rand = seedGenerator(seed);
  const geometry = new T.IcosahedronGeometry(size, 4);
  const vertices = geometry.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const xx = vertices.getX(i), yy = vertices.getY(i), zz = vertices.getZ(i);
    const weight = 1 + .11 * Math.sin(xx * 26) * Math.cos(yy * 23) * Math.sin(zz * 19);
    vertices.setXYZ(i, xx * weight, yy * weight * .9, zz * weight);
  }
  geometry.computeVertexNormals();
  const shade = new T.MeshPhysicalMaterial({
    color:tint, roughness:.38, metalness:.12, clearcoat:.67, emissive:tint, emissiveIntensity:.11
  });
  const model = place(parent, geometry, shade, x,y,z);
  for (let i = 0; i < 10; i++) {
    const u = rand() * 2 - 1;
    const phi = rand() * Math.PI * 2;
    const rad = Math.sqrt(1 - u * u) * size * .96;
    place(model,new T.IcosahedronGeometry(size * (.09 + rand() * .07), 1),shade,Math.cos(phi) * rad,u * size * .87,Math.sin(phi) * rad);
  }
  return model;
}

function biology(scene, z) {
  const exhibit = group(scene, 1.25,0,z);
  base(exhibit,3.8,1.42);
  const specimens = [
    {x:-.88,tint:0xe9a563,light:metals.dimAmber,label:['MÔ BƯỚU', 'TUMOR']},
    {x:.88,tint:0x6ed6cb,light:metals.dimCyan,label:['MÔ LÀNH', 'NORMAL TISSUE']}
  ];
  const glass = new T.MeshPhysicalMaterial({color:0x86b4c4,metalness:.1,roughness:.08,clearcoat:1,transparent:true,opacity:.19,depthWrite:false,side:T.FrontSide});
  for (const [i, item] of specimens.entries()) {
    cylinder(exhibit,metals.rail,.61,.66,.13,item.x,.87,0);
    cylinder(exhibit,item.light,.54,.54,.027,item.x,.951,0);
    const chamber = place(exhibit,new T.CylinderGeometry(.59,.59,1.36,56,1,true),glass,item.x,1.63,0);
    chamber.renderOrder = 1;
    cylinder(exhibit,metals.white,.63,.63,.095,item.x,2.35,0);
    cylinder(exhibit,metals.rail,.39,.39,.105,item.x,2.43,0);
    const model = group(exhibit,item.x,1.54,0);
    cell(model,item.tint,0,.04,0,.316,90 + i);
    cell(model,item.tint,-.22,-.23,.12,.161,140 + i);
    cell(model,item.tint,.235,.21,-.09,.171,150 + i);
    sign(exhibit, ['α/β · VÍ DỤ', 'α/β · EXAMPLE'],item.label,i ? '#83dad0' : '#f6ad63',item.x,1.10,.63,1.17);
  }
  screen(exhibit,'cells',2.8,2.27,-1.25,1.53,.89);
  sign(exhibit,['01  /  BED', '01  /  BED'],['ĐÁP ỨNG CỦA MÔ', 'TISSUE RESPONSE'],'#83dad0',.45,3.36,-2.27,2.45);
}

function timeline(scene, z) {
  const exhibit = group(scene,1.35,0,z);
  base(exhibit,4.48,1.26);
  const track = group(exhibit,0,0,0);
  track.rotation.y = -.12;
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * .445;
    const height = i < 4 ? .93 : 1.00 - (i - 4) * .115;
    box(track,metals.white,.22,height,.32,x,.79 + height / 2,0);
    box(track,i < 4 ? metals.cyan : metals.amber,.23,.063,.33,x,.83 + height,0);
    box(track,metals.rail,.035,.016,.37,x,.81,.29);
  }
  box(track,metals.dimCyan,4.2,.022,.034,0,.81,.3);
  const threshold = box(track,metals.dimAmber,.018,1.24,.03,-.22,1.42,.18);
  threshold.rotation.z = -.02;
  screen(exhibit,'time',.1,2.38,-.97,3.5,1.23);
  sign(exhibit,['02  /  BED + THỜI GIAN', '02  /  BED + TIME'],['TÁI SINH', 'REPOPULATION'],'#f6ad63',.28,3.59,-2.27,2.4);
}

function conversion(scene, z) {
  const exhibit = group(scene,1.32,0,z);
  base(exhibit,4.0,1.41);
  for (const [i, x] of [-1.05,1.05].entries()) {
    shell(exhibit,metals.white,1.42,.93,.67,x,1.37,-.02);
    box(exhibit,metals.rail,1.35,.78,.035,x,1.39,.371);
    for (let n = 0; n < 6; n++) {
      const level = i ? [3,4,5,6,5,4][n] : [2,3,4,4,6,5][n];
      for (let k = 0; k < level; k++) box(exhibit, i ? metals.amber : metals.cyan,.115,.054,.034,x + (n - 2.5) * .167,1.09 + k * .077,.4);
    }
    sign(exhibit,i ? ['2 Gy / PHÂN LIỀU', '2 Gy / FRACTION'] : ['LIỀU HIỆU DỤNG', 'EFFECTIVE DOSE'],i ? ['EQD2', 'EQD2'] : ['BED', 'BED'],i ? '#f6ad63' : '#83dad0',x,2.045,.248,1.5);
  }
  const pulsePoints = new T.CatmullRomCurve3([new T.Vector3(-.48,1.35,.37),new T.Vector3(-.2,1.48,.54),new T.Vector3(.2,1.48,.54),new T.Vector3(.48,1.35,.37)]);
  place(exhibit,new T.TubeGeometry(pulsePoints,16,.023,8,false),metals.dimCyan,0,0,0);
  screen(exhibit,'eqd',.01,2.74,-.99,2.87,.94);
  sign(exhibit,['03  /  SO SÁNH PHÁC ĐỒ', '03  /  SCHEDULE COMPARISON'],['QUY ĐỔI LIỀU', 'DOSE CONVERSION'],'#83dad0',.38,3.65,-2.29,2.4);
}

function treatment(scene,z) {
  const exhibit = group(scene,1.6,0,z);
  floorShadow(exhibit,-.26,.23,4.9,4.5);
  const gantry = group(exhibit,.34,0,-1.03);
  shell(gantry,metals.white,3.16,.23,.9,0,.24,0);
  const outer = cylinder(gantry,metals.white,1.52,1.52,.68,0,1.88,0,68);
  outer.rotation.x = Math.PI / 2;
  cylinder(gantry,metals.rail,1.3,1.3,.072,0,1.88,.365,68).rotation.x = Math.PI / 2;
  cylinder(gantry,metals.white,1.17,1.17,.12,0,1.88,.43,68).rotation.x = Math.PI / 2;
  tube(gantry,metals.dimCyan,1.235,.018,0,1.88,.412);
  shell(gantry,metals.white,.76,.53,.8,0,2.77,.80);
  shell(gantry,metals.rail,.51,.11,.5,0,2.45,.94);
  box(gantry,metals.amber,.29,.015,.028,0,2.388,.94);
  shell(exhibit,metals.rail,.66,.65,.65,-.10,.46,.58);
  shell(exhibit,metals.white,.89,.13,1.8,-.10,.85,.63);
  box(exhibit,metals.dark,.79,.066,1.71,-.10,.941,.63);
  box(exhibit,metals.dimAmber,.74,.006,.009,-.11,.978,.25);
  box(exhibit,metals.dimAmber,.009,.006,.49,-.11,.978,.25);
  screen(exhibit,'qa',2.56,1.92,-.55,1.27,.8);
  box(exhibit,metals.rail,.1,1.52,.11,2.56,.78,-.63);
  sign(exhibit,['04  /  QA', '04  /  QA'],['SAI LỆCH PHÂN LIỀU', 'FRACTION DOSE ERROR'],'#f6ad63',.32,3.87,-2.29,2.55);
}

function makeScene(renderer) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x0d1b24);
  scene.fog = new T.FogExp2(0x0d1b24,.056);
  environment(scene,renderer);
  Object.assign(metals,{
    white:material(0xbbc8ce,.30,.37),
    dark:material(0x141e28,.24,.61),
    rail:material(0x2b424e,.62,.42),
    floorPanel:material(0x44616d,.36,.5),
    cyan:emissive(0x54d8ca,.86),
    amber:emissive(0xffa44e,.92),
    dimCyan:emissive(0x61bbc5,.42),
    dimAmber:emissive(0xda9a55,.37),
    light:emissive(0xb8dcf2,.83)
  });
  const hemi = new T.HemisphereLight(0xc5e6ff,0x25323c,1.68);
  scene.add(hemi);
  const key = new T.DirectionalLight(0xcce5f2,1.57);
  key.position.set(-4,8,6);
  scene.add(key);
  const rim = new T.DirectionalLight(0xa5e6fa,1.15);
  rim.position.set(6,4,-5);
  scene.add(rim);
  buildHall(scene);
  [biology,timeline,conversion,treatment].forEach((build,i) => build(scene,stationZ[i]));
  return {scene, hemi, key, rim};
}

function smoothing(x) {
  const n = T.MathUtils.clamp(x,0,1);
  return n * n * (3 - 2 * n);
}

function views(index) {
  const z = stationZ[index];
  return {
    far: new T.Vector3(-.38,2.38,z + 6.1),
    close: new T.Vector3(-1.02,2.04,z + 4.52),
    focus: new T.Vector3(1.41,1.81,z - .47)
  };
}

export function createJourney(canvas) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const {scene, hemi, key, rim} = makeScene(renderer);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x0d1b24,1);
  const camera = new T.PerspectiveCamera(43,1,.06,81);
  const viewsByStation = stationZ.map((_,i) => views(i));
  const aim = new T.Vector3();
  let smallScreen = false;

  function resize(width,height) {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.4, 1500 / width);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width,height,false);
    smallScreen = width <= 780;
    camera.fov = smallScreen ? 53 : 43;
    camera.setViewOffset(width,height,smallScreen ? 0 : -width * .23,smallScreen ? height * .228 : 0,width,height);
  }

  function draw(progress, reduced) {
    const index = Math.min(Math.floor(progress),viewsByStation.length - 1);
    const fraction = progress - index;
    const current = viewsByStation[index];
    const pull = .59;
    if (reduced) {
      camera.position.copy(current.far).lerp(current.close,.42);
      aim.copy(current.focus);
    } else if (fraction <= pull || index === viewsByStation.length - 1) {
      camera.position.copy(current.far).lerp(current.close,smoothing(fraction / pull));
      aim.copy(current.focus);
    } else {
      const next = viewsByStation[index + 1];
      const transition = smoothing((fraction - pull) / (1 - pull));
      const turn = Math.pow(transition,.72);
      camera.position.copy(current.close).lerp(next.far,transition);
      camera.position.x -= Math.sin(transition * Math.PI) * 1.62;
      aim.copy(current.focus).lerp(next.focus,turn);
    }
    if (smallScreen) {
      camera.position.x = camera.position.x * .56 + .62;
      camera.position.z += 2.4;
    }
    camera.lookAt(aim);
    renderer.render(scene,camera);
  }

  function setTheme(mode) {
    const isLight = mode === 'light';
    // Tông nền xám xanh studio (0xc8d6e3) giúp thân máy LINAC trắng và tia laser nổi bật trên máy chiếu
    const bgHex = isLight ? 0xc8d6e3 : 0x0d1b24;
    scene.background.setHex(bgHex);
    scene.fog.color.setHex(bgHex);
    scene.fog.density = isLight ? 0.026 : 0.056;
    renderer.setClearColor(bgHex, 1);
    renderer.toneMappingExposure = isLight ? 1.24 : 1.15;

    hemi.color.setHex(isLight ? 0xf8fbff : 0xc5e6ff);
    hemi.groundColor.setHex(isLight ? 0x6f879c : 0x25323c);
    hemi.intensity = isLight ? 2.1 : 1.68;

    key.color.setHex(isLight ? 0xfffaf0 : 0xcce5f2);
    key.intensity = isLight ? 1.95 : 1.57;

    rim.color.setHex(isLight ? 0xc5e6fa : 0xa5e6fa);
    rim.intensity = isLight ? 1.25 : 1.15;

    if (metals.hallFloor) metals.hallFloor.color.setHex(isLight ? 0x859aad : 0x353f49);
    if (metals.hallWall) metals.hallWall.color.setHex(isLight ? 0xaabccd : 0x465961);
    if (metals.white) metals.white.color.setHex(isLight ? 0xf2f6fa : 0xbbc8ce);
    if (metals.rail) metals.rail.color.setHex(isLight ? 0x334d5e : 0x2b424e);
    if (metals.floorPanel) metals.floorPanel.color.setHex(isLight ? 0x5c798c : 0x44616d);
    if (metals.dark) metals.dark.color.setHex(isLight ? 0x1d2e3d : 0x141e28);
  }

  function updateLanguage() {
    scene.traverse(object => object.material?.map?.userData.updateLanguage?.());
  }

  return {resize, draw, setTheme, updateLanguage};
}
