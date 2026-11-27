import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { getGlassConfig } from './images.js';
import { GLYPHS } from './glyphs.js';

// =========================================================
// 1. NAVEGACIÓN ENTRE SECCIÓN 1 (PORTADA) Y SECCIÓN 2 (3D)
// =========================================================
const homeSection = document.getElementById('home-section');
const labyrinthSection = document.getElementById('labyrinth-section');
const enterUniverseBtn = document.getElementById('enter-universe-btn');
const backHomeBtn = document.getElementById('back-home-btn');
const universeCanvas = document.getElementById('universe-canvas');
const altitudeIndicator = document.getElementById('altitude-indicator');

let isWorldBuilt = false;
let controls = null;

// Celulares y tablets (pantalla táctil, sin mouse): controles de juego en pantalla
// Se detecta de varias formas porque algunos celulares (ej. Samsung) informan
// mal el tipo de puntero. Además, ante el primer toque en pantalla se activa sí o sí.
let IS_MOBILE =
    window.matchMedia('(hover: none) and (pointer: coarse)').matches ||
    window.matchMedia('(any-pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 1024 ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)); // iPad nuevo
if (IS_MOBILE) document.body.classList.add('is-mobile');
window.addEventListener('touchstart', () => {
    if (!IS_MOBILE) {
        IS_MOBILE = true;
        document.body.classList.add('is-mobile');
        if (controls && controls.isLocked) controls.unlock();
    }
}, { passive: true, capture: true });

const rotateHint = document.getElementById('rotate-hint');
const rotateHintSkip = document.getElementById('rotate-hint-skip');

function showRotateHint() {
    // El aviso se ve mientras el celular esté en vertical (lo controla el CSS)
    rotateHint.classList.add('visible');
    // En Android se puede pasar a pantalla completa y fijar la horizontal
    const el = document.documentElement;
    if (el.requestFullscreen) {
        el.requestFullscreen().then(() => {
            if (screen.orientation && screen.orientation.lock) {
                screen.orientation.lock('landscape').catch(() => {});
            }
        }).catch(() => {});
    }
}
rotateHintSkip.addEventListener('click', () => rotateHint.classList.remove('visible'));

enterUniverseBtn.addEventListener('click', () => {
    homeSection.classList.remove('active');
    labyrinthSection.classList.add('active');

    if (!isWorldBuilt) {
        buildEscalatorUniverse();
        isWorldBuilt = true;
    }

    if (IS_MOBILE) {
        showRotateHint();
    } else if (controls) {
        controls.lock();
    }
});

universeCanvas.addEventListener('click', () => {
    if (IS_MOBILE) return;
    if (labyrinthSection.classList.contains('active') && controls && !controls.isLocked) {
        controls.lock();
    }
});

backHomeBtn.addEventListener('click', () => {
    if (controls && controls.isLocked) controls.unlock();
    rotateHint.classList.remove('visible');
    labyrinthSection.classList.remove('active');
    homeSection.classList.add('active');
});

// =========================================================
// FILTROS: qué capas del mundo se ven
// Cada botón del panel (data-layer) prende o apaga una capa.
// =========================================================
const layerState = {
    tipografia: true,   // imágenes / tipografía de las barandas
    vidrios: true,      // vidrios de las barandas
    escaleras: true,    // estructura, escalones, pasamanos y resplandor
    columnas: true,     // plataformas flotantes y columnas
    suelo: true,        // piso y retícula
    niebla: true        // niebla
};
const PRESETS = {
    todo: { tipografia: true, vidrios: true, escaleras: true, columnas: true, suelo: true, niebla: true },
    'solo-tipografia': { tipografia: true, vidrios: false, escaleras: false, columnas: false, suelo: false, niebla: true }
};
let applyLayers = () => {}; // se completa al construir el mundo

const layerButtons = document.querySelectorAll('#filter-panel [data-layer]');
const presetButtons = document.querySelectorAll('#filter-panel [data-preset]');

function refreshFilterButtons() {
    layerButtons.forEach(btn => {
        const on = layerState[btn.dataset.layer];
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
}

layerButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        layerState[btn.dataset.layer] = !layerState[btn.dataset.layer];
        refreshFilterButtons();
        applyLayers();
    });
});

presetButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        Object.assign(layerState, PRESETS[btn.dataset.preset]);
        refreshFilterButtons();
        applyLayers();
    });
});

refreshFilterButtons();

