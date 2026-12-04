"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { SceneSpec } from "@/lib/lesson";
import { normalizeScene } from "@/lib/lesson";
import { buildScene } from "@/lib/scene/build";

const WELCOME_RAW = {
  preset: "custom",
  title: "A quiet corner of 3D space",
  objects: [
    { type: "torus", position: [0, 1.5, 0], radius: 1.4, tube: 0.36, color: "#f5c26b", label: "ask for a 3D idea" },
    { type: "sphere", position: [2.9, 1.1, 0], radius: 0.7, color: "#8ab4ff" },
    { type: "box", position: [-2.7, 1.0, 0.4], size: [1.2, 1.2, 1.2], color: "#8ce3c3", wireframe: true },
    { type: "arrow", from: [0, 0, 0], to: [2.2, 2.6, 0], color: "#ff8a7a", label: "imagine" },
  ],
  camera: { position: [7, 5.5, 9], target: [0, 1, 0] },
  autoRotate: true,
  axes: false,
  grid: true,
  background: "#0a1512",
  animate: "none",
};

const WELCOME = normalizeScene(WELCOME_RAW)!;

export default function SceneStage({
  spec,
  onFullscreen,
}: {
  spec: SceneSpec | null;
  onFullscreen?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const resetRef = useRef<() => void>(() => undefined);
  const rotateRef = useRef<(v: boolean) => void>(() => undefined);
  const active: SceneSpec = spec ?? WELCOME;
  const specKey = active ? JSON.stringify(active) : "welcome";

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(container.clientWidth || 320, container.clientHeight || 320, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const background = new THREE.Color(active.background || "#0a1512");
    scene.background = background;
    scene.fog = new THREE.Fog(background, 28, 70);

    const built = buildScene(active);
    scene.add(built.group);
    const defaultPos = new THREE.Vector3(...(active.camera?.position ?? built.cameraPos));
    const defaultTarget = new THREE.Vector3(...(active.camera?.target ?? built.target));

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
    camera.position.copy(defaultPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.8;
    controls.minDistance = 1.8;
    controls.maxDistance = 70;
    controls.target.copy(defaultTarget);
    controls.autoRotate = active.autoRotate && autoRotate;
    controls.autoRotateSpeed = 0.7;
    controls.update();

    scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x0a1714, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(7, 11, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8ab4ff, 0.9);
    rim.position.set(-9, -4, -7);
    scene.add(rim);
    const warm = new THREE.PointLight(0xffd59a, 20, 40, 2);
    warm.position.set(0, 3, 4);
    scene.add(warm);

    // A few slow motes keep the 3D room from feeling like a frozen product shot.
    const dustGeo = new THREE.BufferGeometry();
    const dustPos: number[] = [];
    for (let i = 0; i < 170; i++) {
      dustPos.push((Math.random() - 0.5) * 26, Math.random() * 12 - 3, (Math.random() - 0.5) * 26);
    }
    dustGeo.setAttribute("position", new THREE.Float32BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xa9c3ff,
        size: 0.045,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    scene.add(dust);

    if (active.preset === "solar") {
      const starGeo = new THREE.BufferGeometry();
      const starPos: number[] = [];
      for (let i = 0; i < 900; i++) {
        const r = 30 + Math.random() * 40;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        starPos.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
      }
      starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
      const stars = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0xdfeaff, size: 0.22, transparent: true, opacity: 0.7, sizeAttenuation: true }),
      );
      scene.add(stars);
    }

    const reset = () => {
      camera.position.copy(defaultPos);
      controls.target.copy(defaultTarget);
      controls.update();
    };
    resetRef.current = reset;
    rotateRef.current = (v: boolean) => {
      controls.autoRotate = v;
    };

    const resize = () => {
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 320;
      renderer.setSize(w, h, false);
      const aspect = w / Math.max(1, h);
      camera.aspect = aspect;
      // Keep a usable horizontal field of view in tall, narrow panels.
      const minHorizontal = THREE.MathUtils.degToRad(46);
      const vFov = 2 * Math.atan(Math.tan(minHorizontal / 2) / Math.max(0.32, Math.min(1, aspect)));
      camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vFov), 45, 80);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const clock = new THREE.Clock();
    let raf = 0;
    let visible = true;
    const onVis = () => {
      visible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVis);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!visible) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      built.update(dt, elapsed);
      dust.rotation.y += dt * 0.018;
      dust.position.y = Math.sin(elapsed * 0.22) * 0.22;
      warm.intensity = 20 + Math.sin(elapsed * 0.85) * 2.4;
      controls.update();
      renderer.render(scene, camera);
    };
    loop();
    setReady(true);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      controls.dispose();
      built.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Points) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === container) container.removeChild(renderer.domElement);
    };
    // Rebuild only when the scene payload actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specKey]);

  useEffect(() => {
    rotateRef.current(autoRotate);
  }, [autoRotate]);

  return (
    <div className="stage3d">
      <div ref={containerRef} className="stage3d-canvas" aria-label={active.title || "3D model"} role="img" />
      {!failed && (
        <div className="stage3d-tools">
          <button
            type="button"
            className={`icon-btn tiny ${autoRotate ? "on" : ""}`}
            onClick={() => setAutoRotate((v) => !v)}
            aria-label={autoRotate ? "Pause rotation" : "Resume rotation"}
            title={autoRotate ? "Pause rotation" : "Resume rotation"}
          >
            {autoRotate ? "◌" : "▶"}
          </button>
          <button type="button" className="icon-btn tiny" onClick={() => resetRef.current()} aria-label="Reset 3D camera" title="Reset view">
            ⟲
          </button>
          <button
            type="button"
            className="icon-btn tiny"
            onClick={() => {
              if (onFullscreen) onFullscreen();
              else containerRef.current?.parentElement?.requestFullscreen?.().catch(() => undefined);
            }}
            aria-label="Fullscreen 3D stage"
            title="Fullscreen"
          >
            ⛶
          </button>
        </div>
      )}
      {ready && !failed && <div className="stage3d-hint">drag to orbit · scroll to zoom</div>}
      {failed && (
        <div className="stage3d-failed">
          <strong>3D needs WebGL</strong>
          <span>Your browser blocked the 3D canvas. The rest of the lesson still works.</span>
        </div>
      )}
    </div>
  );
}
