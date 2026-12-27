import type { Role } from "@night-shift/shared";
import {
  BoxGeometry,
  CapsuleGeometry,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from "three";

// Placeholder figures until the real models in phase 7. They stand on y = 0 and face -z.
// Shared by every character on screen, so they live as long as the page.
const body = new CapsuleGeometry(0.26, 0.72, 6, 16);
const head = new SphereGeometry(0.17, 20, 16);
const leg = new CapsuleGeometry(0.1, 0.5, 4, 10);
const arm = new CapsuleGeometry(0.07, 0.52, 4, 10);
const backpack = new BoxGeometry(0.36, 0.44, 0.18);
const screen = new BoxGeometry(0.42, 0.32, 0.1);
const screenGlow = new BoxGeometry(0.36, 0.26, 0.02);
const cableLoop = new TorusGeometry(0.3, 0.022, 8, 32);

const jacket = new MeshStandardMaterial({ color: "#b4532a", roughness: 0.85 });
const trousers = new MeshStandardMaterial({ color: "#27313d", roughness: 0.9 });
const skin = new MeshStandardMaterial({ color: "#c08d6a", roughness: 0.8 });
const bag = new MeshStandardMaterial({ color: "#1c2a22", roughness: 0.9 });
const shroud = new MeshStandardMaterial({ color: "#11151b", roughness: 1 });
const casing = new MeshStandardMaterial({ color: "#1b1f25", roughness: 0.5, metalness: 0.3 });
const glow = new MeshStandardMaterial({
  color: "#05101c",
  emissive: "#3aa0ff",
  emissiveIntensity: 3,
});
const cable = new MeshStandardMaterial({ color: "#2f6fb5", roughness: 0.6 });

const CABLE_LOOPS = [
  { y: 0.72, tilt: 0.25 },
  { y: 0.95, tilt: -0.3 },
  { y: 1.16, tilt: 0.18 },
];

export function Character({ role }: { role: Role }) {
  return role === "ghost" ? <NightShift /> : <Survivor />;
}

function Survivor() {
  return (
    <group>
      <mesh geometry={leg} material={trousers} position={[-0.12, 0.35, 0]} castShadow />
      <mesh geometry={leg} material={trousers} position={[0.12, 0.35, 0]} castShadow />
      <mesh geometry={body} material={jacket} position={[0, 1, 0]} scale={[1, 0.72, 0.8]} castShadow />
      <mesh geometry={arm} material={jacket} position={[-0.33, 1, 0]} rotation={[0, 0, -0.12]} castShadow />
      <mesh geometry={arm} material={jacket} position={[0.33, 1, 0]} rotation={[0, 0, 0.12]} castShadow />
      <mesh geometry={backpack} material={bag} position={[0, 1.08, 0.28]} castShadow />
      <mesh geometry={head} material={skin} position={[0, 1.58, 0]} castShadow />
    </group>
  );
}

/** An operator who never clocked out: a cabled shroud with a monitor where the face was. */
function NightShift() {
  return (
    <group>
      <mesh geometry={body} material={shroud} position={[0, 0.78, 0]} scale={[1, 1.22, 0.85]} castShadow />
      <mesh geometry={arm} material={shroud} position={[-0.36, 0.92, -0.05]} rotation={[0.2, 0, -0.2]} scale={[1, 1.35, 1]} castShadow />
      <mesh geometry={arm} material={shroud} position={[0.36, 0.92, -0.05]} rotation={[0.2, 0, 0.2]} scale={[1, 1.35, 1]} castShadow />
      {CABLE_LOOPS.map(({ y, tilt }) => (
        <mesh key={y} geometry={cableLoop} material={cable} position={[0, y, 0]} rotation={[Math.PI / 2 + tilt, tilt, 0]} />
      ))}
      <group position={[0, 1.6, 0]} rotation={[-0.12, 0, 0.06]}>
        <mesh geometry={screen} material={casing} castShadow />
        <mesh geometry={screenGlow} material={glow} position={[0, 0, -0.055]} />
      </group>
      <pointLight color="#3aa0ff" intensity={2.5} distance={4} position={[0, 1.6, -0.4]} />
    </group>
  );
}
