// 3D sahne. Oyun kuralı bilmez: verilen durumu gösterir, dokunulan yeri bildirir.
import * as THREE from './vendor/three.module.min.js';
import { wood, field, inlay, kilim, dieFace } from './textures.js';
import { knock, buzz } from './sound.js';
import { BAR, OFF } from './engine.js';

const HALF = 8.7;      // tahta iç yarı derinliği (birim: bir hane)
const BAR_W = 1.2;
const INNER = 6 + BAR_W / 2;
const RIM = 0.7;
const TRI = 6.6;
const R = 0.47, THICK = 0.24;
const TRAY_Z = HALF + RIM + 0.75;
const GOLD = 0xffcf4a;
const UP = new THREE.Vector3(0, 1, 0);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const colOf = (i) => (i < 12 ? 11 - i : i - 12);
const pointX = (i) => colOf(i) - 5.5 + (colOf(i) > 5 ? BAR_W / 2 : -BAR_W / 2);

// Beş pul yan yana, fazlası piramit gibi üstlerine: 5 + 4 + 3 + 2 + 1 = 15.
function pyramid(k) {
  let layer = 0, row = 5;
  while (k >= row) { k -= row; row--; layer++; }
  return { along: k + layer / 2, layer };
}

function slot(place, player, k) {
  const flat = new THREE.Quaternion();
  if (place === OFF) {
    const side = player === 0 ? 1 : -1;
    return {
      pos: new THREE.Vector3(INNER - 0.3 - k * (THICK + 0.02), 0.62, side * TRAY_Z),
      quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2),
    };
  }
  const { along, layer } = pyramid(k);
  const y = layer * THICK;
  if (place === BAR) return { pos: new THREE.Vector3(0, 0.5 + y, (player === 0 ? -1 : 1) * (0.8 + along * 0.97)), quat: flat };
  const side = place < 12 ? 1 : -1;
  return { pos: new THREE.Vector3(pointX(place), y, side * (HALF - 0.52 - along * 0.96)), quat: flat };
}

function roundedBox(w, h, d, r, seg = 5) {
  const geo = new THREE.BoxGeometry(2 * r, 2 * r, 2 * r, seg, seg, seg);
  const { position, normal, uv } = geo.attributes;
  const p = new THREE.Vector3(), perFace = (seg + 1) ** 2;
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const s = [Math.sign(p.x), Math.sign(p.y), Math.sign(p.z)];
    p.normalize();
    normal.setXYZ(i, p.x, p.y, p.z);
    p.multiplyScalar(r);
    p.x += s[0] * (w / 2 - r); p.y += s[1] * (h / 2 - r); p.z += s[2] * (d / 2 - r);
    position.setXYZ(i, p.x, p.y, p.z);
    const x = p.x / w, y = p.y / h, z = p.z / d;
    const [u, v] = [[-z, y], [z, y], [x, -z], [x, z], [x, y], [-x, y]][Math.floor(i / perFace)];
    uv.setXY(i, 0.5 + u, 0.5 + v);
  }
  return geo;
}

function environment(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x1a0f0a);
  const panel = (color, power, x, y, z, w, h) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(0xffd9a0, 9, -4, 9, -5, 5, 5);
  panel(0xffb870, 3, 8, 5, 2, 3, 6);
  panel(0x88b8c8, 2, -8, 4, 5, 3, 6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();
  return map;
}

