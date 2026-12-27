// Paints one piece of the pictures.
import { type Canvas, paint } from "./paint";

declare const self: Worker;

self.onmessage = ({ data }: MessageEvent<Canvas>) => {
  const piece = paint(data);
  self.postMessage(piece, [piece.data.buffer, piece.painted.buffer]);
};
