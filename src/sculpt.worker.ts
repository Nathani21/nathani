// Sculpts the model off the main thread, so the page never freezes while it loads.
import { sculpt } from './sculpt';

addEventListener('message', (e: MessageEvent<number>) => {
  const model = sculpt(e.data);
  postMessage(model, { transfer: [model.vertices.buffer, model.indices.buffer, model.face.z.buffer] });
});
