// Workers have separate globals: install compatibility before evaluating PDF.js.
import './pdfPromiseCompatibility.js'
export { WorkerMessageHandler } from 'pdfjs-dist/legacy/build/pdf.worker.mjs'
