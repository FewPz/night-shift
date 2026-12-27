import type { Look, Role } from "@night-shift/shared";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  CatmullRomCurve3,
  Color,
  type Group,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  type PointLight,
  type Points,
  TubeGeometry,
  Vector3,
} from "three";
import { Character } from "./Character";

const BACKGROUND = "#0a161d";

/** The IT building's server hall at night. Decorative, so it is hidden from assistive tech. */
export default function MenuScene({ role, look }: { role: Role; look: Look }) {
  return (
    <div className="absolute inset-0" aria-hidden>
      <Canvas shadows="percentage" dpr={[1, 1.5]} camera={{ position: [0, 1.5, 5.4], fov: 38 }}>
        <color attach="background" args={[BACKGROUND]} />
        <fog attach="fog" args={[BACKGROUND, 6, 20]} />
        <CameraDrift />
        <hemisphereLight args={["#7fa6c4", "#1c1712", 1.7]} />
        <spotLight
          position={[2.4, 4.6, 3.6]}
          angle={0.42}
          penumbra={0.9}
          intensity={130}
          color="#ffe2b8"
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <FailingLight />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[40, 40]} />
          <meshStandardMaterial color="#252e36" roughness={0.4} metalness={0.3} />
        </mesh>
        <mesh position={[0, 4, -13]}>
          <planeGeometry args={[40, 10]} />
          <meshStandardMaterial color="#10161c" roughness={1} />
        </mesh>
        <ServerRacks />
        <Cables />
        <Desks />
        <Dust />
        <Figure role={role} look={look} />
      </Canvas>
    </div>
  );
}

const prefersStillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function CameraDrift() {
  const camera = useThree((state) => state.camera);
  const still = useMemo(prefersStillness, []);
  useFrame(({ clock, pointer }) => {
    const time = still ? 0 : clock.elapsedTime;
    const pan = still ? 0 : pointer.x;
    camera.position.x += (pan * 0.25 + Math.sin(time * 0.15) * 0.12 - camera.position.x) * 0.03;
    camera.lookAt(0, 1.15, 0);
  });
  return null;
}

function Figure({ role, look }: { role: Role; look: Look }) {
  const group = useRef<Group>(null);
  const still = useMemo(prefersStillness, []);
  useFrame(({ clock }) => {
    if (group.current && !still) group.current.position.y = Math.sin(clock.elapsedTime * 1.3) * 0.012;
  });
  return (
    <group ref={group} rotation={[0, Math.PI - 0.25, 0]}>
      <Character role={role} look={look} />
    </group>
  );
}

/** A fluorescent tube that dips now and then. Never faster than about two dips a second. */
function FailingLight() {
  const light = useRef<PointLight>(null);
  const still = useMemo(prefersStillness, []);
  useFrame(({ clock }) => {
    if (!light.current || still) return;
    const time = clock.elapsedTime;
    const failing = Math.sin(time * 0.7) + Math.sin(time * 1.9) > 1.45;
    light.current.intensity = failing ? 16 + Math.sin(time * 11) * 12 : 55;
  });
  return <pointLight ref={light} position={[-2.6, 3.6, -3.5]} color="#8fd0ff" intensity={55} distance={16} />;
}

const RACK = { width: 0.8, height: 2.3, depth: 1 };
const RACKS = [-1, 1].flatMap((side) =>
  Array.from({ length: 7 }, (_, row) => new Vector3(side * (2.6 + (row % 2) * 0.08), RACK.height / 2, 0.2 - row * 1.5)),
);
const LIGHTS_PER_RACK = 14;
const LIGHT_COLORS = [new Color("#36a3ff"), new Color("#2fe08a"), new Color("#ff5a3c")];

