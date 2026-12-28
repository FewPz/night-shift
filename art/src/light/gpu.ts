import { codeOf, PASSES, type PassName } from "./shaders";

// Runs the passes on the graphics card, in portions that it can finish quickly.

type Role = "nodes" | "shapes" | "infos" | "places" | "charts" | "lamps" | "owners" | "light" | "other" | "outA" | "outB" | "marks";
const ROLES: readonly Role[] = ["nodes", "shapes", "infos", "places", "charts", "lamps", "owners", "light", "other", "outA", "outB", "marks"];
export type Bound = Record<Role, GPUBuffer>;

export interface Task {
  /** How many places, photons or rays there are, and how many to do at once. */
  count: number;
  portion: number;
  start?: number;
  rays?: number;
  item?: number;
  seed?: number;
  /** In place of the number of zones, for passes that need another number. */
  zones?: number;
  /** Set to 0, light also hits the server racks that not every match has. */
  racks?: number;
}

/** How much there is of everything, and which owner the first server rack is. */
interface Sizes {
  charts: number;
  lamps: number;
  zones: number;
  firstRack: number;
  racks: number;
}

export class Gpu {
  private readonly pipelines = new Map<PassName, GPUComputePipeline>();
  private readonly params: GPUBuffer;

  private constructor(
    readonly device: GPUDevice,
    private readonly layout: GPUBindGroupLayout,
    private readonly sizes: Sizes,
  ) {
    this.params = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  }

  static async open(sizes: Sizes): Promise<Gpu> {
    const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) throw new Error("this computer cannot use its graphics card for calculations");
    const { maxStorageBufferBindingSize, maxBufferSize } = adapter.limits;
    const device = await adapter.requestDevice({
      requiredLimits: { maxStorageBuffersPerShaderStage: 12, maxStorageBufferBindingSize, maxBufferSize },
    });
    void device.lost.then(({ message }) => console.error(`the graphics card gave up: ${message}`));
    device.onuncapturederror = ({ error }) => console.error(error.message);
    const written = new Set<Role>(["outA", "outB", "marks"]);
    const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
        ...ROLES.map((role, i): GPUBindGroupLayoutEntry => ({
          binding: i + 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: written.has(role) ? "storage" : "read-only-storage" },
        })),
      ],
    });
    const gpu = new Gpu(device, layout, sizes);
    await Promise.all(
      (Object.keys(PASSES) as PassName[]).map(async (pass) => {
        const module = device.createShaderModule({ code: codeOf(pass) });
        const { messages } = await module.getCompilationInfo();
        for (const { type, lineNum, message } of messages) if (type === "error") throw new Error(`${pass}:${lineNum} ${message}`);
        gpu.pipelines.set(pass, await device.createComputePipelineAsync({
          layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module, entryPoint: pass },
        }));
      }),
    );
    return gpu;
  }

  /** An empty buffer, or one with these numbers. */
  buffer(content: number | ArrayBufferView<ArrayBuffer>): GPUBuffer {
    const size = Math.max(64, typeof content === "number" ? content : content.byteLength);
    const buffer = this.device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
    if (typeof content !== "number") this.device.queue.writeBuffer(buffer, 0, content);
    return buffer;
  }

  async run(pass: PassName, bound: Bound, { count, portion, start = 0, rays = 0, item = 0, seed = 1, zones = this.sizes.zones, racks = this.sizes.racks }: Task): Promise<void> {
    const { device, params, sizes } = this;
    const group = device.createBindGroup({
      layout: this.layout,
      entries: [params, ...ROLES.map((role) => bound[role])].map((buffer, binding) => ({ binding, resource: { buffer } })),
    });
    for (let from = 0, turn = 0; from < count; from += portion, turn++) {
      const size = Math.min(portion, count - from);
      device.queue.writeBuffer(params, 0, new Uint32Array([start + from, size, rays, seed, item, sizes.charts, sizes.lamps, zones, sizes.firstRack, racks, 0, 0]));
      const encoder = device.createCommandEncoder();
      const compute = encoder.beginComputePass();
      compute.setPipeline(this.pipelines.get(pass)!);
      compute.setBindGroup(0, group);
      compute.dispatchWorkgroups(Math.ceil(size / 64));
      compute.end();
      device.queue.submit([encoder.finish()]);
      // Never lets much work pile up, so that the screen stays usable meanwhile.
      if (turn % 2 === 1) await device.queue.onSubmittedWorkDone();
    }
    await device.queue.onSubmittedWorkDone();
  }

  async read(buffer: GPUBuffer, bytes = buffer.size): Promise<ArrayBuffer> {
    const copy = this.device.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = this.device.createCommandEncoder();
    encoder.copyBufferToBuffer(buffer, 0, copy, 0, bytes);
    this.device.queue.submit([encoder.finish()]);
    await copy.mapAsync(GPUMapMode.READ);
    const content = copy.getMappedRange().slice(0);
    copy.destroy();
    return content;
  }
}
