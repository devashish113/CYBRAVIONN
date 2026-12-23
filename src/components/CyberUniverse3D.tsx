import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

interface CyberUniverse3DProps {
  currentView?: string;
  isDarkMode?: boolean;
}

/* ─────── Fading Horizon Grid — ShaderMaterial ─────── */
function createFadingGrid(isDarkMode: boolean): THREE.Mesh {
  const gridSize = 80;
  const gridDivisions = 60;
  const lineColor = isDarkMode
    ? new THREE.Color(0x2563eb)
    : new THREE.Color(0x1d4ed8);

  const vertexShader = `
    varying vec3 vWorldPos;
    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `;

  const fragmentShader = `
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform float uGridSize;
    uniform float uDivisions;
    varying vec3 vWorldPos;

    void main() {
      float cellSize = uGridSize / uDivisions;
      vec2 grid = abs(fract(vWorldPos.xz / cellSize - 0.5) - 0.5) / fwidth(vWorldPos.xz / cellSize);
      float line = min(grid.x, grid.y);
      float lineAlpha = 1.0 - min(line, 1.0);

      // Distance-based fade
      float dist = length(vWorldPos.xz);
      float fade = 1.0 - smoothstep(8.0, 38.0, dist);

      // Center glow
      float centerGlow = exp(-dist * 0.06) * 0.3;

      float alpha = lineAlpha * fade * uOpacity + centerGlow * fade * uOpacity * 0.5;
      gl_FragColor = vec4(uColor, alpha);
    }
  `;

  const gridMaterial = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uColor: { value: lineColor },
      uOpacity: { value: isDarkMode ? 0.15 : 0.20 },
      uGridSize: { value: gridSize },
      uDivisions: { value: gridDivisions },
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: isDarkMode ? THREE.AdditiveBlending : THREE.NormalBlending,
  });

  const gridGeometry = new THREE.PlaneGeometry(gridSize, gridSize, 1, 1);
  gridGeometry.rotateX(-Math.PI / 2);
  const gridMesh = new THREE.Mesh(gridGeometry, gridMaterial);
  gridMesh.position.set(0, -6.8, 0);
  return gridMesh;
}