export function createView(canvas, { onTap, insets }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e0705);
  scene.environment = environment(renderer);
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 200);

  const lamp = new THREE.DirectionalLight(0xffe0b4, 2.7);
  lamp.position.set(-7, 17, -8);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.radius = 4;
  lamp.shadow.normalBias = 0.03;
  Object.assign(lamp.shadow.camera, { left: -12, right: 12, top: 16, bottom: -16, near: 1, far: 45 });
  scene.add(lamp);

  // --- Tahta ---
  const add = (geo, mat, x, y, z, cast = false) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const flatGeo = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);

  const rug = kilim();
  rug.repeat.set(8, 12);
  add(flatGeo(48, 72), new THREE.MeshStandardMaterial({ map: rug, roughness: 1, color: 0x9a8a80, envMapIntensity: 0.2 }), 0, -0.55, 0);

  for (const side of [-1, 1]) {
    const top = new THREE.MeshStandardMaterial({ map: field(2 * HALF, TRI, side > 0), roughness: 0.8, envMapIntensity: 0.6 });
    add(flatGeo(6, 2 * HALF), top, side * (3 + BAR_W / 2), 0, 0);
  }

  const polish = { roughness: 0.32, metalness: 0 };
  const woodX = new THREE.MeshStandardMaterial({ map: wood(false), ...polish });
  const woodZ = new THREE.MeshStandardMaterial({ map: wood(true), ...polish });
  const outer = 2 * (INNER + RIM);
  const strip = (length, x, y, z, turned) => {
    const map = inlay();
    map.repeat.set(Math.round(length / 0.62), 1);
    const mesh = add(flatGeo(length, 0.31), new THREE.MeshStandardMaterial({ map, roughness: 0.22 }), x, y, z);
    if (turned) mesh.rotation.y = Math.PI / 2;
  };
  for (const side of [-1, 1]) {
    add(roundedBox(outer, 1.15, RIM, 0.12), woodX, 0, 0.02, side * (HALF + RIM / 2), true);
    add(roundedBox(RIM, 1.15, 2 * HALF + 0.1, 0.12), woodZ, side * (INNER + RIM / 2), 0.02, 0, true);
    strip(outer - 0.7, 0, 0.601, side * (HALF + RIM / 2), false);
    strip(2 * HALF + 0.35, side * (INNER + RIM / 2), 0.602, 0, true);
    // Toplanan pulların tablası
    add(roundedBox(4.6, 0.5, 1.2, 0.12), woodX, INNER - 2, -0.13, side * TRAY_Z, true);
  }
  add(roundedBox(BAR_W, 1, 2 * HALF, 0.1), woodZ, 0, 0, 0, true);
  for (const x of [-0.44, 0.44]) {
    add(flatGeo(0.05, 2 * HALF - 0.3), new THREE.MeshStandardMaterial({ color: 0xc9973f, metalness: 0.9, roughness: 0.3 }), x, 0.503, 0);
  }

  // --- Pullar ---
  const profile = [[0, 0], [0.43, 0], [R, 0.04], [R, 0.19], [0.435, THICK], [0.36, THICK], [0.335, 0.205], [0.3, 0.205], [0.275, 0.225],
    [0.13, 0.225], [0.11, THICK], [0, THICK]].map(([x, y]) => new THREE.Vector2(x, y));
  const checkerGeo = new THREE.LatheGeometry(profile, 48);
  const ringGeo = new THREE.TorusGeometry(R + 0.015, 0.055, 8, 48).rotateX(Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false });
  const hoopGeo = new THREE.TorusGeometry(0.318, 0.018, 6, 48).rotateX(Math.PI / 2);
  const hoopMats = [
    new THREE.MeshStandardMaterial({ color: 0x9a6a34, roughness: 0.6 }),
    new THREE.MeshStandardMaterial({ color: 0xd8a64c, metalness: 0.9, roughness: 0.25 }),
  ];
  const checkerMats = [
    new THREE.MeshStandardMaterial({ color: 0xf3e6cb, roughness: 0.28 }),
    new THREE.MeshStandardMaterial({ color: 0x17131a, roughness: 0.2 }),
  ];
  // piles[oyuncu]: yer -> o yerdeki pullar, alttan üste
  const piles = [0, 1].map((player) => {
    const pile = [];
    for (let k = 0; k < 15; k++) {
      const mesh = add(checkerGeo, checkerMats[player], 0, 0, 0, true);
      const hoop = new THREE.Mesh(hoopGeo, hoopMats[player]);
      hoop.position.y = 0.212;
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = THICK - 0.06;
      ring.visible = false;
      mesh.add(hoop, ring);
      const { pos, quat } = slot(OFF, player, k);
      mesh.position.copy(pos);
      mesh.quaternion.copy(quat);
      mesh.userData = { ring, target: pos.clone() };
      pile.push(mesh);
    }
    return new Map([[OFF, pile]]);
  });

  // --- Hedef işaretleri ---
  const glowMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
  const ghostMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
  const glowGeo = new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute([-0.48, 0, 0, 0.48, 0, 0, 0, 0, -TRI], 3));
  const glows = Array.from({ length: 24 }, (_, i) => {
    const mesh = new THREE.Mesh(glowGeo, glowMat);
    mesh.position.set(pointX(i), 0.015, (i < 12 ? 1 : -1) * HALF);
    if (i >= 12) mesh.rotation.y = Math.PI;
    const ghost = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.05, 40), ghostMat);
    scene.add(mesh, ghost);
    return { mesh, ghost };
  });
  const trayGlow = new THREE.Mesh(flatGeo(4.5, 1.1), glowMat);
  scene.add(trayGlow);

  // --- Zarlar ---
  const VALUES = [3, 4, 1, 6, 2, 5]; // +x -x +y -y +z -z; karşılıklı yüzler 7 eder
  const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((n) => new THREE.Vector3(...n));
  const SIZE = 1.12;
  const dieGeo = roundedBox(SIZE, SIZE, SIZE, 0.2, 7);
  const dieMaps = [false, true].map((dark) => VALUES.map((v) => dieFace(v, dark)));
  const dice = [0, 1].map(() => {
    const mats = VALUES.map(() => new THREE.MeshStandardMaterial({ roughness: 0.25 }));
    const mesh = add(dieGeo, mats, 0, SIZE / 2, 0, true);
    mesh.visible = false;
    return mesh;
  });

  // --- Animasyon: yalnızca bir şey hareket ederken çizilir, pil harcamaz ---
  const tweens = new Set();
  let frame = 0;
  const draw = () => { frame ||= requestAnimationFrame(tick); };
  function tick(now) {
    frame = 0;
    for (const tween of tweens) {
      tween.start ??= now + tween.delay;
      const t = Math.min(1, Math.max(0, (now - tween.start) / tween.duration));
      if (now >= tween.start) tween.step(t);
      if (t === 1) { tweens.delete(tween); tween.done?.(); }
    }
    renderer.render(scene, camera);
    if (tweens.size) draw();
  }
  function animate(duration, delay, step, done) {
    const tween = { duration: calm ? 1 : duration, delay: calm ? 0 : delay, step, done };
    tweens.add(tween);
    draw();
    return tween;
  }

  function send(mesh, { pos, quat }, jump, delay) {
    if (mesh.userData.target.equals(pos)) return;
    mesh.userData.target = pos.clone();
    tweens.delete(mesh.userData.tween);
    const from = mesh.position.clone(), turn = mesh.quaternion.clone();
    const height = jump ? 1.3 + from.distanceTo(pos) * 0.09 : 0;
    mesh.userData.tween = animate(jump ? 400 : 130, delay, (t) => {
      const e = t * t * (3 - 2 * t);
      mesh.position.lerpVectors(from, pos, e);
      mesh.position.y += Math.sin(Math.PI * e) * height;
      mesh.quaternion.slerpQuaternions(turn, quat, e);
    }, jump ? () => { knock(0.55, 0.85 + Math.random() * 0.3); buzz(8); } : undefined);
  }

  // marks: { sources, targets, selected }
  function show(state, marks) {
    let flights = 0;
    for (const player of [0, 1]) {
      const pile = piles[player];
      const want = new Map([[OFF, state.off[player]], [BAR, state.bar[player]]]);
      state.board.forEach((n, i) => want.set(i, Math.max(0, player ? -n : n)));
      const loose = [];
      for (const [place, meshes] of pile) while (meshes.length > want.get(place)) loose.push(meshes.pop());
      const moved = new Map();
      for (const [place, n] of want) {
        if (!pile.has(place)) pile.set(place, []);
        while (pile.get(place).length < n) {
          const mesh = loose.pop();
          pile.get(place).push(mesh);
          // Kırılan pul, kıran pul yerine varınca kalksın.
          moved.set(mesh, place === BAR ? 260 : flights++ * 28);
        }
      }
      for (const [place, meshes] of pile) {
        meshes.forEach((mesh, k) => {
          const top = k === meshes.length - 1 && player === state.turn;
          const target = slot(place, player, k);
          if (top && marks.selected === place) target.pos.y += 0.4;
          mesh.userData.ring.visible = top && place !== OFF && (marks.sources.has(place) || marks.selected === place);
          send(mesh, target, moved.has(mesh), moved.get(mesh) ?? 0);
        });
      }
    }
    glows.forEach(({ mesh, ghost }, i) => {
      mesh.visible = ghost.visible = marks.targets.has(i);
      if (!ghost.visible) return;
      const mine = Math.max(0, state.turn ? -state.board[i] : state.board[i]);
      ghost.position.copy(slot(i, state.turn, mine).pos);
      ghost.position.y += Math.abs(state.board[i]) && !mine ? THICK + 0.04 : 0.04;
    });
    trayGlow.visible = marks.targets.has(OFF);
    trayGlow.position.set(INNER - 2, 0.14, (state.turn ? -1 : 1) * TRAY_Z);
    valid = new Set([...marks.sources, ...marks.targets]);
    draw();
  }

  // list: [{ value, player, used }], en çok iki zar
  function restingDie(i, value) {
    const quat = new THREE.Quaternion().setFromUnitVectors(NORMALS[VALUES.indexOf(value)], UP);
    const yaw = new THREE.Quaternion().setFromAxisAngle(UP, i ? -0.32 : 0.22);
    return { pos: new THREE.Vector3(3 + BAR_W / 2 + (i ? 1.15 : -1.15), SIZE / 2, i ? 0.25 : -0.2), quat: yaw.multiply(quat) };
  }
  function showDice(list) {
    dice.forEach((mesh, i) => {
      mesh.visible = i < list.length;
      if (!mesh.visible) return;
      const { value, player, used } = list[i];
      const { pos, quat } = restingDie(i, value);
      mesh.position.copy(pos);
      mesh.quaternion.copy(quat);
      mesh.material.forEach((mat, f) => {
        if (mat.map !== dieMaps[player][f]) { mat.map = dieMaps[player][f]; mat.needsUpdate = true; }
        mat.color.set(used ? 0x5d5048 : 0xffffff);
      });
    });
    draw();
  }
  function throwDice(list) {
    showDice(list);
    if (calm) return Promise.resolve();
    return Promise.all(list.map(({ value, player }, i) => new Promise((resolve) => {
      const mesh = dice[i];
      const { pos, quat } = restingDie(i, value);
      const start = new THREE.Vector3(pos.x - 3 + i * 1.6, 3.4, (player ? -1 : 1) * (HALF + 1.5));
      const axis = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).normalize();
      const spin = new THREE.Quaternion(), turns = 13 + Math.random() * 5;
      let bounces = 0;
      mesh.position.copy(start);
      animate(1050 + i * 130, 0, (t) => {
        const e = 1 - (1 - t) ** 2.4;
        mesh.position.lerpVectors(start, pos, e);
        // Düşüş, ardından gittikçe alçalan üç sekme
        const hits = [0.3, 0.6, 0.82, 1], n = hits.findIndex((h) => t <= h);
        const a = n ? hits[n - 1] : -0.3, u = (t - a) / (hits[n] - a);
        const h = [3.4, 1.3, 0.5, 0.12][n] * 4 * u * (1 - u);
        mesh.position.y = SIZE / 2 + h + Math.sin(Math.min(1, (1 - e) * 2.5) * Math.PI / 2) * 0.25;
        mesh.quaternion.copy(spin.setFromAxisAngle(axis, turns * (1 - e))).multiply(quat);
        if (n > bounces) { bounces = n; knock(0.8 / n, 1.5 + Math.random() * 0.5); buzz(12); }
      }, resolve);
    })));
  }

  let facing = 1; // siyah için -1: tahta karşı taraftan görünür

  // --- Kamera: arayüzden kalan alana tahtayı sığdırır ---
  function fit() {
    const w = innerWidth, h = innerHeight, { top, bottom } = insets();
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.clearViewOffset();
    const roomY = (h - top - bottom) / h, roomX = 1 - 8 / w;
    const X = INNER + RIM, Z = TRAY_Z + 0.6;
    const corners = [[-X, HALF + RIM], [X, Z], [-X, -HALF - RIM], [X, -Z]].map(([x, z]) => new THREE.Vector3(x * facing, 0.4, z * facing));
    const tilt = THREE.MathUtils.degToRad(25), p = new THREE.Vector3();
    let near = 10, far = 150, center = 0;
    for (let i = 0; i < 30; i++) {
      const dist = (near + far) / 2;
      let maxX = 0, lo = 0, hi = 0;
      for (let k = 0; k < 4; k++) {
        camera.position.set(0, Math.cos(tilt) * dist, center + facing * Math.sin(tilt) * dist);
        camera.lookAt(0, 0, center);
        camera.updateMatrixWorld();
        camera.updateProjectionMatrix();
        maxX = 0; lo = Infinity; hi = -Infinity;
        for (const c of corners) {
          p.copy(c).project(camera);
          maxX = Math.max(maxX, Math.abs(p.x)); lo = Math.min(lo, p.y); hi = Math.max(hi, p.y);
        }
        center -= facing * ((lo + hi) / 2) * dist * 0.25;
      }
      if (maxX <= roomX && hi - lo <= 2 * roomY) far = dist; else near = dist;
    }
    camera.setViewOffset(w, h, 0, (bottom - top) / 2, w, h);
    draw();
  }
  new ResizeObserver(fit).observe(document.documentElement);
  document.fonts?.ready.then(fit);
  fit();

  function face(player) {
    const next = player === 0 ? 1 : -1;
    if (next === facing) return;
    facing = next;
    fit();
  }

  // --- Dokunma ---
  let valid = new Set();
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(UP, -0.2), hit = new THREE.Vector3();
  canvas.addEventListener('pointerup', (event) => {
    ray.setFromCamera(new THREE.Vector2((event.clientX / innerWidth) * 2 - 1, 1 - (event.clientY / innerHeight) * 2), camera);
    if (!ray.ray.intersectPlane(plane, hit)) return;
    if (Math.abs(hit.z) > HALF + RIM * 0.6) return onTap(OFF);
    // Parmak kaymasına karşı: yakındaki geçerli haneyi seç.
    const near = [...valid].filter((place) => place !== OFF)
      .filter((place) => place === BAR || (place < 12) === hit.z > 0)
      .map((place) => ({ place, d: Math.abs(hit.x - (place === BAR ? 0 : pointX(place))) }))
      .sort((a, b) => a.d - b.d)[0];
    onTap(near && near.d < 0.95 ? near.place : null);
  });

  return { show, showDice, throwDice, face, camera, slot };
}