function ServerRacks() {
  const racks = useRef<InstancedMesh>(null);
  const lights = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const matrix = new Matrix4();
    RACKS.forEach((position, rack) => {
      racks.current?.setMatrixAt(rack, matrix.makeTranslation(position));
      const side = Math.sign(position.x);
      for (let i = 0; i < LIGHTS_PER_RACK; i++) {
        const index = rack * LIGHTS_PER_RACK + i;
        // A fixed scramble, so the hall looks the same on every visit.
        const noise = (index * 7919) % 101;
        matrix.makeTranslation(
          position.x - side * (RACK.width / 2 + 0.005),
          0.3 + i * 0.14,
          position.z - 0.35 + (noise / 101) * 0.7,
        );
        lights.current?.setMatrixAt(index, matrix);
        const color = LIGHT_COLORS[noise < 60 ? 0 : noise < 92 ? 1 : 2];
        if (color) lights.current?.setColorAt(index, color);
      }
    });
    if (racks.current) racks.current.instanceMatrix.needsUpdate = true;
    if (lights.current) {
      lights.current.instanceMatrix.needsUpdate = true;
      if (lights.current.instanceColor) lights.current.instanceColor.needsUpdate = true;
    }
  }, []);

  return (
    <>
      <instancedMesh ref={racks} args={[undefined, undefined, RACKS.length]} castShadow receiveShadow>
        <boxGeometry args={[RACK.width, RACK.height, RACK.depth]} />
        <meshStandardMaterial color="#39444e" roughness={0.5} metalness={0.25} />
      </instancedMesh>
      <instancedMesh ref={lights} args={[undefined, undefined, RACKS.length * LIGHTS_PER_RACK]}>
        <boxGeometry args={[0.01, 0.022, 0.06]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
  );
}

function Cables() {
  const cables = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => {
        const x = -2 + i * 0.5;
        const z = -1.2 - ((i * 37) % 9) * 0.75;
        const drop = 1.1 + ((i * 53) % 7) * 0.22;
        const curve = new CatmullRomCurve3([
          new Vector3(x - 0.6, 0, 0),
          new Vector3(x - 0.2, -drop * 0.8, 0.1),
          new Vector3(x + 0.25, -drop, 0),
          new Vector3(x + 0.8, 0, -0.2),
        ]);
        // The origin is at the ceiling, so that the cable swings from there.
        return { z, geometry: new TubeGeometry(curve, 24, 0.022, 6) };
      }),
    [],
  );
  useEffect(() => () => cables.forEach(({ geometry }) => geometry.dispose()), [cables]);
  const meshes = useRef<(Mesh | null)[]>([]);
  const still = useMemo(prefersStillness, []);
  useFrame(({ clock }) => {
    if (still) return;
    meshes.current.forEach((mesh, i) => {
      if (mesh) mesh.rotation.x = Math.sin(clock.elapsedTime * (0.7 + (i % 4) * 0.12) + i) * 0.035;
    });
  });
  return cables.map(({ z, geometry }, i) => (
    <mesh
      key={geometry.uuid}
      ref={(mesh) => {
        meshes.current[i] = mesh;
      }}
      geometry={geometry}
      position={[0, 4.4, z]}
    >
      <meshStandardMaterial color={i % 3 === 0 ? "#2f6fb5" : "#0c0f12"} roughness={0.7} />
    </mesh>
  ));
}

const DESKS = [
  { x: -1.45, z: -2.2, turn: 0.35 },
  { x: 1.5, z: -3.4, turn: -0.45 },
];

function Desks() {
  return DESKS.map(({ x, z, turn }) => (
    <group key={x} position={[x, 0, z]} rotation={[0, turn, 0]}>
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.1, 0.05, 0.6]} />
        <meshStandardMaterial color="#3a2f26" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.36, -0.2]}>
        <boxGeometry args={[1, 0.7, 0.04]} />
        <meshStandardMaterial color="#20262c" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.02, 0]} rotation={[0, 0, 0.05]}>
        <boxGeometry args={[0.56, 0.36, 0.05]} />
        <meshStandardMaterial color="#14181c" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.02, 0.03]} rotation={[0, 0, 0.05]}>
        <planeGeometry args={[0.5, 0.3]} />
        <meshBasicMaterial color="#4fb0ff" toneMapped={false} />
      </mesh>
      <pointLight position={[0, 1.1, 0.5]} color="#4fa8ff" intensity={5} distance={5} />
    </group>
  ));
}

const DUST_COUNT = 220;

function Dust() {
  const points = useRef<Points>(null);
  const still = useMemo(prefersStillness, []);
  const positions = useMemo(() => {
    const values = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      values[i * 3] = ((i * 71) % 97) / 97 * 8 - 4;
      values[i * 3 + 1] = ((i * 43) % 89) / 89 * 4;
      values[i * 3 + 2] = ((i * 29) % 83) / 83 * 9 - 6;
    }
    return values;
  }, []);
  useFrame(({ clock }) => {
    if (!points.current || still) return;
    points.current.position.set(Math.sin(clock.elapsedTime * 0.1) * 0.4, Math.sin(clock.elapsedTime * 0.07) * 0.2, 0);
  });
  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.014} color="#9fc6e8" transparent opacity={0.55} depthWrite={false} />
    </points>
  );
}
