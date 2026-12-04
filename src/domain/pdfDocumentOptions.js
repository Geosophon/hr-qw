import {version} from 'pdfjs-dist/package.json'

export function pdfDocumentOptions(){
  const root=new URL(`${import.meta.env.BASE_URL}pdfjs/${version}/`,document.baseURI).href
  return {
    cMapUrl:root+'cmaps/',
    cMapPacked:true,
    standardFontDataUrl:root+'standard_fonts/',
    wasmUrl:root+'wasm/',
  }
}