/* ─────── Atmospheric Haze Plane ─────── */
function createAtmosphereHaze(isDarkMode: boolean): THREE.Mesh {
  const hazeVS = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const hazeFS = `
    uniform float uTime;
    uniform float uScrollProgress;
    uniform float uDarkMode;
    varying vec2 vUv;

    void main() {
      vec2 center = vec2(0.5, 0.45);
      float dist = length(vUv - center);

      // Scroll-driven hue shift between cyber blue and warm amber/orange
      float hueShift = sin(uScrollProgress * 3.14159) * 0.15;

      vec3 colorA = uDarkMode > 0.5
        ? vec3(0.01, 0.05, 0.20 + hueShift * 0.1) // Deep cyber sapphire
        : vec3(0.02, 0.06, 0.18);
      vec3 colorB = uDarkMode > 0.5
        ? vec3(0.002, 0.015, 0.06) // Deep obsidian space
        : vec3(0.01, 0.03, 0.10);

      float radial = 1.0 - smoothstep(0.0, 0.75, dist);
      vec3 color = mix(colorB, colorA, radial);

      // Subtle pulsing
      float pulse = sin(uTime * 0.5) * 0.008 + 1.0;

      float alpha = radial * radial * (uDarkMode > 0.5 ? 0.04 : 0.015) * pulse;
      gl_FragColor = vec4(color, alpha);
    }
  `;

  const hazeMat = new THREE.ShaderMaterial({
    vertexShader: hazeVS,
    fragmentShader: hazeFS,
    uniforms: {
      uTime: { value: 0 },
      uScrollProgress: { value: 0 },
      uDarkMode: { value: isDarkMode ? 1.0 : 0.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const hazeGeo = new THREE.PlaneGeometry(55, 38, 1, 1);
  const hazeMesh = new THREE.Mesh(hazeGeo, hazeMat);
  hazeMesh.position.set(0, 0, -22);
  return hazeMesh;
}

/* ─────────────────── Device Capability Profiler ─────────────────── */
type DeviceTier = 'low-end-mobile' | 'mobile' | 'tablet' | 'desktop' | 'high-end-desktop';

interface DeviceProfile {
  tier: DeviceTier;
  initialDpr: number;
  maxDpr: number;
  initialQualityLevel: number;
  useBloom: boolean;
  antialias: boolean;
  particleCount: number;
  nodeCount: number;
}

function getDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined') {
    return {
      tier: 'desktop',
      initialDpr: 1.0,
      maxDpr: 1.5,
      initialQualityLevel: 3,
      useBloom: true,
      antialias: false,
      particleCount: 150,
      nodeCount: 180,
    };
  }

  const isMobileUA =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  const isTabletUA = /iPad|tablet/i.test(navigator.userAgent) || (isMobileUA && window.innerWidth >= 768);
  const width = window.innerWidth;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 4;
  const nativeDPR = window.devicePixelRatio || 1;

  // 1. Low-End Mobile (<= 480px, <= 4 cores, or <= 3GB RAM) -> Strict 1.0 DPR & Minimal overhead
  if (isMobileUA && (cores <= 4 || memory <= 3 || width < 480)) {
    return {
      tier: 'low-end-mobile',
      initialDpr: 1.0,
      maxDpr: 1.0,
      initialQualityLevel: 1,
      useBloom: false,
      antialias: false,
      particleCount: 85,
      nodeCount: 120,
    };
  }

  // 2. Normal Mobile (480px - 767px) -> 1.0–1.25 DPR
  if (isMobileUA && !isTabletUA && width < 768) {
    return {
      tier: 'mobile',
      initialDpr: Math.min(nativeDPR, 1.25),
      maxDpr: 1.25,
      initialQualityLevel: 2,
      useBloom: false,
      antialias: false,
      particleCount: 130,
      nodeCount: 160,
    };
  }

  // 3. Tablet (768px - 1023px) -> 1.25–1.5 DPR
  if (isTabletUA || (width >= 768 && width < 1024)) {
    return {
      tier: 'tablet',
      initialDpr: Math.min(nativeDPR, 1.35),
      maxDpr: 1.5,
      initialQualityLevel: 3,
      useBloom: true,
      antialias: true,
      particleCount: 160,
      nodeCount: 180,
    };
  }

  // 4. High-End Desktop (>= 1600px, >= 8 cores, >= 8GB RAM) -> Up to 2.0 DPR
  if (width >= 1600 && cores >= 8 && memory >= 8) {
    return {
      tier: 'high-end-desktop',
      initialDpr: Math.min(nativeDPR, 2.0),
      maxDpr: 2.0,
      initialQualityLevel: 4,
      useBloom: true,
      antialias: true,
      particleCount: 250,
      nodeCount: 260,
    };
  }

  // 5. Standard Desktop (1024px - 1599px) -> 1.5 DPR
  return {
    tier: 'desktop',
    initialDpr: Math.min(nativeDPR, 1.5),
    maxDpr: 1.5,
    initialQualityLevel: 3,
    useBloom: true,
    antialias: true,
    particleCount: 200,
    nodeCount: 220,
  };
}

export const CyberUniverse3D: React.FC<CyberUniverse3DProps> = ({ currentView = 'home', isDarkMode = true }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Detect initial device profile
    const profile = getDeviceProfile();
    let currentActiveDpr = profile.initialDpr;
    let useActiveBloom = profile.useBloom;
    let currentQualityLevel = profile.initialQualityLevel;
    const nativeDPR = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;

    // =====================================================================
    // 1. SCENE, CAMERA, RENDERER + ADAPTIVE BLOOM POST-PROCESSING
    // =====================================================================
    const scene = new THREE.Scene();
    scene.fog = isDarkMode
      ? new THREE.FogExp2(0x02050e, 0.012)
      : new THREE.FogExp2(0xf1f5f9, 0.010);

    const camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.set(0, 0.2, 9.2);

    const isLowEnd = profile.tier === 'low-end-mobile' || profile.tier === 'mobile';
    const isHighEnd = profile.tier === 'desktop' || profile.tier === 'high-end-desktop';

    const renderer = new THREE.WebGLRenderer({
      antialias: profile.antialias,
      alpha: true,
      powerPreference: isHighEnd ? 'high-performance' : 'default',
      precision: isLowEnd ? 'mediump' : 'highp',
    });
    renderer.setPixelRatio(currentActiveDpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDarkMode ? 0.95 : 1.05;
    container.appendChild(renderer.domElement);

    // Adaptive Bloom post-processing pipeline
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        window.innerWidth * (isHighEnd ? 1 : 0.5),
        window.innerHeight * (isHighEnd ? 1 : 0.5)
      ),
      isDarkMode ? (isHighEnd ? 0.20 : 0.14) : (isHighEnd ? 0.12 : 0.08),
      0.5,
      0.72
    );
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    // Dynamic Quality Controller (Adjusts DPR & Post-Processing smoothly)
    const setQualityLevel = (newLevel: number) => {
      newLevel = Math.max(1, Math.min(4, newLevel));
      if (newLevel === currentQualityLevel) return;
      currentQualityLevel = newLevel;

      let targetDpr = 1.0;
      let targetBloom = false;

      switch (currentQualityLevel) {
        case 4: // Ultra Quality (High-end Desktop) -> Up to 2.0 DPR, Full Bloom
          targetDpr = Math.min(nativeDPR, 2.0);
          targetBloom = true;
          bloomPass.strength = isDarkMode ? 0.20 : 0.12;
          break;
        case 3: // Normal Quality (Desktop / Tablet) -> 1.25–1.5 DPR, Balanced Bloom
          targetDpr = Math.min(nativeDPR, isLowEnd ? 1.25 : 1.5);
          targetBloom = true;
          bloomPass.strength = isDarkMode ? 0.14 : 0.08;
          break;
        case 2: // Reduced Quality (Normal Mobile / Low-spec) -> 1.0–1.15 DPR, Bloom Bypassed
          targetDpr = Math.min(nativeDPR, 1.15);
          targetBloom = false;
          break;
        case 1: // Fallback Mode -> Strict 1.0 DPR, Zero Post-Processing Overhead
        default:
          targetDpr = 1.0;
          targetBloom = false;
          break;
      }

      currentActiveDpr = targetDpr;
      useActiveBloom = targetBloom;
      renderer.setPixelRatio(currentActiveDpr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (useActiveBloom) {
        composer.setSize(window.innerWidth, window.innerHeight);
      }
    };

    // =====================================================================
    // 2. LIGHTING SYSTEM (Refined Sapphire Blue + Subtle Cyber Accents)
    // =====================================================================
    const ambientLight = new THREE.AmbientLight(
      isDarkMode ? 0x0c1e36 : 0xd6e0eb,
      isDarkMode ? 0.70 : 1.2
    );
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(
      isDarkMode ? 0x3b82f6 : 0x1d4ed8,
      isDarkMode ? 1.2 : 1.5
    );
    dirLight1.position.set(8, 10, 7);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(
      isDarkMode ? 0x1d4ed8 : 0x4338ca,
      isDarkMode ? 0.8 : 1.1
    );
    dirLight2.position.set(-8, -6, 5);
    scene.add(dirLight2);

    const rimLight = new THREE.PointLight(
      isDarkMode ? 0x1e40af : 0x2563eb,
      isDarkMode ? 0.6 : 0.8,
      45
    );
    rimLight.position.set(0, -6, -8);
    scene.add(rimLight);

    // Color Palette: Deep Black, Royal/Sapphire Blue & Cyber Orange
    const cyan = isDarkMode ? new THREE.Color(0x60a5fa) : new THREE.Color(0x2563eb);
    const blue = isDarkMode ? new THREE.Color(0x2563eb) : new THREE.Color(0x1d4ed8);
    const orange = isDarkMode ? new THREE.Color(0xf97316) : new THREE.Color(0xea580c);

    const universeGroup = new THREE.Group();
    scene.add(universeGroup);

    // =====================================================================
    // LAYER 1: DEEP VOID — Fading Grid + Flow-Field Particles + Haze
    // =====================================================================
    const deepVoidGroup = new THREE.Group();
    deepVoidGroup.position.set(0, 0, -26);
    universeGroup.add(deepVoidGroup);

    // — Fading horizon grid (custom shader) —
    const fadingGrid = createFadingGrid(isDarkMode);
    fadingGrid.position.set(0, -6.8, 0);
    deepVoidGroup.add(fadingGrid);

    // — Animated flow-field particle system (Adaptive scale from device profile, GPU procedural) —
    const particleCount = profile.particleCount;
    const particleGeo = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);
    const particleColors = new Float32Array(particleCount * 3);
    const particleSizes = new Float32Array(particleCount);
    const particleOffsets = new Float32Array(particleCount);
    const particleFreqs = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      particlePositions[i * 3] = (Math.random() - 0.5) * 50;
      particlePositions[i * 3 + 1] = (Math.random() - 0.5) * 35;
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 22;

      particleOffsets[i] = Math.random() * 100.0;
      particleFreqs[i * 3] = 0.5 + Math.random() * 0.8;
      particleFreqs[i * 3 + 1] = 0.4 + Math.random() * 0.7;
      particleFreqs[i * 3 + 2] = 0.3 + Math.random() * 0.6;

      particleSizes[i] = 0.03 + Math.random() * 0.05;

      const isThreat = Math.random() > 0.92;
      const c = isThreat ? orange : Math.random() > 0.45 ? cyan : blue;
      particleColors[i * 3] = c.r;
      particleColors[i * 3 + 1] = c.g;
      particleColors[i * 3 + 2] = c.b;
    }

    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));
    particleGeo.setAttribute('size', new THREE.BufferAttribute(particleSizes, 1));
    particleGeo.setAttribute('aOffset', new THREE.BufferAttribute(particleOffsets, 1));
    particleGeo.setAttribute('aFreq', new THREE.BufferAttribute(particleFreqs, 3));

    const particleVS = `
      attribute float size;
      attribute float aOffset;
      attribute vec3 aFreq;
      uniform float uTime;
      varying vec3 vColor;
      varying float vDist;

      void main() {
        vColor = color;
        vec3 pos = position;
        float t = uTime * 0.4 + aOffset;
        pos.x += sin(t * aFreq.x + pos.y * 0.12) * 2.2;
        pos.y += cos(t * aFreq.y + pos.z * 0.15) * 1.8;
        pos.z += sin(t * aFreq.z + pos.x * 0.10) * 2.0;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        vDist = -mvPosition.z;
        gl_PointSize = size * (200.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;

    const particleFS = `
      varying vec3 vColor;
      varying float vDist;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = 1.0 - smoothstep(0.2, 0.5, d);
        float distFade = 1.0 - smoothstep(5.0, 35.0, vDist);
        gl_FragColor = vec4(vColor, soft * distFade * 0.75);
      }
    `;

    const particleMat = new THREE.ShaderMaterial({
      vertexShader: particleVS,
      fragmentShader: particleFS,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const flowParticles = new THREE.Points(particleGeo, particleMat);
    deepVoidGroup.add(flowParticles);

    // — Atmospheric haze plane (behind globe) —
    const hazeMesh = createAtmosphereHaze(isDarkMode);
    universeGroup.add(hazeMesh);

    // =====================================================================
    // LAYER 2: THE SIGNATURE 3D CYBER DEFENSE GLOBE
    // =====================================================================
    const globeGroup = new THREE.Group();
    const isHome = currentView === 'home';
    const isAI = currentView === 'ai';

    globeGroup.position.set(
      isHome ? 4.2 : isAI ? 3.6 : 4.4,
      isHome ? 0.20 : isAI ? 0.25 : -0.5,
      isHome ? 0.0 : isAI ? 0.0 : -2.0
    );
    globeGroup.scale.setScalar(isHome ? 1.0 : isAI ? 0.95 : 0.8);
    universeGroup.add(globeGroup);

    const globeRadius = 2.0;

    // 1. Outer Geodesic Wireframe Shield
    const icoGeo = new THREE.IcosahedronGeometry(globeRadius, isLowEnd ? 2 : 3);
    const wireMat = new THREE.MeshBasicMaterial({
      color: isDarkMode ? 0x3b82f6 : 0x1d4ed8,
      wireframe: true,
      transparent: true,
      opacity: isDarkMode ? 0.13 : 0.08,
    });
    const wireSphere = new THREE.Mesh(icoGeo, wireMat);
    globeGroup.add(wireSphere);

    // 2. Inner Hex Shield
    const innerGeo = new THREE.IcosahedronGeometry(globeRadius * 0.88, 2);
    const innerMat = new THREE.MeshBasicMaterial({
      color: isDarkMode ? 0x2563eb : 0x4f46e5,
      wireframe: true,
      transparent: true,
      opacity: isDarkMode ? 0.10 : 0.06,
    });
    const innerSphere = new THREE.Mesh(innerGeo, innerMat);
    globeGroup.add(innerSphere);

    // 3. Adaptive Solid Core
    const solidCoreGeo = new THREE.SphereGeometry(globeRadius * 0.82, isLowEnd ? 18 : 26, isLowEnd ? 18 : 26);
    const solidCoreMat = new THREE.MeshStandardMaterial({
      color: isDarkMode ? 0x02040a : 0x0284c7,
      roughness: isDarkMode ? 0.2 : 0.9,
      metalness: isDarkMode ? 0.95 : 0.1,
      transparent: true,
      opacity: isDarkMode ? 0.14 : 0.03,
      depthWrite: false,
    });
    const solidCore = new THREE.Mesh(solidCoreGeo, solidCoreMat);
    globeGroup.add(solidCore);

    // 3.5 Center Inner Cyber Shield (~35% globe diameter)
    const textureLoader = new THREE.TextureLoader();
    const shieldTex = textureLoader.load('/shield-cyber.webp');
    shieldTex.colorSpace = THREE.SRGBColorSpace;

    const shieldWidth = globeRadius * 0.72;
    const shieldHeight = globeRadius * 0.78;
    const shieldGeo = new THREE.PlaneGeometry(shieldWidth, shieldHeight);
    const shieldMat = new THREE.MeshBasicMaterial({
      map: shieldTex,
      transparent: true,
      opacity: isDarkMode ? 0.38 : 0.30,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: isDarkMode ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldMesh.onBeforeRender = (_renderer, _scene, cam) => {
      shieldMesh.quaternion.copy(cam.quaternion);
    };
    globeGroup.add(shieldMesh);

    // Center Core Light
    const coreGlowLight = new THREE.PointLight(
      isDarkMode ? 0x3b82f6 : 0x1d4ed8,
      isDarkMode ? 0.65 : 0.45,
      globeRadius * 2.2
    );
    globeGroup.add(coreGlowLight);

    // 4. Point cloud nodes on globe surface (Adaptive nodes)
    const nodeCount = profile.nodeCount;
    const nodePositions = new Float32Array(nodeCount * 3);
    const nodeColors = new Float32Array(nodeCount * 3);
    const globeNodeVectors: THREE.Vector3[] = [];

    for (let i = 0; i < nodeCount; i++) {
      const phi = Math.acos(-1 + (2 * i) / nodeCount);
      const theta = Math.sqrt(nodeCount * Math.PI) * phi;
      const r = globeRadius * (1 + (Math.random() - 0.5) * 0.03);
      const x = r * Math.cos(theta) * Math.sin(phi);
      const y = r * Math.sin(theta) * Math.sin(phi);
      const z = r * Math.cos(phi);

      nodePositions[i * 3] = x;
      nodePositions[i * 3 + 1] = y;
      nodePositions[i * 3 + 2] = z;

      if (i % 14 === 0) {
        globeNodeVectors.push(new THREE.Vector3(x, y, z));
      }

      const c = i % 15 === 0 ? orange : i % 2 === 0 ? cyan : blue;
      nodeColors[i * 3] = c.r;
      nodeColors[i * 3 + 1] = c.g;
      nodeColors[i * 3 + 2] = c.b;
    }

    const nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3));
    nodeGeo.setAttribute('color', new THREE.BufferAttribute(nodeColors, 3));
    const nodeMat = new THREE.PointsMaterial({
      size: 0.048,
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
    });
    const globeNodes = new THREE.Points(nodeGeo, nodeMat);
    globeGroup.add(globeNodes);

    // 5. Multi-Inclination Orbiting Satellites
    const satGroup = new THREE.Group();
    globeGroup.add(satGroup);
    const satelliteCount = isLowEnd ? 3 : isHighEnd ? 7 : 5;
    const satellites: THREE.Mesh[] = [];
    const satGeo = new THREE.OctahedronGeometry(0.08, 0);
    const blueSatMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.9,
    });
    const orangeSatMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xd97706,
      emissiveIntensity: 0.5,
    });

    for (let i = 0; i < satelliteCount; i++) {
      const isBlueSat = i % 2 === 0;
      const satMesh = new THREE.Mesh(satGeo, isBlueSat ? blueSatMat : orangeSatMat);
      satellites.push(satMesh);
      satGroup.add(satMesh);
    }

    // 6. Animated Data-Stream Trails (Bezier Arcs with flowing packets)
    interface DataStream {
      curve: THREE.QuadraticBezierCurve3;
      arcLine: THREE.Line;
      packets: { progress: number; speed: number; mesh: THREE.Mesh }[];
    }

    const dataStreams: DataStream[] = [];
    const maxDataStreams = isLowEnd ? 2 : isHighEnd ? 6 : 4;

    for (let i = 0; i < maxDataStreams && globeNodeVectors.length >= 2; i++) {
      const start = globeNodeVectors[i % globeNodeVectors.length];
      const end = globeNodeVectors[(i + 4) % globeNodeVectors.length];
      const mid = start.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(globeRadius * 1.4);

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const points = curve.getPoints(isLowEnd ? 18 : isHighEnd ? 40 : 28);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(points);
      const arcMat = new THREE.LineBasicMaterial({
        color: i % 3 === 0 ? 0xf97316 : 0x2563eb,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
      });
      const arcLine = new THREE.Line(arcGeo, arcMat);
      globeGroup.add(arcLine);

      const packets: DataStream['packets'] = [];
      const packetCountForArc = isLowEnd ? 1 : 2;
      const packetGeo = new THREE.SphereGeometry(0.035, 6, 6);
      for (let j = 0; j < packetCountForArc; j++) {
        const isOrange = i % 3 === 0;
        const packetMat = new THREE.MeshStandardMaterial({
          color: isOrange ? 0xf97316 : 0x3b82f6,
          emissive: isOrange ? 0xf97316 : 0x3b82f6,
          emissiveIntensity: 1.4,
          transparent: true,
          opacity: 0.65,
        });
        const packetMesh = new THREE.Mesh(packetGeo, packetMat);
        globeGroup.add(packetMesh);
        packets.push({
          progress: j / packetCountForArc,
          speed: 0.003 + Math.random() * 0.004,
          mesh: packetMesh,
        });
      }

      dataStreams.push({ curve, arcLine, packets });
    }

    // =====================================================================
    // LAYER 3: VOLUMETRIC GLOW AURA (radial gradient)
    // =====================================================================
    const glowVS = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const glowFS = `
      uniform float uTime;
      uniform float uDarkMode;
      varying vec2 vUv;

      void main() {
        vec2 center = vec2(0.5, 0.5);
        float dist = length(vUv - center) * 2.0;
        float glow = exp(-dist * dist * 3.2);

        vec3 blueCore = uDarkMode > 0.5 ? vec3(0.05, 0.45, 0.95) : vec3(0.01, 0.42, 0.88);
        vec3 blueMid  = uDarkMode > 0.5 ? vec3(0.04, 0.18, 0.70) : vec3(0.03, 0.14, 0.60);
        vec3 blueEdge = uDarkMode > 0.5 ? vec3(0.01, 0.06, 0.30) : vec3(0.01, 0.05, 0.20);

        vec3 color = mix(blueCore, blueMid, smoothstep(0.0, 0.50, dist));
        color = mix(color, blueEdge, smoothstep(0.45, 0.90, dist));

        float pulse = sin(uTime * 0.6) * 0.06 + 1.0;
        float alpha = glow * (uDarkMode > 0.5 ? 0.010 : 0.006) * pulse;

        if (alpha < 0.002) discard;
        gl_FragColor = vec4(color, alpha);
      }
    `;

    const glowMat = new THREE.ShaderMaterial({
      vertexShader: glowVS,
      fragmentShader: glowFS,
      uniforms: {
        uTime: { value: 0 },
        uDarkMode: { value: isDarkMode ? 1.0 : 0.0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: isDarkMode ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    const glowPlaneGeo = new THREE.PlaneGeometry(9, 9, 1, 1);
    const glowPlane = new THREE.Mesh(glowPlaneGeo, glowMat);
    glowPlane.onBeforeRender = (_renderer, _scene, cam) => {
      glowPlane.quaternion.copy(cam.quaternion);
    };
    globeGroup.add(glowPlane);

    // =====================================================================
    // SCROLL-DRIVEN 3D CAMERA & SPATIAL WAYPOINTS
    // =====================================================================
    const cameraWaypoints = [
      {
        scroll: 0.0,
        pos: new THREE.Vector3(0, 0.2, 9.2),
        look: new THREE.Vector3(0.0, 0, 0),
        globePos: new THREE.Vector3(3.8, 0.20, 0.0),
        globeScale: 1.05,
      },
      {
        scroll: 0.25,
        pos: new THREE.Vector3(1.8, -0.4, 6.5),
        look: new THREE.Vector3(0.6, 0, 0),
        globePos: new THREE.Vector3(4.2, -0.4, -1.8),
        globeScale: 0.95,
      },
      {
        scroll: 0.50,
        pos: new THREE.Vector3(-1.8, -0.4, 5.5),
        look: new THREE.Vector3(-0.6, -0.5, -2),
        globePos: new THREE.Vector3(-4.0, -0.6, -2.5),
        globeScale: 0.90,
      },
      {
        scroll: 0.75,
        pos: new THREE.Vector3(0, 2.5, 6.8),
        look: new THREE.Vector3(0, 1.0, -4.0),
        globePos: new THREE.Vector3(3.8, 1.4, -3.8),
        globeScale: 0.85,
      },
      {
        scroll: 1.0,
        pos: new THREE.Vector3(0, 0, 6.0),
        look: new THREE.Vector3(0, 0, 0),
        globePos: new THREE.Vector3(3.6, 0.1, -1.8),
        globeScale: 0.90,
      },
    ];

    let currentScrollProgress = 0;
    let targetScrollProgress = 0;

    let responsiveScale1 = 1.0;
    let responsiveOffset1X = 0;

    const updateResponsiveFactors = () => {
      const w = window.innerWidth;
      if (w < 640) {
        responsiveScale1 = 0.65;
        responsiveOffset1X = 0;
      } else if (w < 1024) {
        responsiveScale1 = 0.82;
        responsiveOffset1X = -0.2;
      } else {
        responsiveScale1 = 1.0;
        responsiveOffset1X = 0;
      }
    };
    updateResponsiveFactors();

    // =====================================================================
    // ADAPTIVE FRAME RATE GOVERNOR, IDLE THROTTLER & LOOP STATE
    // =====================================================================
    let animationFrameId: number;
    let isLoopRunning = false;
    let isTabVisible = typeof document !== 'undefined' ? (document.visibilityState === 'visible' && !document.hidden) : true;
    let is3DZoneVisible = true;
    let deepSectionsIntersecting = false;
    let observerTimeout: ReturnType<typeof setTimeout> | null = null;
    let intersectionObserver: IntersectionObserver | null = null;

    let lastInteractionTime = performance.now();
    let lastRenderTimestamp = 0;
    let lastFrameTime = performance.now();
    let rollingFps = 60;
    let activeFrameSampleCount = 0;

    const clock = new THREE.Clock();
    const currentCameraPos = camera.position.clone();
    const currentCameraLook = new THREE.Vector3(0.5, 0, 0);

    const scratchGlobe1TargetPos = new THREE.Vector3();

    const scratchTarget = {
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      globePos: new THREE.Vector3(),
      globeScale: 1.0,
    };

    const markInteraction = () => {
      lastInteractionTime = performance.now();
    };

    const updateCameraTarget = (t: number) => {
      const clampedT = THREE.MathUtils.clamp(t, 0, 1);

      if (clampedT >= 1.0) {
        const last = cameraWaypoints[cameraWaypoints.length - 1];
        scratchTarget.pos.copy(last.pos);
        scratchTarget.look.copy(last.look);
        scratchTarget.globePos.copy(last.globePos);
        scratchTarget.globeScale = last.globeScale;
        return;
      }

      if (clampedT <= 0.0) {
        const first = cameraWaypoints[0];
        scratchTarget.pos.copy(first.pos);
        scratchTarget.look.copy(first.look);
        scratchTarget.globePos.copy(first.globePos);
        scratchTarget.globeScale = first.globeScale;
        return;
      }

      let idx = 0;
      for (let i = 0; i < cameraWaypoints.length - 1; i++) {
        if (clampedT >= cameraWaypoints[i].scroll && clampedT <= cameraWaypoints[i + 1].scroll) {
          idx = i;
          break;
        }
      }
      const p1 = cameraWaypoints[idx];
      const p2 = cameraWaypoints[Math.min(idx + 1, cameraWaypoints.length - 1)];
      const segmentSpan = p2.scroll - p1.scroll;
      const segmentT = segmentSpan > 0.00001
        ? THREE.MathUtils.clamp((clampedT - p1.scroll) / segmentSpan, 0, 1)
        : 0;
      const easeT = segmentT * segmentT * (3 - 2 * segmentT);

      scratchTarget.pos.lerpVectors(p1.pos, p2.pos, easeT);
      scratchTarget.look.lerpVectors(p1.look, p2.look, easeT);
      scratchTarget.globePos.lerpVectors(p1.globePos, p2.globePos, easeT);
      scratchTarget.globeScale = THREE.MathUtils.lerp(p1.globeScale, p2.globeScale, easeT);
    };

    const wakeUpLoop = () => {
      markInteraction();
      if (!isLoopRunning && isTabVisible && document.visibilityState === 'visible') {
        isLoopRunning = true;
        clock.start();
        animationFrameId = requestAnimationFrame(animate);
      }
    };

    const checkAndUpdateVisibility = () => {
      // Keep loop alive everywhere for continuous ambient animation
      if (!is3DZoneVisible) {
        is3DZoneVisible = true;
      }
      wakeUpLoop();
    };

    if (typeof window !== 'undefined' && 'IntersectionObserver' in window) {
      intersectionObserver = new IntersectionObserver(
        () => {
          checkAndUpdateVisibility();
        },
        { threshold: [0, 0.25, 0.5, 0.75] }
      );

      const observeElements = () => {
        const nodesToObserve = document.querySelectorAll(
          '#radar, #services, #faq, #contact, footer, #main-content > div:first-child'
        );
        nodesToObserve.forEach((node) => intersectionObserver?.observe(node));
      };

      observeElements();
      observerTimeout = setTimeout(observeElements, 1200);
    }

    const handleScroll = (customProgress?: number) => {
      if (typeof customProgress === 'number') {
        targetScrollProgress = THREE.MathUtils.clamp(customProgress, 0, 1);
      } else {
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        if (docHeight > 0) {
          targetScrollProgress = THREE.MathUtils.clamp(window.scrollY / docHeight, 0, 1);
        } else {
          targetScrollProgress = 0;
        }
      }
      wakeUpLoop();
    };

    const handleWindowScroll = () => handleScroll();
    const handleWheel = () => handleScroll();

    const handleLenisScroll = (e: { progress: number }) => {
      handleScroll(e.progress);
    };

    const lenisInstance = (window as unknown as { __lenis?: { on: (event: string, cb: (e: { progress: number }) => void) => void; off: (event: string, cb: (e: { progress: number }) => void) => void } }).__lenis;

    if (lenisInstance && typeof lenisInstance.on === 'function') {
      lenisInstance.on('scroll', handleLenisScroll);
    } else {
      window.addEventListener('scroll', handleWindowScroll, { passive: true });
    }

    const handleMouseMove = () => {
      wakeUpLoop();
    };

    const handleTouchMove = () => {
      wakeUpLoop();
    };

    const handleResize = () => {
      if (!container) return;
      markInteraction();
      const updatedProfile = getDeviceProfile();
      updateResponsiveFactors();
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      setQualityLevel(updatedProfile.initialQualityLevel);
      wakeUpLoop();
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      isLoopRunning = false;
      cancelAnimationFrame(animationFrameId);
    };

    const handleContextRestored = () => {
      wakeUpLoop();
    };

    const canvasDom = renderer.domElement;
    canvasDom.addEventListener('webglcontextlost', handleContextLost, false);
    canvasDom.addEventListener('webglcontextrestored', handleContextRestored, false);

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('resize', handleResize);

    function animate() {
      if (!isTabVisible || document.visibilityState === 'hidden') {
        isLoopRunning = false;
        return;
      }

      // 1. Pause rendering if a modal or full-screen dialog is active
      const isModalActive = !!document.querySelector('[role="dialog"]');
      if (isModalActive) {
        isLoopRunning = false;
        return;
      }

      const now = performance.now();
      const isIdle = (now - lastInteractionTime) > 2500;

      // Smart frame-rate throttling:
      // Active interaction: 60 FPS (desktop) / 30-50 FPS (mobile/tablet)
      // Stationary / Idle: 24 FPS ambient drift (desktop) / 15 FPS (mobile)
      // Ensures the cybernetic background never freezes into a dead frame,
      // while cutting GPU cycles and battery consumption by 60%+ when stationary.
      const isLowTier = profile.tier === 'low-end-mobile' || profile.tier === 'mobile';
      const targetFPS = isIdle
        ? (isLowTier ? 15 : 24)
        : (isLowTier ? 30 : profile.tier === 'tablet' ? 50 : 60);

      const frameInterval = 1000 / targetFPS;
      if (now - lastRenderTimestamp < frameInterval - 1) {
        animationFrameId = requestAnimationFrame(animate);
        isLoopRunning = true;
        return;
      }

      lastRenderTimestamp = now;
      isLoopRunning = true;
      animationFrameId = requestAnimationFrame(animate);

      const elapsed = clock.getElapsedTime();

      // Dynamic frametime monitor & FPS delta
      const delta = (now - lastFrameTime) / 1000;
      lastFrameTime = now;

      // Dynamic Quality Scaling based on actual Rolling FPS
      if (!isIdle && is3DZoneVisible) {
        const instantFps = delta > 0.001 ? Math.min(1 / delta, 60) : 60;
        rollingFps = rollingFps * 0.90 + instantFps * 0.10;
        activeFrameSampleCount++;

        // Evaluate every ~40 active rendering frames
        if (activeFrameSampleCount >= 40) {
          activeFrameSampleCount = 0;

          if (rollingFps < 25 && currentQualityLevel > 1) {
            // FPS < 25 -> Fallback Mode (Strict 1.0 DPR, minimal visual pipeline)
            setQualityLevel(1);
          } else if (rollingFps < 40 && currentQualityLevel > 2) {
            // FPS < 40 -> Reduce DPR (1.0–1.15) & bypass bloom
            setQualityLevel(2);
          } else if (rollingFps > 55) {
            // FPS > 55 -> Quality +1 (Headroom available, scale up fidelity)
            if (currentQualityLevel === 1 && profile.tier !== 'low-end-mobile') {
              setQualityLevel(2);
            } else if (currentQualityLevel === 2 && profile.tier !== 'low-end-mobile' && profile.tier !== 'mobile') {
              setQualityLevel(3);
            } else if (currentQualityLevel === 3 && (profile.tier === 'desktop' || profile.tier === 'high-end-desktop') && nativeDPR >= 1.5) {
              setQualityLevel(4);
            }
          }
        }
      }

      // Smooth scroll progress interpolation
      currentScrollProgress += (targetScrollProgress - currentScrollProgress) * 0.08;

      updateCameraTarget(currentScrollProgress);
      currentCameraPos.lerp(scratchTarget.pos, 0.09);
      currentCameraLook.lerp(scratchTarget.look, 0.09);

      camera.position.copy(currentCameraPos);
      camera.lookAt(currentCameraLook);

      // --- Globe 1 Animation & Sync (Independent natural rotation & orbit) ---
      globeGroup.rotation.y = elapsed * 0.10 + currentScrollProgress * Math.PI;
      globeGroup.rotation.x = currentScrollProgress * 0.5;
      wireSphere.rotation.x = elapsed * 0.04;
      innerSphere.rotation.y = -elapsed * 0.06;

      scratchGlobe1TargetPos.copy(scratchTarget.globePos);
      scratchGlobe1TargetPos.x += responsiveOffset1X;
      globeGroup.position.lerp(scratchGlobe1TargetPos, 0.08);
      globeGroup.scale.setScalar(scratchTarget.globeScale * responsiveScale1);

      // Globe 1 Satellites
      satellites.forEach((sat, i) => {
        const satAngle = elapsed * (0.30 + i * 0.06) + (i * Math.PI) / 3.5;
        const satRadius = globeRadius * (1.3 + (i % 3) * 0.18);
        sat.position.set(
          Math.cos(satAngle) * satRadius,
          Math.sin(satAngle * 1.3) * (satRadius * 0.55),
          Math.sin(satAngle) * satRadius
        );
        sat.rotation.x += 0.03;
        sat.rotation.y += 0.04;
      });

      // ── Animated Data-Stream Packets (Globe 1) ──
      dataStreams.forEach((stream) => {
        stream.packets.forEach((packet) => {
          packet.progress += packet.speed;
          if (packet.progress > 1) packet.progress -= 1;
          const pt = stream.curve.getPointAt(packet.progress);
          packet.mesh.position.copy(pt);
          const mat = packet.mesh.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = 1.2 + Math.sin(elapsed * 4 + packet.progress * 10) * 0.4;
        });
      });

      // ── Volumetric Glow Gradient & Core Light Update ──
      glowMat.uniforms.uTime.value = elapsed;
      coreGlowLight.intensity = (isDarkMode ? 0.65 : 0.45) + Math.sin(elapsed * 2.0) * 0.10;

      // ── Zero-CPU Flow-Field Particle Update (Pure GPU Procedural Vertex Shader) ──
      particleMat.uniforms.uTime.value = elapsed;

      // ── Atmospheric Haze Uniform Updates ──
      const curHazeMat = hazeMesh.material as THREE.ShaderMaterial;
      curHazeMat.uniforms.uTime.value = elapsed;
      curHazeMat.uniforms.uScrollProgress.value = currentScrollProgress;

      if (useActiveBloom) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    const handleVisibilityChange = () => {
      isTabVisible = typeof document !== 'undefined' ? (document.visibilityState === 'visible' && !document.hidden) : true;
      if (isTabVisible) {
        wakeUpLoop();
      } else {
        isLoopRunning = false;
        cancelAnimationFrame(animationFrameId);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    handleScroll();
    wakeUpLoop();

    return () => {
      isLoopRunning = false;
      cancelAnimationFrame(animationFrameId);
      if (observerTimeout) clearTimeout(observerTimeout);
      if (intersectionObserver) intersectionObserver.disconnect();
      if (lenisInstance && typeof lenisInstance.off === 'function') {
        lenisInstance.off('scroll', handleLenisScroll);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvasDom.removeEventListener('webglcontextlost', handleContextLost);
      canvasDom.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('scroll', handleWindowScroll);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', handleResize);
      composer.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [isDarkMode]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-colors duration-700"
      style={{
        background: isDarkMode
          ? 'radial-gradient(circle at 100% 100%, rgba(255, 107, 0, 0.20) 0%, rgba(249, 115, 22, 0.12) 5%, rgba(234, 88, 12, 0.06) 12%, rgba(234, 88, 12, 0.02) 20%, transparent 30%), radial-gradient(ellipse at 15% 45%, rgba(37, 99, 235, 0.06) 0%, transparent 50%), radial-gradient(ellipse at 50% 30%, #02040b 0%, #010206 60%, #000000 100%)'
          : 'radial-gradient(circle at 100% 100%, rgba(255, 107, 0, 0.14) 0%, rgba(249, 115, 22, 0.08) 5%, rgba(234, 88, 12, 0.04) 12%, rgba(234, 88, 12, 0.01) 20%, transparent 28%), radial-gradient(ellipse at 15% 25%, rgba(2, 132, 199, 0.04) 0%, transparent 50%), linear-gradient(180deg, #f8fafc 0%, #e2e8f0 50%, #cbd5e1 100%)',
      }}
      aria-hidden="true"
    />
  );
};
