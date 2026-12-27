import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useState } from "react";
import type { Scene, WebGLRenderer } from "three";
import { loadSharpness, saveSharpness } from "../lib/storage";
import { Pace } from "./pace";

/** Every so many pictures one is timed. */
const EVERY = 3;

/** Asks the graphics card how long it takes for a picture, where the browser allows that. */
class Stopwatch {
  private readonly gl: WebGL2RenderingContext;
  private readonly timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private running: WebGLQuery | null = null;
  private readonly waiting: WebGLQuery[] = [];
  private count = 0;

  constructor(renderer: WebGLRenderer, private readonly scene: Scene) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.timer = this.gl.getExtension("EXT_disjoint_timer_query_webgl2");
    if (!this.timer) return;
    scene.onBeforeRender = () => this.begin();
    scene.onAfterRender = () => this.end();
  }

  private begin(): void {
    if (this.running || this.count++ % EVERY !== 0 || this.waiting.length > 4) return;
    this.running = this.gl.createQuery();
    if (this.running) this.gl.beginQuery(this.timer!.TIME_ELAPSED_EXT, this.running);
  }

  private end(): void {
    if (!this.running) return;
    this.gl.endQuery(this.timer!.TIME_ELAPSED_EXT);
    this.waiting.push(this.running);
    this.running = null;
  }

  /** Milliseconds of the pictures that are finished by now. */
  *read(): Generator<number> {
    if (!this.timer) return;
    // After the clock of the card was changed, nothing that was measured is worth anything.
    const broken = this.gl.getParameter(this.timer.GPU_DISJOINT_EXT) as boolean;
    while (this.waiting[0] && (broken || this.gl.getQueryParameter(this.waiting[0], this.gl.QUERY_RESULT_AVAILABLE))) {
      const query = this.waiting.shift()!;
      if (!broken) yield (this.gl.getQueryParameter(query, this.gl.QUERY_RESULT) as number) / 1e6;
      this.gl.deleteQuery(query);
    }
  }

  dispose(): void {
    if (!this.timer) return;
    this.end();
    this.scene.onBeforeRender = this.scene.onAfterRender = () => {};
    for (const query of this.waiting.splice(0)) this.gl.deleteQuery(query);
  }
}

/** Draws fewer pixels for as long as the graphics card cannot keep up. What suited it is remembered for the next visit. */
export function useSharpness(full = 1): void {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const setDpr = useThree((state) => state.setDpr);
  const [pace] = useState(() => new Pace(loadSharpness()));
  const [stopwatch] = useState<{ now: Stopwatch | null }>(() => ({ now: null }));

  useEffect(() => {
    setDpr(full * pace.share);
    const watch = new Stopwatch(gl, scene);
    stopwatch.now = watch;
    return () => {
      stopwatch.now = null;
      watch.dispose();
    };
  }, [gl, scene, setDpr, full, pace, stopwatch]);

  useFrame((_, delta) => {
    for (const ms of stopwatch.now?.read() ?? []) pace.cost(ms);
    if (!pace.picture(delta * 1000)) return;
    setDpr(full * pace.share);
    saveSharpness(pace.share);
  });
}