// =========================================================
// 2. CONSTRUCCIÓN DEL UNIVERSO 3D DE ESCALERAS MECÁNICAS
// =========================================================
function buildEscalatorUniverse() {
    const EYE_HEIGHT = 1.75;

    // Escena y atmósfera: noche lúgubre con niebla rojiza
    // Lo cercano se ve y lo lejano se va hundiendo de a poco en la bruma.
    const FOG_COLOR = 0x1c0b0e;
    const FOG_DENSITY = 0.032; // más alto = más niebla
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(FOG_COLOR);
    scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);
    const sceneFog = scene.fog;

    // Registro de capas para los filtros
    const layers = { tipografia: [], vidrios: [], escaleras: [], columnas: [], suelo: [] };
    const typeTextures = []; // { mesh, dark, light }
    function addToLayer(layer, obj) {
        layers[layer].push(obj);
        obj.visible = layerState[layer];
        return obj;
    }
    applyLayers = () => {
        Object.entries(layers).forEach(([layer, objs]) => {
            objs.forEach(o => { o.visible = layerState[layer]; });
        });
        scene.fog = layerState.niebla ? sceneFog : null;
        // Sin vidrio detrás, la tipografía pasa a clara para que se lea sobre lo oscuro
        typeTextures.forEach(t => { t.mesh.material.map = layerState.vidrios ? t.dark : t.light; });
    };

    const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 400);
    camera.position.set(0, EYE_HEIGHT, 11);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_MOBILE ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    universeCanvas.appendChild(renderer.domElement);

    // Luz de luna roja, muy tenue
    scene.add(new THREE.HemisphereLight(0x7a3038, 0x1a0c0e, 1.3));

    const sunLight = new THREE.DirectionalLight(0xc0392b, 0.7);
    sunLight.position.set(-40, 80, -90);
    sunLight.target.position.set(0, 0, -45);
    scene.add(sunLight.target);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = IS_MOBILE ? 1024 : 2048;
    sunLight.shadow.mapSize.height = IS_MOBILE ? 1024 : 2048;
    sunLight.shadow.radius = 6;
    const d = 75;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    scene.add(sunLight);

    // Textura radial para halos de luz (faroles y luna)
    function makeGlowTexture(inner, outer) {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        grad.addColorStop(0, inner);
        grad.addColorStop(0.25, outer);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }


    // Textura de hormigón gastado con manchas de humedad (generada, sin archivos)
    function makeConcreteTexture(repeat) {
        const size = 512;
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const g = c.getContext('2d');
        g.fillStyle = '#6b6767';
        g.fillRect(0, 0, size, size);
        const r = mulberryTex(11);
        for (let i = 0; i < 260; i++) {
            const x = r() * size, y = r() * size, rad = 6 + r() * 60;
            const tone = r() < 0.35 ? '70,60,58' : (r() < 0.5 ? '30,26,27' : '120,112,110');
            const grad = g.createRadialGradient(x, y, 0, x, y, rad);
            grad.addColorStop(0, `rgba(${tone},${0.1 + r() * 0.2})`);
            grad.addColorStop(1, `rgba(${tone},0)`);
            g.fillStyle = grad;
            g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        // Chorreados verticales
        for (let i = 0; i < 40; i++) {
            const x = r() * size, w = 2 + r() * 8, h = 40 + r() * 200;
            g.fillStyle = `rgba(20,16,16,${0.08 + r() * 0.14})`;
            g.fillRect(x, r() * size, w, h);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeat, repeat);
        return tex;
    }
    function mulberryTex(a) {
        return function () {
            a |= 0; a = a + 0x6D2B79F5 | 0;
            let t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    // Materiales: hormigón oscuro y húmedo, metal negro
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: makeConcreteTexture(1), roughness: 0.9, metalness: 0.0 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x4a4446, roughness: 0.5, metalness: 0.6 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x0e0b0c, roughness: 0.5, metalness: 0.7 });
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x2a2627, roughness: 0.45, metalness: 0.7 });

    // Vidrio de las barandas: caja de luz pálida para que las imágenes
    // se lean bien aunque todo alrededor esté oscuro.
    const glassMat = new THREE.MeshBasicMaterial({
        color: 0xd8c9c6,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false
    });

    // Suelo de asfalto mojado con una retícula apenas visible
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x9a8a8c, map: makeConcreteTexture(40), roughness: 0.6, metalness: 0.0 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(addToLayer('suelo', floor));

    const grid = new THREE.GridHelper(300, 120, 0x7a1a1a, 0x2a1416);
    grid.position.y = 0.02;
    grid.material.opacity = 0.25;
    grid.material.transparent = true;
    scene.add(addToLayer('suelo', grid));

    // =====================================================
    // LETRAS-ESCALERA
    // Cada escalera mecánica es una letra de tu tipografía en 3D.
    // El trazo diagonal escalonado de la letra ocupa el lugar de la escalera:
    // sus peldaños se mueven y te llevan, igual que antes.
    // Las letras siguen frases: cada cadena de escaleras va deletreando una.
    // =====================================================
    const PHRASES = [
        'EL MEJOR LABERINTO ES LA MENTE',
        'NO PODIA MOVERME',
        'MISMA POSTURA',
        'NUNCA',
        'LABERINTO'
    ];

    function pointInPoly(px, py, pts) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const [xi, yi] = pts[i], [xj, yj] = pts[j];
            if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
    }

    // Para cada letra: elegir el trazo escalonado que funciona como escalera.
    // Se prueba cada trazo con peldaños y se mira el "pasillo" por donde camina
    // la persona: arriba de cada peldaño, la llegada desde abajo y la salida
    // arriba. Se elige el trazo más largo que quede libre (por fuera de la letra).
    // Si alguna otra parte de la letra igual se mete en el pasillo (ej. la barra
    // de arriba de la T o la I), esa parte se corre de costado: vista de perfil
    // la letra se lee igual, pero ya no hay que atravesarla.
    function stepsOfPoly(pts) {
        const steps = [];
        for (let i = 0; i < pts.length; i++) {
            const a = pts[i], b = pts[(i + 1) % pts.length];
            const len = Math.abs(b[0] - a[0]);
            if (Math.abs(a[1] - b[1]) > 0.2 || len < 0.5 || len > 15) continue;
            const mx = (a[0] + b[0]) / 2;
            if (pointInPoly(mx, a[1] - 0.5, pts) && !pointInPoly(mx, a[1] + 0.5, pts)) {
                steps.push({ x: mx, y: a[1], len });
            }
        }
        return steps.sort((p, q) => p.y - q.y);
    }
    function polyHitsBox(pts, x0, x1, y0, y1) {
        for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
            if (pointInPoly(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * j / 8, pts)) return true;
        }
        return false;
    }
    function corridorBoxes(steps) {
        const dy = steps[steps.length - 1].y - steps[0].y;
        const unit = dy / 8;                 // ~1 m (las escaleras miden ~8 m de alto)
        const head = 2.0 * unit;             // altura libre para pasar
        const boxes = steps.map(st => [st.x - st.len * 0.4, st.x + st.len * 0.4, st.y + 0.3, st.y + head]);
        const a = steps[0], z = steps[steps.length - 1];
        boxes.push([a.x - a.len / 2 - 2.6 * unit, a.x - a.len / 2 - 0.3, a.y + 0.3, a.y + head]); // llegada
        boxes.push([z.x + z.len / 2 + 0.3, z.x + z.len / 2 + 2.6 * unit, z.y + 0.3, z.y + head]); // salida
        return boxes;
    }
    const GLYPH_INFO = {};
    Object.entries(GLYPHS).forEach(([ch, g]) => {
        let best = null;
        g.polys.forEach((pts, pi) => {
            if (pts.length < 20) return;
            const steps = stepsOfPoly(pts);
            if (steps.length < 3) return;
            const dy = steps[steps.length - 1].y - steps[0].y;
            const dx = steps[steps.length - 1].x - steps[0].x;
            if (dy <= 0 || dx <= 0) return;
            const boxes = corridorBoxes(steps);
            const selfBlocked = boxes.some(bx => polyHitsBox(pts, ...bx));
            const blockers = [];
            g.polys.forEach((other, oi) => {
                if (oi !== pi && boxes.some(bx => polyHitsBox(other, ...bx))) blockers.push(oi);
            });
            // Prioridad: que no se atraviese a sí mismo, el trazo más largo, menos partes en el medio
            const score = (selfBlocked ? -1e6 : 0) + Math.round(dy) * 100 - blockers.length;
            if (!best || score > best.score) best = { steps, dy, dx, score, blockers, poly: pi };
        });
        if (best) {
            GLYPH_INFO[ch] = { polys: g.polys, ...best, angle: Math.atan2(best.dy, best.dx) };
        }
    });

    // Avanza por las frases letra por letra (salta espacios y letras que no existen)
    function nextLetter(state) {
        for (let guard = 0; guard < 200; guard++) {
            const phrase = PHRASES[state.p % PHRASES.length];
            if (state.i >= phrase.length) { state.p++; state.i = 0; continue; }
            const ch = phrase[state.i];
            state.i++;
            if (GLYPH_INFO[ch]) return ch;
        }
        return 'L';
    }
    let phraseCounter = 0;
    const newPhraseState = () => ({ p: phraseCounter++, i: 0 });

    const letterCapMat = new THREE.MeshStandardMaterial({ color: 0xe4d8d4, map: makeConcreteTexture(0.08), roughness: 0.85, metalness: 0.0, emissive: 0x4a3436, emissiveIntensity: 1.0 });
    const letterSideMat = new THREE.MeshStandardMaterial({ color: 0x9a8e8f, map: makeConcreteTexture(0.08), roughness: 0.9, metalness: 0.0, emissive: 0x160c0e, emissiveIntensity: 1.0 });
    const treadMat = new THREE.MeshStandardMaterial({ color: 0x3a3436, roughness: 0.4, metalness: 0.7 });

    // Luz tenue que acompaña a quien recorre (no se ve de dónde sale) para leer las letras
    const nearLight = new THREE.PointLight(0xffe2dc, 40, 30, 1.4);
    camera.add(nearLight);
    scene.add(camera);

    // =====================================================
    // LABERINTO DE ESCALERAS
    // Las escaleras se generan encadenadas: cada una sale de una plataforma
    // y termina en otra plataforma flotante, desde donde salen nuevas
    // escaleras en otras direcciones y a otras alturas.
    // El laberinto es siempre el mismo; cambiá MAZE_SEED para generar otro.
    // =====================================================
    const MAZE_SEED = 7;
    const ESCALATOR_COUNT = 50;
    const MAX_HEIGHT = 55;
    const PAD_SIZE = 5;
    const NEONS = [0xff2a2a, 0x8a0f1a, 0xd8d2cc];
    const GLOW_COLORS = [0xff2a2a, 0xb01020, 0xe8ecff];

    const walkablePlatforms = [];
    const escalatorDefs = [];

    function mulberry32(a) {
        return function () {
            a |= 0; a = a + 0x6D2B79F5 | 0;
            let t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }
    const rand = mulberry32(MAZE_SEED);
    const rr = (a, b) => a + rand() * (b - a);
    const angleDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

    // Puntos ocupados por escaleras, plataformas y columnas (para que no se choquen)
    const obstacles = [];

    function isFree(points, ignoreOwner) {
        for (const p of points) {
            if (Math.abs(p.x) > 55 || p.z > 4 || p.z < -100) return false;
            for (const o of obstacles) {
                if (o.owner === ignoreOwner) continue;
                const d = Math.hypot(p.x - o.x, p.z - o.z);
                if (d >= p.r + o.r + 0.4) continue;
                if (o.column ? p.y < o.top + 3.8 : Math.abs(p.y - o.y) < 3.8) return false;
            }
        }
        return true;
    }

    function escalatorPoints(sx, sy, sz, heading, length, width, angle) {
        const fx = -Math.sin(heading), fz = -Math.cos(heading);
        const run = Math.cos(angle) * length;
        const h = Math.sin(angle) * length;
        const pts = [];
        // Los primeros metros quedan sobre la plataforma de salida: no se controlan
        for (let s = 1.4; s <= run + 2.6; s += 1) {
            const t = Math.min(Math.max(s, 0), run) / run;
            pts.push({ x: sx + fx * s, z: sz + fz * s, y: sy + t * h, r: width / 2 + 0.35 });
        }
        return { pts, fx, fz, run, h };
    }

    function padPoints(cx, cy, cz, rot) {
        const pts = [];
        const c = Math.cos(rot), s = Math.sin(rot);
        for (const i of [-1.6, 0, 1.6]) {
            for (const j of [-1.6, 0, 1.6]) {
                pts.push({ x: cx + i * c + j * s, z: cz - i * s + j * c, y: cy, r: 1.0 });
            }
        }
        return pts;
    }

    // Puntos de partida en el suelo (la primera queda justo frente a la entrada)
    const spots = [{ x: 0, y: 0, z: -2, heading: 0, owner: -1, children: 0, maxChildren: 3, used: [], ground: true, text: newPhraseState() }];
    for (let i = 0; i < 7; i++) {
        spots.push({ x: rr(-40, 40), y: 0, z: rr(-85, -12), heading: rr(-Math.PI, Math.PI), owner: -1, children: 0, maxChildren: 3, used: [], ground: true, text: newPhraseState() });
    }

    let tries = 0;
    while (escalatorDefs.length < ESCALATOR_COUNT && tries++ < 6000) {
        const open = spots.filter(s => s.children < s.maxChildren);
        if (!open.length) break;

        const first = escalatorDefs.length === 0;
        // Se prefieren las plataformas altas para que el laberinto crezca hacia arriba
        // y se prefiere seguir una cadena antes que abrir otra, así las frases se leen más largas
        const fresh = open.filter(o => !o.ground && o.children === 0);
        const pool = fresh.length && rand() < 0.8 ? fresh : open;
        const spot = first ? spots[0] : pool[Math.floor(Math.pow(rand(), 0.7) * pool.length)];

        const heading = first ? 0 : spot.heading + (spot.ground ? rr(-Math.PI, Math.PI) : (rand() < 0.5 ? -1 : 1) * rr(Math.PI / 5, Math.PI * 0.8));
        if (spot.used.some(u => angleDiff(u, heading) < Math.PI / 2.2)) continue;

        // La letra de esta escalera: la primera salida continúa la frase,
        // una segunda salida (bifurcación) empieza otra frase
        const textState = spot.children === 0 ? { ...spot.text } : newPhraseState();
        const letter = nextLetter(textState);
        const angle = GLYPH_INFO[letter].angle;

        const length = first ? 10 : rr(7, 13);
        const width = first ? 2.5 : rr(2.2, 3.0);
        const sx = spot.ground ? spot.x : spot.x - Math.sin(heading) * 1.2;
        const sz = spot.ground ? spot.z : spot.z - Math.cos(heading) * 1.2;
        const sy = spot.y;

        const esc = escalatorPoints(sx, sy, sz, heading, length, width, angle);
        const topY = sy + esc.h;
        if (topY > MAX_HEIGHT) continue;

        const padDist = esc.run + 2.6 + PAD_SIZE / 2 - 0.5;
        const px = sx + esc.fx * padDist;
        const pz = sz + esc.fz * padDist;
        const pad = padPoints(px, topY, pz, heading);

        if (!first && !isFree([...esc.pts, ...pad], spot.owner)) { if (spot.children > 0) phraseCounter--; continue; }

        const id = escalatorDefs.length + 1;
        escalatorDefs.push({
            id, x: sx, y: sy, z: sz, rotY: heading,
            length, width, letter, angle, parent: spot.owner,
            direction: first ? 1 : (rand() < 0.5 ? 1 : -1),
            speed: rr(1.3, 2.2),
            neon: NEONS[id % NEONS.length]
        });
        esc.pts.forEach(p => obstacles.push({ ...p, owner: id }));
        pad.forEach(p => obstacles.push({ ...p, owner: id }));

        spot.children++;
        spot.used.push(heading);

        // Columna de apoyo bajo la plataforma, sólo si no atraviesa otra escalera
        const colPoint = { x: px, z: pz, y: 0, r: 0.6 };
        let colFree = true;
        for (const o of obstacles) {
            if (o.owner === id || o.column) continue;
            if (Math.hypot(o.x - px, o.z - pz) < o.r + 1.0 && o.y < topY - 0.5) { colFree = false; break; }
        }
        if (colFree) obstacles.push({ ...colPoint, column: true, top: topY, owner: id });

        spots.push({
            x: px, y: topY, z: pz, heading, owner: id, children: 0,
            maxChildren: 2, used: [heading + Math.PI], ground: false,
            hasColumn: colFree, text: textState
        });
    }

    // Plataformas flotantes con borde de neón
    const padGeo = new THREE.BoxGeometry(PAD_SIZE, 0.6, PAD_SIZE);
    const padEdgeGeo = new THREE.BoxGeometry(PAD_SIZE, 0.1, 0.1);
    spots.filter(s => !s.ground).forEach((s, i) => {
        const padGroup = new THREE.Group();
        padGroup.position.set(s.x, s.y, s.z);
        padGroup.rotation.y = s.heading;

        const deck = new THREE.Mesh(padGeo, i % 3 === 0 ? steelMat : concreteMat);
        deck.position.y = -0.3;
        deck.castShadow = true;
        deck.receiveShadow = true;
        padGroup.add(addToLayer('columnas', deck));

        const ledMat = new THREE.MeshBasicMaterial({ color: NEONS[i % NEONS.length] });
        [[0, PAD_SIZE / 2, 0], [0, -PAD_SIZE / 2, 0], [PAD_SIZE / 2, 0, Math.PI / 2], [-PAD_SIZE / 2, 0, Math.PI / 2]].forEach(([ex, ez, er]) => {
            const edge = new THREE.Mesh(padEdgeGeo, ledMat);
            edge.position.set(ex, -0.02, ez);
            edge.rotation.y = er;
            padGroup.add(addToLayer('columnas', edge));
        });

        if (s.hasColumn) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, s.y - 0.6, 1.1), concreteMat);
            col.position.y = -0.6 - (s.y - 0.6) / 2;
            col.castShadow = true;
            col.receiveShadow = true;
            padGroup.add(addToLayer('columnas', col));
        }


        scene.add(padGroup);
        walkablePlatforms.push({ x: s.x, z: s.z, y: s.y, rot: s.heading, half: PAD_SIZE / 2 });
    });

    // ---------------------------------------------------------
    // Luces flotando en el espacio: puntos de luz sin farol,
    // suspendidos en la niebla, que se mecen muy despacio.
    // ---------------------------------------------------------
    const redGlow = makeGlowTexture('rgba(255,90,80,1)', 'rgba(255,30,30,0.35)');
    const whiteGlow = makeGlowTexture('rgba(255,255,255,1)', 'rgba(220,228,255,0.3)');
    const FLOATING_LIGHTS = 0; // desactivadas (poné un número, ej. 45, para volver a mostrarlas)
    const floatingLights = [];
    const lightRand = mulberryTex(21);
    for (let i = 0; i < FLOATING_LIGHTS; i++) {
        const isWhite = lightRand() < 0.3;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
            map: isWhite ? whiteGlow : redGlow,
            transparent: true, depthWrite: false,
            blending: THREE.AdditiveBlending,
            opacity: 0.35 + lightRand() * 0.45
        }));
        const size = 1.5 + lightRand() * 4.5;
        sprite.scale.set(size, size, 1);
        const base = new THREE.Vector3(
            -50 + lightRand() * 100,
            2 + lightRand() * 42,
            -95 + lightRand() * 95
        );
        sprite.position.copy(base);
        scene.add(sprite);

        let light = null;
        if (i % 5 === 0) {
            light = new THREE.PointLight(isWhite ? 0xe8ecff : 0xff2a2a, 16, 18, 1.6);
            light.position.copy(base);
            scene.add(light);
        }
        floatingLights.push({
            sprite, light, base,
            baseOpacity: sprite.material.opacity,
            phase: lightRand() * Math.PI * 2,
            speed: 0.15 + lightRand() * 0.35,
            amp: 0.4 + lightRand() * 1.4
        });
    }

    // Franja de luz suave (más intensa en el centro) para abajo de las escaleras
    const stripGlow = (() => {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 4;
        const g = c.getContext('2d');
        const grad = g.createLinearGradient(0, 0, 64, 0);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, 'rgba(255,255,255,1)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad; g.fillRect(0, 0, 64, 4);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
    })();

    // ---------------------------------------------------------
    // Imágenes PNG sobre el vidrio
    // La imagen se arma como un "azulejo" que se repite repeatX veces
    // a lo largo del vidrio. Para deslizarla se mueve la textura, así
    // el recorrido es continuo y nunca salta de punta a punta.
    // ---------------------------------------------------------
    const imagePromises = new Map();
    const tileCanvases = new Map();

    function loadImage(path) {
        if (!imagePromises.has(path)) {
            imagePromises.set(path, new Promise((resolve, reject) => {
                new THREE.ImageLoader().load(path, resolve, undefined, reject);
            }));
        }
        return imagePromises.get(path);
    }

    // Lienzo con la imagen centrada y espacio transparente a los costados
    function getTileCanvas(img, path, tileAspect) {
        const key = `${path}|${tileAspect.toFixed(3)}`;
        if (tileCanvases.has(key)) return tileCanvases.get(key);

        let h = Math.min(img.height, 512);
        let w = Math.round(h * tileAspect);
        if (w > 4096) {
            h = Math.round(h * 4096 / w);
            w = 4096;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const drawW = Math.min(w, h * img.width / img.height);
        canvas.getContext('2d').drawImage(img, (w - drawW) / 2, 0, drawW, h);

        // Versión clara (misma forma, color hueso) para cuando no hay vidrio
        const light = document.createElement('canvas');
        light.width = w;
        light.height = h;
        const lg = light.getContext('2d');
        lg.drawImage(canvas, 0, 0);
        lg.globalCompositeOperation = 'source-atop';
        lg.fillStyle = '#efe4e1';
        lg.fillRect(0, 0, w, h);

        const pair = { dark: canvas, light };
        tileCanvases.set(key, pair);
        return pair;
    }

    function addGlassImage(railContainer, path, gfx, panelW, panelH, animatedMeshes) {
        loadImage(path).then(img => {
            const imgAspect = img.width / img.height;
            const repeatX = Math.max(1, Math.round(gfx.repeatX || 1));
            const scale = Math.min(Math.max(gfx.scale ?? 0.85, 0.05), 1);

            // Cada copia ocupa panelW / repeatX; el alto se ajusta para no estirar
            const tileW = panelW / repeatX;
            const imgH = Math.min(tileW / imgAspect, panelH * scale);
            const canvases = getTileCanvas(img, path, tileW / imgH);

            // Dos caras: una mira hacia adentro y otra hacia afuera,
            // así el texto nunca se ve espejado.
            [1, -1].forEach(face => {
                const makeTex = (cv) => {
                    const t = new THREE.CanvasTexture(cv);
                    t.colorSpace = THREE.SRGBColorSpace;
                    t.wrapS = THREE.RepeatWrapping;
                    t.wrapT = THREE.ClampToEdgeWrapping;
                    t.repeat.x = repeatX;
                    t.anisotropy = 4;
                    return t;
                };
                const tex = makeTex(canvases.dark);
                const texLight = makeTex(canvases.light);

                const mesh = new THREE.Mesh(
                    new THREE.PlaneGeometry(panelW, imgH),
                    new THREE.MeshBasicMaterial({
                        map: layerState.vidrios ? tex : texLight,
                        transparent: true,
                        side: THREE.FrontSide,
                        depthWrite: false
                    })
                );
                mesh.position.z = face * 0.018;
                if (face === -1) mesh.rotation.y = Math.PI;
                railContainer.add(addToLayer('tipografia', mesh));
                typeTextures.push({ mesh, dark: tex, light: texLight });

                if (gfx.moveWithBelt !== false) {
                    animatedMeshes.push({ textures: [tex, texLight], tileW, face });
                }
            });
        }).catch(() => console.warn("Falta subir el archivo PNG:", path));
    }

    const escalators = [];

    escalatorDefs.forEach(cfg => {
        const group = new THREE.Group();
        group.position.set(cfg.x, cfg.y, cfg.z);
        group.rotation.y = cfg.rotY;

        const height = Math.sin(cfg.angle) * cfg.length;
        const run = Math.cos(cfg.angle) * cfg.length;
        const landingLen = 2.6;

        // La letra en 3D: su trazo escalonado va justo por donde estaba la escalera
        const info = GLYPH_INFO[cfg.letter];
        const s0 = info.steps[0];
        const scale = height / info.dy;
        const asideSign = cfg.id % 2 ? 1 : -1;   // hacia qué costado se corren las partes que estorban
        info.polys.forEach((raw, pi) => {
            const shape = new THREE.Shape(raw.map(([gx, gy]) => new THREE.Vector2((gx - s0.x) * scale, (gy - s0.y) * scale)));
            const geo = new THREE.ExtrudeGeometry(shape, { depth: cfg.width, bevelEnabled: false });
            geo.rotateY(Math.PI / 2);          // el dibujo de la letra queda de costado
            geo.translate(-cfg.width / 2, 0, 0);
            // Parte de la letra que se metía en el camino: va al lado, por fuera de la baranda
            if (info.blockers.includes(pi)) geo.translate(asideSign * (cfg.width + 0.9), 0, 0);
            const mesh = new THREE.Mesh(geo, [letterCapMat, letterSideMat]);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(addToLayer('escaleras', mesh));
        });

        // Peldaños móviles sobre el costado escalonado de la letra
        const stepPts = info.steps.map(st => ({ y: (st.y - s0.y) * scale, z: -(st.x - s0.x) * scale, len: st.len * scale }));
        const n = stepPts.length;
        const treads = new THREE.InstancedMesh(new THREE.BoxGeometry(cfg.width * 0.94, 0.07, 1), treadMat, n);
        const treadGlows = new THREE.InstancedMesh(new THREE.BoxGeometry(cfg.width * 0.94, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: cfg.neon }), n);
        treads.castShadow = true;
        treads.frustumCulled = false;
        treadGlows.frustumCulled = false;
        group.add(addToLayer('escaleras', treads));
        group.add(addToLayer('escaleras', treadGlows));
        const stepDist = Math.hypot(stepPts[1].y - stepPts[0].y, stepPts[1].z - stepPts[0].z);
        const steps = { treads, treadGlows, stepPts, stepTime: stepDist / cfg.speed, phase: 0 };

        // Barandas de vidrio + imágenes PNG (sin estirarse, se leen bien de ambos lados)
        const railHeight = 1.1;
        const animatedMeshes = [];
        const gfx = getGlassConfig(cfg.id);

        [-1, 1].forEach(sideSign => {
            const isLeft = sideSign === -1;
            const xOffset = sideSign * (cfg.width / 2 + 0.3);

            const railContainer = new THREE.Group();
            railContainer.position.set(xOffset, height / 2 + railHeight / 2, -run / 2);
            railContainer.rotation.y = Math.PI / 2;
            railContainer.rotation.z = cfg.angle;

            // Vidrio templado
            railContainer.add(addToLayer('vidrios', new THREE.Mesh(new THREE.PlaneGeometry(cfg.length, railHeight), glassMat)));

            // Pasamanos negro superior
            const handrail = new THREE.Mesh(
                new THREE.BoxGeometry(cfg.length + 0.4, 0.1, 0.14),
                darkMetalMat
            );
            handrail.position.set(0, railHeight / 2 + 0.04, 0);
            railContainer.add(addToLayer('escaleras', handrail));

            // Tira LED neón en la base
            const ledStrip = new THREE.Mesh(
                new THREE.BoxGeometry(cfg.length, 0.06, 0.08),
                new THREE.MeshBasicMaterial({ color: cfg.neon })
            );
            ledStrip.position.set(0, -railHeight / 2, 0);
            railContainer.add(addToLayer('escaleras', ledStrip));

            const pngPath = isLeft ? gfx.leftImage : gfx.rightImage;
            if (pngPath) {
                addGlassImage(railContainer, pngPath, gfx, cfg.length, railHeight, animatedMeshes);
            }

            group.add(railContainer);
        });

        scene.add(group);
        escalators.push({ config: cfg, group, steps, height, run, landingLen, animatedMeshes });
    });

    // Física para caminar y viajar sobre los escalones
    const localPos = new THREE.Vector3();
    const conveyorVec = new THREE.Vector3();

    function evaluateFloorAndEscalators(playerPos, delta) {
        const feetY = playerPos.y - EYE_HEIGHT;
        let groundY = 0;
        const transport = new THREE.Vector3(0, 0, 0);

        for (const p of walkablePlatforms) {
            // Plataformas giradas: se pasa la posición al sistema de la plataforma
            const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
            const c = Math.cos(p.rot), sn = Math.sin(p.rot);
            const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
            if (Math.abs(lx) <= p.half && Math.abs(lz) <= p.half) {
                if (feetY >= p.y - 0.85 && p.y > groundY) {
                    groundY = p.y;
                }
            }
        }

        for (const esc of escalators) {
            const { config, group, height, run, landingLen } = esc;
            localPos.copy(playerPos);
            group.worldToLocal(localPos);

            if (Math.abs(localPos.x) <= config.width * 0.52) {
                let surfaceY = null;
                let ridingSteps = false;

                if (localPos.z >= 0 && localPos.z <= landingLen) {
                    surfaceY = 0;
                } else if (localPos.z < 0 && localPos.z >= -run) {
                    surfaceY = (-localPos.z / run) * height;
                    ridingSteps = true;
                } else if (localPos.z < -run && localPos.z >= -run - landingLen) {
                    surfaceY = height;
                }

                if (surfaceY !== null) {
                    const worldY = config.y + surfaceY;
                    if (feetY >= worldY - 0.9 && feetY <= worldY + 1.1 && worldY >= groundY) {
                        groundY = worldY;
                        if (ridingSteps) {
                            const hSpeed = Math.cos(config.angle) * config.speed * config.direction;
                            conveyorVec.set(0, 0, -hSpeed * delta);
                            conveyorVec.applyAxisAngle(new THREE.Vector3(0, 1, 0), config.rotY);
                            transport.copy(conveyorVec);
                        } else {
                            transport.set(0, 0, 0);
                        }
                    }
                }
            }
        }

        return { groundY, transport };
    }

    // Controles WASD + Mouse
    controls = new PointerLockControls(camera, document.body);

    controls.addEventListener('lock', () => labyrinthSection.classList.add('locked'));
    controls.addEventListener('unlock', () => labyrinthSection.classList.remove('locked'));

    const keys = { f: false, b: false, l: false, r: false, jump: false, down: false };
    const velocity = new THREE.Vector3();
    const direction = new THREE.Vector3();
    let flyMode = false;
    let canJump = true;

    // ---------------------------------------------------------
    // Controles táctiles (sólo celular): flechas a la izquierda
    // para caminar y un círculo a la derecha para mover la vista
    // ---------------------------------------------------------
    const lookInput = { x: 0, y: 0 };      // -1..1 según cuánto se corre el dedo en el círculo
    const LOOK_SPEED = 2.2;                 // radianes por segundo con el dedo en el borde
    const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');

    // Se registran siempre (en compu los botones están ocultos y no molestan)
    {
        document.querySelectorAll('#touch-dpad [data-key]').forEach(btn => {
            const key = btn.dataset.key;
            const press = (e) => { e.preventDefault(); keys[key] = true; btn.classList.add('pressed'); };
            const release = (e) => { e.preventDefault(); keys[key] = false; btn.classList.remove('pressed'); };
            btn.addEventListener('pointerdown', (e) => { try { btn.setPointerCapture(e.pointerId); } catch (_) {} press(e); });
            btn.addEventListener('pointerup', release);
            btn.addEventListener('pointercancel', release);
            btn.addEventListener('lostpointercapture', release);
            btn.addEventListener('contextmenu', (e) => e.preventDefault());
        });

        const pad = document.getElementById('touch-look');
        const knob = document.getElementById('touch-look-knob');
        let lookPointer = null;
        const updateLook = (e) => {
            const r = pad.getBoundingClientRect();
            const radius = r.width / 2;
            let dx = e.clientX - (r.left + radius);
            let dy = e.clientY - (r.top + radius);
            const dist = Math.hypot(dx, dy);
            if (dist > radius) { dx *= radius / dist; dy *= radius / dist; }
            lookInput.x = dx / radius;
            lookInput.y = dy / radius;
            knob.style.transform = `translate(${dx}px, ${dy}px)`;
        };
        const endLook = () => {
            lookPointer = null;
            lookInput.x = lookInput.y = 0;
            knob.style.transform = 'translate(0px, 0px)';
            pad.classList.remove('active');
        };
        pad.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            lookPointer = e.pointerId;
            try { pad.setPointerCapture(e.pointerId); } catch (_) {}
            pad.classList.add('active');
            updateLook(e);
        });
        pad.addEventListener('pointermove', (e) => { if (e.pointerId === lookPointer) updateLook(e); });
        pad.addEventListener('pointerup', endLook);
        pad.addEventListener('pointercancel', endLook);
    }

    document.addEventListener('keydown', (e) => {
        if (!labyrinthSection.classList.contains('active')) return;
        if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.f = true;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.b = true;
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.l = true;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.r = true;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.down = true;

        if (e.code === 'Space') {
            if (flyMode) keys.jump = true;
            else if (canJump) {
                velocity.y = 9.5;
                canJump = false;
            }
        }

        if (e.code === 'KeyV') {
            flyMode = !flyMode;
            velocity.y = 0;
        }
    });

    document.addEventListener('keyup', (e) => {
        if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.f = false;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.b = false;
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.l = false;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.r = false;
        if (e.code === 'Space') keys.jump = false;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.down = false;
    });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Bucle de animación del universo 3D
    const clock = new THREE.Clock();
    const tmpMat = new THREE.Matrix4();
    const tmpPos = new THREE.Vector3();
    const tmpScale = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();

    function animate() {
        requestAnimationFrame(animate);
        if (!labyrinthSection.classList.contains('active')) return;

        const delta = Math.min(clock.getDelta(), 0.08);

        // 1. Animar escalones y gráficos PNG centrados de cada baranda
        escalators.forEach(esc => {
            const { config, steps, animatedMeshes } = esc;

            // Peldaños de la letra: cada uno pasa al escalón siguiente (sube o baja)
            steps.phase += (delta / steps.stepTime) * config.direction;
            const { stepPts, treads, treadGlows } = steps;
            const n = stepPts.length;
            const shift = Math.floor(steps.phase), frac = steps.phase - shift;
            for (let j = 0; j < n; j++) {
                const k = ((j + shift) % n + n) % n;
                const a = stepPts[k], b = stepPts[(k + 1) % n];
                const hidden = k === n - 1;
                tmpPos.set(0, a.y + (b.y - a.y) * frac + 0.05, a.z + (b.z - a.z) * frac);
                tmpScale.set(hidden ? 1e-4 : 1, hidden ? 1e-4 : 1, hidden ? 1e-4 : a.len);
                tmpMat.compose(tmpPos, tmpQuat, tmpScale);
                treads.setMatrixAt(j, tmpMat);
                tmpPos.z -= a.len / 2;
                tmpPos.y += 0.03;
                tmpScale.set(hidden ? 1e-4 : 1, hidden ? 1e-4 : 1, hidden ? 1e-4 : 1);
                tmpMat.compose(tmpPos, tmpQuat, tmpScale);
                treadGlows.setMatrixAt(j, tmpMat);
            }
            treads.instanceMatrix.needsUpdate = true;
            treadGlows.instanceMatrix.needsUpdate = true;

            // Deslizamiento continuo de las imágenes junto con la cinta
            const beltShift = config.speed * delta * config.direction;
            animatedMeshes.forEach(item => {
                const off = item.textures[0].offset.x - item.face * beltShift / item.tileW;
                const wrapped = ((off % 1) + 1) % 1;
                item.textures.forEach(t => { t.offset.x = wrapped; });
            });
        });

        // Luces flotantes: se mecen y titilan apenas
        const time = clock.elapsedTime;
        floatingLights.forEach(fl => {
            const k = time * fl.speed + fl.phase;
            fl.sprite.position.set(
                fl.base.x + Math.sin(k * 0.7) * fl.amp,
                fl.base.y + Math.sin(k) * fl.amp,
                fl.base.z + Math.cos(k * 0.5) * fl.amp
            );
            fl.sprite.material.opacity = fl.baseOpacity * (0.8 + 0.2 * Math.sin(k * 3.1));
            if (fl.light) fl.light.position.copy(fl.sprite.position);
        });

        // Vista con el círculo táctil (celular)
        if (lookInput.x || lookInput.y) {
            lookEuler.setFromQuaternion(camera.quaternion);
            // respuesta suave: poco movimiento cerca del centro, más hacia el borde
            const curve = (v) => Math.sign(v) * v * v;
            lookEuler.y -= curve(lookInput.x) * LOOK_SPEED * delta;
            lookEuler.x -= curve(lookInput.y) * LOOK_SPEED * 0.7 * delta;
            lookEuler.x = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, lookEuler.x));
            camera.quaternion.setFromEuler(lookEuler);
        }

        // 2. Movimiento con WASD (funciona siempre dentro de la Sección 2)
        velocity.x -= velocity.x * 10.0 * delta;
        velocity.z -= velocity.z * 10.0 * delta;

        direction.z = Number(keys.f) - Number(keys.b);
        direction.x = Number(keys.r) - Number(keys.l);
        direction.normalize();

        const speed = flyMode ? 65.0 : 52.0;
        if (keys.f || keys.b) velocity.z -= direction.z * speed * delta;
        if (keys.l || keys.r) velocity.x -= direction.x * speed * delta;

        controls.moveRight(-velocity.x * delta);
        controls.moveForward(-velocity.z * delta);

        if (flyMode) {
            velocity.y -= velocity.y * 10.0 * delta;
            const dy = Number(keys.jump) - Number(keys.down);
            if (keys.jump || keys.down) velocity.y += dy * speed * delta;
            camera.position.y += velocity.y * delta;
            if (camera.position.y < EYE_HEIGHT) camera.position.y = EYE_HEIGHT;
        } else {
            const { groundY, transport } = evaluateFloorAndEscalators(camera.position, delta);
            camera.position.add(transport);
            velocity.y -= 24.0 * delta;
            camera.position.y += velocity.y * delta;

            if (camera.position.y <= groundY + EYE_HEIGHT) {
                camera.position.y = groundY + EYE_HEIGHT;
                velocity.y = 0;
                canJump = true;
            }
        }


        altitudeIndicator.textContent = `ALTURA: ${Math.max(0, camera.position.y - EYE_HEIGHT).toFixed(1)}m`;

        renderer.render(scene, camera);
    }

    animate();
}
