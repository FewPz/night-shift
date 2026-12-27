import {
  IT_BUILDING,
  type MapBox,
  type Material,
  RACK_SIZE,
  type Ramp,
  rampCorners,
} from "@night-shift/shared/map";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  type InstancedMesh,
  Matrix4,
  type MeshStandardMaterialParameters,
  Quaternion,
  Vector3,
} from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";

// A graybox: plain boxes in the colours seen in the real building. Phase 7 adds the detail.

const MATERIALS: Record<Material, MeshStandardMaterialParameters> = {
  granite: { color: "#7d766f", roughness: 0.45 },
  creamTile: { color: "#cfc4a8", roughness: 0.5 },
  tealTile: { color: "#4f8f94", roughness: 0.45 },
  paleTile: { color: "#a9a89c", roughness: 0.7 },
  wood: { color: "#96694a", roughness: 0.75 },
  darkWood: { color: "#4a2e24", roughness: 0.6 },
  concrete: { color: "#77797a", roughness: 0.95 },
  ceiling: { color: "#8b9092", roughness: 1 },
  wall: { color: "#b9bbbd", roughness: 0.95 },
  slate: { color: "#66748a", roughness: 0.9 },
  parapet: { color: "#4d5a72", roughness: 0.8 },
  orange: { color: "#c9713f", roughness: 0.8 },
  whiteStone: { color: "#d6d4d0", roughness: 0.6 },
  blackStone: { color: "#1f2023", roughness: 0.3 },
  liftDoor: { color: "#a32a26", roughness: 0.35, metalness: 0.4 },
  gate: { color: "#2c3b33", emissive: "#1c8a4d", emissiveIntensity: 0.6, roughness: 0.6 },
  seat: { color: "#8d2a2c", roughness: 0.9 },
  desk: { color: "#d3d3ce", roughness: 0.6 },
  screen: { color: "#0b1420", emissive: "#2f7fc0", emissiveIntensity: 0.7, roughness: 0.4 },
  locker: { color: "#6d5a48", roughness: 0.7 },
  glass: { color: "#9cc4d8", roughness: 0.1, transparent: true, opacity: 0.16, depthWrite: false },
};

const STEP_RISE = 0.17;
const { data, boxes } = IT_BUILDING;

export function MapView() {
  const groups = useMemo(() => {
    const byMaterial = new Map<Material, MapBox[]>();
    for (const box of [...boxes, ...data.ramps.flatMap(steps)]) {
      const group = byMaterial.get(box.material);
      if (group) group.push(box);
      else byMaterial.set(box.material, [box]);
    }
    return [...byMaterial];
  }, []);

  return (
    <>
      {groups.map(([material, group]) => (
        <Boxes key={material} material={material} boxes={group} />
      ))}
      {data.columns.map(({ at, r, y, h, m }) => (
        <mesh key={at.join()} position={[at[0], y + h / 2, at[1]]} castShadow receiveShadow>
          <cylinderGeometry args={[r, r, h, 24]} />
          <meshStandardMaterial {...MATERIALS[m]} />
        </mesh>
      ))}
      {data.ramps.filter(({ smooth }) => smooth).map((ramp) => <SmoothRamp key={ramp.id} ramp={ramp} />)}
      <Racks />
      <ItemMarkers />
    </>
  );
}

/** Draws every box of one material in a single call. */
function Boxes({ material, boxes }: { material: Material; boxes: readonly MapBox[] }) {
  const mesh = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    if (!mesh.current) return;
    const matrix = new Matrix4();
    const upright = new Quaternion();
    const position = new Vector3();
    const scale = new Vector3();
    boxes.forEach(({ center, size }, i) => {
      matrix.compose(position.copy(center as Vector3), upright, scale.copy(size as Vector3));
      mesh.current?.setMatrixAt(i, matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [boxes]);

  const solid = material !== "glass";
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, boxes.length]} castShadow={solid} receiveShadow={solid}>
      <boxGeometry />
      <meshStandardMaterial {...MATERIALS[material]} />
    </instancedMesh>
  );
}

/** Steps drawn along the slope that players really walk on. */
function steps(ramp: Ramp): MapBox[] {
  if (ramp.smooth) return [];
  const [bottom, top] = ramp.y;
  const count = Math.round((top - bottom) / STEP_RISE);
  const alongX = ramp.up === "east" || ramp.up === "west";
  const [start, end] = alongX ? ramp.x : ramp.z;
  const depth = (end - start) / count;
  const climbsForward = ramp.up === "east" || ramp.up === "south";
  return Array.from({ length: count }, (_, i) => {
    const middle = climbsForward ? start + (i + 0.5) * depth : end - (i + 0.5) * depth;
    const height = ((i + 0.6) / count) * (top - bottom);
    const x = alongX ? middle : (ramp.x[0] + ramp.x[1]) / 2;
    const z = alongX ? (ramp.z[0] + ramp.z[1]) / 2 : middle;
    return {
      material: ramp.m,
      center: { x, y: bottom + height / 2, z },
      size: {
        x: alongX ? depth : ramp.x[1] - ramp.x[0],
        y: height,
        z: alongX ? ramp.z[1] - ramp.z[0] : depth,
      },
    };
  });
}

function SmoothRamp({ ramp }: { ramp: Ramp }) {
  const geometry = useMemo(
    () => new ConvexGeometry(rampCorners(ramp).map(({ x, y, z }) => new Vector3(x, y, z))),
    [ramp],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial {...MATERIALS[ramp.m]} />
    </mesh>
  );
}

const TURNS = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };
const RACK_LIGHTS = Array.from({ length: 12 }, (_, i) => i);

function Racks() {
  const { width, height, depth } = RACK_SIZE;
  return data.racks.map(({ id, at, facing }) => (
    <group key={id} position={[at[0], at[1], at[2]]} rotation={[0, TURNS[facing], 0]}>
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#23282e" roughness={0.5} metalness={0.4} />
      </mesh>
      {RACK_LIGHTS.map((i) => (
        <mesh key={i} position={[-0.25 + (i % 3) * 0.08, 0.35 + i * 0.14, depth / 2 + 0.005]}>
          <boxGeometry args={[0.05, 0.025, 0.01]} />
          <meshBasicMaterial color={i % 4 === 0 ? "#ff5a3c" : "#2fe08a"} toneMapped={false} />
        </mesh>
      ))}
    </group>
  ));
}

const markerGeometry = new BoxGeometry(0.22, 0.22, 0.22);

/** Shows where items will appear, until there are items. */
function ItemMarkers() {
  return data.itemSpawns.map((at) => (
    <mesh key={at.join()} geometry={markerGeometry} position={[at[0], at[1] + 0.35, at[2]]} rotation={[0.6, 0.8, 0]}>
      <meshStandardMaterial color="#123" emissive="#f0b429" emissiveIntensity={0.9} />
    </mesh>
  ));
}
