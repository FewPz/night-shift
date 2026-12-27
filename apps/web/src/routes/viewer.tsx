import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { createFileRoute } from "@tanstack/react-router";
import { Suspense, use, useEffect, useMemo } from "react";
import { Vector3 } from "three";
import { loadBuilding } from "../game/building/building-view";

// Only for looking at the building while it is being made. Removed before it is finished.
export const Route = createFileRoute("/viewer")({ ssr: false, component: Viewer });

function Viewer() {
  return (
    <main className="h-dvh w-dvw bg-black">
      <Canvas dpr={1} camera={{ fov: 60, near: 0.08, far: 140 }} gl={{ preserveDrawingBuffer: true }}>
        <color attach="background" args={["#05070b"]} />
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>
    </main>
  );
}

function Scene() {
  const { gl, camera } = useThree();
  const view = use(loadBuilding(gl));
  const query = useMemo(() => new URLSearchParams(location.search), []);
  useEffect(() => {
    const read = (key: string, fallback: string) => new Vector3(...((query.get(key) ?? fallback).split(",").map(Number) as [number, number, number]));
    const place = (at: Vector3, look: Vector3) => {
      camera.position.copy(at);
      camera.lookAt(look);
    };
    place(read("at", "22,1.6,27"), read("look", "20,1.6,14"));
    Object.assign(window, { look: (at: number[], look: number[]) => place(new Vector3(...at), new Vector3(...look)), ready: true, renderer: gl });
  }, [camera, query, gl]);
  useFrame(() => {
    const counter = window as unknown as { frameCount?: number };
    counter.frameCount = (counter.frameCount ?? 0) + 1;
  });
  return <primitive object={view.group} />;
}
