/** Has one piece of work done by a worker of its own. `file` is the name of the worker, without its ending. */
export async function inWorker<Work, Made>(file: string, work: Work): Promise<Made> {
  const worker = new Worker(new URL(`./${file}.ts`, import.meta.url).href);
  try {
    return await new Promise<Made>((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onerror = (event) => reject(new Error(`${file}: ${event.message}`));
      worker.postMessage(work);
    });
  } finally {
    worker.terminate();
  }
}
