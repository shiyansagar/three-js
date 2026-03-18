/**
 * main.js — 3D Office Hero Section
 * Three.js + GSAP ScrollTrigger
 *
 * Scene: office_scene.glb
 * Desks: desk_01 … desk_05 (Empty parents)
 * Cameras: "camera 1" (overview) → "camera 2" (monitor close-up)
 * Monitor screen mesh: "computer.009"
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';

import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

// ═══════════════════════════════════════════════
// DOM REFS
// ═══════════════════════════════════════════════
const loadingScreen = document.getElementById('loading-screen');
const loaderBarFill = document.getElementById('loaderBarFill');
const loaderPercent = document.getElementById('loaderPercent');
const canvas = document.getElementById('three-canvas');
const monitorOverlay = document.getElementById('monitor-overlay');
const scrollHint = document.getElementById('scroll-hint');

// ═══════════════════════════════════════════════
// RENDERER
// ═══════════════════════════════════════════════// ─── RENDERER ───
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

// Cinematic Lighting & Tone Mapping Config
renderer.physicallyCorrectLights = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

// ═══════════════════════════════════════════════
// SCENE
// ═══════════════════════════════════════════════
const scene = new THREE.Scene();
scene.background = new THREE.Color('#3A5A43');

// ─── Environment & HDRI Lighting ───
new HDRLoader()
  .setPath('/')
  .load('studio.hdr', (texture) => {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = texture; // Apply specifically to environment only
  });
// ═══════════════════════════════════════════════
// CAMERA & PARALLAX RIG
// ═══════════════════════════════════════════════
const cameraRig = new THREE.Group();
let camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.01, 1000);
camera.position.set(0, 10, 20);
camera.lookAt(0, 0, 0);
cameraRig.add(camera);
scene.add(cameraRig);

// Parallax state multiplier
const parallaxState = { weight: 1 };
let mouseX = 0;
let mouseY = 0;

window.addEventListener('mousemove', (e) => {
  mouseX = (e.clientX - window.innerWidth / 2);
  mouseY = (e.clientY - window.innerHeight / 2);
});

// ─── POST PROCESSING (EffectComposer & Bloom & Grain) ───
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera); // Camera object will be replaced later
composer.addPass(renderPass);

// OutputPass handles sRGB and ToneMapping properly for EffectComposer
const outputPass = new OutputPass();
composer.addPass(outputPass);

// Camera animation proxy (position + target lerped by GSAP)
const cameraProxy = {
  posX: 0, posY: 0, posZ: 0,
  tarX: 0, tarY: 0, tarZ: 0,
  progress: 0,
};

let cam1 = null; // overview camera from GLB
let cam2 = null; // monitor camera from GLB

// ═══════════════════════════════════════════════
// LIGHTING
// ═══════════════════════════════════════════════

// Ambient — very subtle so directional shadows are strong and visible
const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
scene.add(ambientLight);

// Hemisphere Light for soft environmental bounce (sky: white, ground: dark green)
const hemiLight = new THREE.HemisphereLight('#ffffff', '#3A5A43', 0.8);
scene.add(hemiLight);

// The main shadow-casting light (simulating your Spotlight/Directional)
const mainLight = new THREE.DirectionalLight(0xffffff, 1.8); // Intensity
mainLight.position.set(-10, 15, 10); // Match your Blender angle
mainLight.castShadow = true;

// High-quality shadow settings
mainLight.shadow.mapSize.width = 2048;
mainLight.shadow.mapSize.height = 2048;
mainLight.shadow.camera.near = 0.5;
mainLight.shadow.camera.far = 50;
// Expand the shadow camera bounds so it covers all the desks
mainLight.shadow.camera.left = -30;
mainLight.shadow.camera.right = 30;
mainLight.shadow.camera.top = 30;
mainLight.shadow.camera.bottom = -30;
mainLight.shadow.bias = -0.0005; // Prevents weird striping on the models
mainLight.shadow.normalBias = 0.05;
mainLight.shadow.radius = 4; // Softens the edges of cast shadows

scene.add(mainLight);
scene.add(mainLight.target);

// Floor — Shadow Catcher Plane
const floorGeo = new THREE.PlaneGeometry(200, 200);
const floorMat = new THREE.MeshStandardMaterial({
  color: '#3A5A43',
  roughness: 1,
  metalness: 0
});
const floorPlane = new THREE.Mesh(floorGeo, floorMat);
floorPlane.rotation.x = -Math.PI / 2;
floorPlane.position.y = 0;
floorPlane.receiveShadow = true;
scene.add(floorPlane);

// ═══════════════════════════════════════════════
// GLB LOADER
// ═══════════════════════════════════════════════
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

// Desk groups found in scene
const deskGroups = [];
// Raycasting targets (all meshes inside desks)
const raycastMeshes = [];
// Current hovered desk
let hoveredDesk = null;

// ─── Animate progress bar ───
function setProgress(pct) {
  if (loaderBarFill) loaderBarFill.style.width = `${pct}%`;
  if (loaderPercent) loaderPercent.textContent = `${Math.round(pct)}%`;
}

let fakeProgressTimer = null;
let fakeProgress = 0;

function startFakeProgress() {
  fakeProgressTimer = setInterval(() => {
    if (fakeProgress < 85) {
      fakeProgress += (Math.random() * 4);
      setProgress(Math.min(fakeProgress, 85));
    }
  }, 120);
}

function stopFakeProgress(onDone) {
  clearInterval(fakeProgressTimer);
  // Rush to 100
  const id = setInterval(() => {
    fakeProgress += 5;
    setProgress(Math.min(fakeProgress, 100));
    if (fakeProgress >= 100) {
      clearInterval(id);
      setTimeout(onDone, 400);
    }
  }, 40);
}

startFakeProgress();

gltfLoader.load(
  '/monitor.glb',
  (gltf) => {
    stopFakeProgress(() => {
      onGLBLoaded(gltf);
    });
  },
  (xhr) => {
    if (xhr.lengthComputable) {
      const pct = (xhr.loaded / xhr.total) * 85;
      fakeProgress = Math.max(fakeProgress, pct);
      setProgress(fakeProgress);
    }
  },
  (err) => {
    console.error('GLB load error:', err);
    setProgress(100);
    setTimeout(() => hideLoader(), 600);
  }
);

// ═══════════════════════════════════════════════
// ON GLB LOADED
// ═══════════════════════════════════════════════
function onGLBLoaded(gltf) {
  const root = gltf.scene;

  // ─── Setup Shadows and Material Properties ───
  root.traverse((child) => {
    if (child.isMesh && child.material) {
      child.castShadow = true;
      child.receiveShadow = true;

      // Prevent pure white materials from blowing out
      if (child.material.color && child.material.color.r > 0.9 && child.material.color.g > 0.9 && child.material.color.b > 0.9) {
        child.material.color.set('#d0d0d0');
      }

      child.material.roughness = 0.7; // Soft matte plastic finish
    }
  });

  scene.add(root);

  // ─── Extract Cameras from GLTF ───
  let rawCam1 = null, rawCam2 = null;

  // Attempt strict name lookup requested by user:
  gltf.cameras.forEach(c => {
    if (c.name === 'cam_start' || c.name.toLowerCase().includes('start')) rawCam1 = c;
    if (c.name === 'cam_monitor' || c.name.toLowerCase().includes('monitor')) rawCam2 = c;
  });

  // Fallback: If not named properly but we have 2 cameras, guess based on frustum (Camera and Camera 1)
  if (!rawCam1 || !rawCam2) {
    if (gltf.cameras && gltf.cameras.length >= 2) {
      if (gltf.cameras[0].top > gltf.cameras[1].top) {
        rawCam1 = gltf.cameras[0];
        rawCam2 = gltf.cameras[1];
      } else {
        rawCam1 = gltf.cameras[1];
        rawCam2 = gltf.cameras[0];
      }
    } else {
      console.warn("Could not find expected cameras. Using fallbacks.");
      rawCam1 = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.01, 1000);
      rawCam1.position.set(0, 5, 10);
      rawCam1.lookAt(0, 0, 0);
      rawCam2 = rawCam1.clone();
    }
  }

  function getCameraState(cam) {
    cam.updateWorldMatrix(true, false);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    cam.matrixWorld.decompose(pos, quat, new THREE.Vector3());
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(quat);
    const target = pos.clone().add(fwd);
    const frustumHeight = cam.top !== undefined ? cam.top * 2 : 14;
    return { position: pos, target: target, frustumHeight: frustumHeight, quat: quat };
  }

  cam1 = getCameraState(rawCam1);
  cam2 = getCameraState(rawCam2);

  // ─── Set up main camera ───
  camera = rawCam1.clone();
  if (camera.parent) camera.removeFromParent();

  camera.near = 0.01;
  camera.far = 1000;
  camera.position.copy(cam1.position);
  camera.quaternion.copy(cam1.quat);

  camera.userData.baseFrustumHeight = cam1.frustumHeight;

  const aspect = window.innerWidth / window.innerHeight;
  if (camera.isOrthographicCamera) {
    camera.left = -cam1.frustumHeight * aspect / 2;
    camera.right = cam1.frustumHeight * aspect / 2;
    camera.top = cam1.frustumHeight / 2;
    camera.bottom = -cam1.frustumHeight / 2;
  }
  // Re-assign RenderPass camera since we swapped the global camera object
  renderPass.camera = camera;
  cameraProxy.posX = camera.position.x;
  cameraProxy.posY = camera.position.y;
  cameraProxy.posZ = camera.position.z;

  // Immediately lock the camera to look at the monitor so it is mathematically perfectly centered
  // even in the wide overview angle.
  camera.lookAt(cam2.target);

  cameraProxy.tarX = cam2.target.x;
  cameraProxy.tarY = cam2.target.y;
  cameraProxy.tarZ = cam2.target.z;

  // ─── Parse desk groups ───
  root.traverse((node) => {
    if (node.name && node.name.toLowerCase().startsWith('desk_')) {
      deskGroups.push(node);
    }
  });

  // If no named desks found, fall back to heuristic: objects with children
  if (deskGroups.length === 0) {
    root.children.forEach((child) => {
      if (child.children.length > 2) {
        deskGroups.push(child);
      }
    });
  }

  // ─── Init desk float data ───
  deskGroups.forEach((desk, i) => {
    desk.userData.baseY = desk.position.y;
    desk.userData.floatPhase = i * 0.72;
    desk.userData.floatAmp = 0.035 + i * 0.004;
    desk.userData.floatSpeed = 0.7 + i * 0.08;
    desk.userData.baseRotZ = desk.rotation.z;
    desk.userData.isHovered = false;

    // Tag meshes inside the desk for raycaster fallback
    desk.traverse((child) => {
      if (child.isMesh) {
        child.userData.deskGroup = desk;
        // Enable shadow receiving on all meshes
        child.receiveShadow = true;
        child.castShadow = true;
        raycastMeshes.push(child); // Add to raycast targets
      }
    });
  });

  // ─── Hide loading, show scene ───
  hideLoader();
  setupScrollAnimation();
  setupRaycasting();
  startRenderLoop();
}

// ═══════════════════════════════════════════════
// HIDE LOADER
// ═══════════════════════════════════════════════
function hideLoader() {
  gsap.to(loadingScreen, {
    opacity: 0,
    duration: 0.8,
    ease: 'power2.out',
    onComplete: () => {
      loadingScreen.classList.add('hidden');
    }
  });
}

// ═══════════════════════════════════════════════
// SCROLL ANIMATION
// ═══════════════════════════════════════════════
function setupScrollAnimation() {
  const scrollContainer = document.querySelector('.scroll-container');
  const monitorOverlay = document.getElementById('monitor-overlay');
  const scrollHint = document.getElementById('scroll-hint');
  const heroContent = document.querySelector('.hero-content h1');
  const heroSub = document.querySelector('.hero-content .subtitle');

  // Fade in hero text natively
  gsap.to(heroContent, { opacity: 1, y: 0, duration: 1.5, delay: 0.5, ease: 'power3.out' });
  gsap.to(heroSub, { opacity: 1, y: 0, duration: 1.5, delay: 0.8, ease: 'power3.out' });

  // Target positions
  const endPos = cam2.position;
  const endTarget = cam2.target;
  const endFrustum = cam2.frustumHeight;

  const startPos = cam1.position;
  // By making the start target identical to the end target (the monitor),
  // the camera will be perfectly anchored on the monitor at all times during flight.
  const startTarget = endTarget.clone();
  const startFrustum = cam1.frustumHeight;

  // Set initial camera target explicitly to ensure clean starting state
  camera.lookAt(startTarget);

  // We use a timeline to separately tween position, lookAt target, and frustum
  // so the camera smoothly tracks the monitor as it moves.
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: scrollContainer,
      start: 'top top',
      end: 'bottom-=100vh bottom',
      scrub: 1.5,
      onUpdate: (self) => {
        const p = self.progress;
        if (p > 0.005) scrollHint.classList.add('hidden');
        else scrollHint.classList.remove('hidden');

        // Lock raycasting when scrolling down into the scene
        window.isScrolling = p > 0.01;

        if (window.isScrolling && hoveredDesk) {
          gsap.to(hoveredDesk.position, { y: hoveredDesk.userData.baseY, duration: 0.6, ease: 'power3.out', overwrite: 'auto' });
          gsap.to(hoveredDesk.rotation, { z: hoveredDesk.userData.baseRotZ, duration: 0.5, ease: 'power2.out', overwrite: 'auto' });
          document.body.style.cursor = 'default';
          hoveredDesk = null;
        }

        const isMonitorVisible = p > 0.96;

        // Only fire the staggers once per visibility crossing
        if (isMonitorVisible && !window.monitorUIRevealed) {
          window.monitorUIRevealed = true;
          gsap.to(monitorOverlay.querySelectorAll('.win-icon'), {
            opacity: 1,
            y: 0,
            duration: 0.5,
            stagger: 0.1,
            ease: 'back.out(1.2)',
            overwrite: 'auto'
          });
          monitorOverlay.style.pointerEvents = 'auto';
        } else if (!isMonitorVisible && window.monitorUIRevealed) {
          window.monitorUIRevealed = false;
          gsap.to(monitorOverlay.querySelectorAll('.win-icon'), {
            opacity: 0,
            y: 0, // Keep in place
            duration: 0.5,
            stagger: 0.03,
            ease: 'power2.out',
            overwrite: 'auto'
          });
          monitorOverlay.style.pointerEvents = 'none';
        }
      }
    }
  });

  // Track the target coordinate dynamically
  const proxyTarget = startTarget.clone();

  // 1. Move position smoothly
  tl.to(camera.position, {
    x: endPos.x,
    y: endPos.y,
    z: endPos.z,
    ease: "power2.inOut"
  }, 0);

  // Fade out parallax weight
  tl.to(parallaxState, {
    weight: 0,
    ease: "power2.inOut"
  }, 0);

  // 2. Track monitor faster/smoother to remain centered
  tl.to(proxyTarget, {
    x: endTarget.x,
    y: endTarget.y,
    z: endTarget.z,
    ease: "power2.inOut",
    onUpdate: () => {
      camera.lookAt(proxyTarget);
    }
  }, 0);

  // 3. Zoom Frustum
  tl.to(camera.userData, {
    baseFrustumHeight: endFrustum,
    ease: "power2.inOut",
    onUpdate: () => {
      const currentFrustum = camera.userData.baseFrustumHeight;
      const aspect = window.innerWidth / window.innerHeight;
      camera.left = -currentFrustum * aspect / 2;
      camera.right = currentFrustum * aspect / 2;
      camera.top = currentFrustum / 2;
      camera.bottom = -currentFrustum / 2;
      camera.updateProjectionMatrix();
    }
  }, 0);
}

// ═══════════════════════════════════════════════
// RAYCASTING — desk hover (Event Driven)
// ═══════════════════════════════════════════════
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

function setupRaycasting() {
  window.addEventListener('mousemove', (e) => {
    // Completely disable hover interactions once scrolled past the top
    if (window.isScrolling) return;

    // 1. Standardize mouse coordinates
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

    // 2. RUN RAYCASTING HERE, NOT IN THE RENDER LOOP
    if (raycastMeshes.length === 0) return;

    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(raycastMeshes, false);

    // Get the wrapper group associated with the hitbox
    const newHovered = hits.length > 0 ? hits[0].object.userData.deskGroup : null;

    if (newHovered !== hoveredDesk) {

      // -- UN-HOVER PREVIOUS --
      if (hoveredDesk) {
        // OVERWRITE: 'auto' is the secret sauce to stop GSAP jittering
        gsap.to(hoveredDesk.position, {
          y: hoveredDesk.userData.baseY,
          duration: 0.6,
          ease: 'power3.out',
          overwrite: 'auto'
        });
        gsap.to(hoveredDesk.rotation, {
          z: hoveredDesk.userData.baseRotZ,
          duration: 0.5,
          ease: 'power2.out',
          overwrite: 'auto'
        });
        document.body.style.cursor = 'default';
      }

      // -- HOVER NEW --
      if (newHovered) {
        const liftY = newHovered.userData.baseY + 0.3; // Lift amount
        // Alternate tilts based on desk index
        const tiltDir = (deskGroups.indexOf(newHovered) % 2 === 0) ? 0.06 : -0.06;

        gsap.to(newHovered.position, {
          y: liftY,
          duration: 0.5,
          ease: 'back.out(1.5)', // Gives a premium, slight "snap" at the top
          overwrite: 'auto'
        });
        gsap.to(newHovered.rotation, {
          z: newHovered.userData.baseRotZ + tiltDir,
          duration: 0.6,
          ease: 'power3.out',
          overwrite: 'auto'
        });
        document.body.style.cursor = 'pointer';
      }

      hoveredDesk = newHovered;
    }
  });
}

// ═══════════════════════════════════════════════
// RENDER LOOP
// ═══════════════════════════════════════════════
const timer = new THREE.Timer();

function startRenderLoop() {
  renderer.setAnimationLoop(() => {
    timer.update();
    const t = timer.getElapsed();

    // ─── Mouse Parallax Effect onto Camera Rig ───
    const targetX = mouseX * 0.001;
    const targetY = mouseY * 0.001;
    cameraRig.position.x += (targetX - cameraRig.position.x) * 0.05 * parallaxState.weight;
    cameraRig.position.y += (-targetY - cameraRig.position.y) * 0.05 * parallaxState.weight;

    // ─── Render ───
    composer.render();
  });
}

// ═══════════════════════════════════════════════
// RESIZE
// ═══════════════════════════════════════════════
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;

  renderer.setSize(w, h);
  composer.setSize(w, h);

  if (camera.isOrthographicCamera) {
    const frustumHeight = camera.userData.baseFrustumHeight || 100;
    camera.left = -frustumHeight * aspect / 2;
    camera.right = frustumHeight * aspect / 2;
    camera.top = frustumHeight / 2;
    camera.bottom = -frustumHeight / 2;
    camera.updateProjectionMatrix();
  } else if (camera.isPerspectiveCamera) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  ScrollTrigger.refresh();
});
