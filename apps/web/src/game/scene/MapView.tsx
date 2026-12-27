import {
  BOX_SIZES,
  type BoxKind,
  FIXTURES,
  GLASS_THICKNESS,
  IT_BUILDING,
  isAlongX,
  type Material,
  places,
  RACK_SIZE,
  type Ramp,
  rampCorners,
  WALL_THICKNESS,
  wallParts,
} from "@night-shift/shared/map";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  type InstancedMesh,
  Matrix4,
  type MeshStandardMaterialParameters,
  Quaternion,
  Vector3,
} from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { FINISHES } from "../building/finishes";

// Plain boxes for the whole map, until the detailed building replaces them.

type Paint = Material | "furniture";
interface PaintedBox {
  paint: Paint;
  center: Vector3;
  size: Vector3;
}

const paintOf = (paint: Paint): MeshStandardMaterialParameters =>
  paint === "glass"
    ? { color: "#c8dad8", roughness: 0.1, transparent: true, opacity: 0.16, depthWrite: false }
    : { color: paint === "furniture" ? "#b9b4aa" : FINISHES[paint].color, roughness: 0.75 };

const STEP_RISE = 0.17;
const { data, layout, opaque } = IT_BUILDING;

const span = (paint: Paint, x: readonly number[], y: readonly number[], z: readonly number[]): PaintedBox => ({
  paint,
  center: new Vector3((x[0]! + x[1]!) / 2, (y[0]! + y[1]!) / 2, (z[0]! + z[1]!) / 2),
  size: new Vector3(x[1]! - x[0]!, y[1]! - y[0]!, z[1]! - z[0]!),
});

function allBoxes(): PaintedBox[] {
  return [
    ...data.slabs.map(({ x, z, top, thick, m }) => span(m, x, [top - thick, top], z)),
    ...data.blocks.map(({ x, y, z, m }) => span(m, x, y, z)),
    ...data.walls
      .filter(({ rise }) => !rise)
      .flatMap((wall) =>
        wallParts(wall).map(({ from, to, bottom, top, glass }) => {
          const half = (glass ? GLASS_THICKNESS : (wall.thick ?? WALL_THICKNESS)) / 2;
          const paint = glass ? "glass" : wall.m;
          const height = [wall.y + bottom, wall.y + top];
          const [x, z] = wall.from;
          return isAlongX(wall.from, wall.to)
            ? span(paint, [x + from, x + to], height, [z - half, z + half])
            : span(paint, [x - half, x + half], height, [z + from, z + to]);
        }),
      ),
    ...data.fixtures
      .filter(({ kind, turn = 0 }) => FIXTURES[kind].solid && turn % 90 === 0)
      .flatMap((fixture) => {
        const [w, h, d] = FIXTURES[fixture.kind].size;
        const [sizeX, sizeZ] = (fixture.turn ?? 0) % 180 === 0 ? [w, d] : [d, w];
        return places(fixture).map(([x, y, z]) =>
          span("furniture", [x - sizeX / 2, x + sizeX / 2], [y, y + h], [z - sizeZ / 2, z + sizeZ / 2]),
        );
      }),
    ...data.ramps.flatMap(steps),
  ];
}

export function MapView() {
  const groups = useMemo(() => {
    const byPaint = new Map<Paint, PaintedBox[]>();
    for (const box of allBoxes()) {
      const group = byPaint.get(box.paint);
      if (group) group.push(box);
      else byPaint.set(box.paint, [box]);
    }
    return [...byPaint];
  }, []);
  const solidWedges = opaque.wedges?.length ?? 0;
  // Boxes that do not stand along an axis come last. They are drawn on their own.
  const crooked = data.boxes.filter(({ turn }) => turn % 90 !== 0).length;

  return (
    <>
      {groups.map(([paint, group]) => (
        <Boxes key={paint} paint={paint} boxes={group} />
      ))}
      {data.columns.map(({ at, r, y, h, m }) => (
        <mesh key={at.join()} position={[at[0], y + h / 2, at[1]]} castShadow receiveShadow>
          <cylinderGeometry args={[r, r, h, 24]} />
          <meshStandardMaterial {...paintOf(m)} />
        </mesh>
      ))}
      {data.ramps.filter(({ smooth }) => smooth).map((ramp) => (
        <Wedge key={ramp.id} corners={rampCorners(ramp)} paint={ramp.m} />
      ))}
      {layout.wedges?.slice(data.ramps.length, layout.wedges.length - crooked).map((corners, i) => (
        // Sides of stairs come first, then the curved glass, then furniture at an angle.
        <Wedge key={i} corners={corners} paint={i + data.ramps.length < solidWedges ? "parapet" : "glass"} />
      ))}
      <Racks />
      <SearchBoxes />
    </>
  );
}

/** Draws every box of one material in a single call. */
function Boxes({ paint, boxes }: { paint: Paint; boxes: readonly PaintedBox[] }) {
  const mesh = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    if (!mesh.current) return;
    const matrix = new Matrix4();
    const upright = new Quaternion();
    boxes.forEach(({ center, size }, i) => {
      mesh.current?.setMatrixAt(i, matrix.compose(center, upright, size));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [boxes]);

  const solid = paint !== "glass";
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, boxes.length]} castShadow={solid} receiveShadow={solid}>
      <boxGeometry />
      <meshStandardMaterial {...paintOf(paint)} />
    </instancedMesh>
  );
}

/** Steps drawn along the slope that players really walk on. */
function steps(ramp: Ramp): PaintedBox[] {
  if (ramp.smooth) return [];
  const [bottom, top] = ramp.y;
  const count = Math.round((top - bottom) / STEP_RISE);
  const alongX = ramp.up === "east" || ramp.up === "west";
  const [start, end] = alongX ? ramp.x : ramp.z;
  const depth = (end - start) / count;
  const climbsForward = ramp.up === "east" || ramp.up === "south";
  return Array.from({ length: count }, (_, i) => {
    const middle = climbsForward ? start + (i + 0.5) * depth : end - (i + 0.5) * depth;
    const along = [middle - depth / 2, middle + depth / 2];
    const height = bottom + ((i + 0.6) / count) * (top - bottom);
    const base = ramp.hangs ? height - ramp.hangs : bottom;
    return span(ramp.m, alongX ? along : ramp.x, [base, height], alongX ? ramp.z : along);
  });
}

function Wedge({ corners, paint }: { corners: readonly { x: number; y: number; z: number }[]; paint: Paint }) {
  const geometry = useMemo(
    () => new ConvexGeometry(corners.map(({ x, y, z }) => new Vector3(x, y, z))),
    [corners],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} receiveShadow={paint !== "glass"}>
      <meshStandardMaterial {...paintOf(paint)} />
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

const BOX_COLORS: Record<BoxKind, string> = { general: "#7d3527", equipment: "#4a6684" };

/** The boxes that players will search, until this map is drawn with its real models. */
function SearchBoxes() {
  return data.boxes.map(({ id, kind, at: [x, y, z], turn }) => {
    const [width, height, depth] = BOX_SIZES[kind];
    return (
      <mesh key={id} position={[x, y + height / 2, z]} rotation={[0, (turn * Math.PI) / 180, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color={BOX_COLORS[kind]} roughness={0.7} />
      </mesh>
    );
  });
}
