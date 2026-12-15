// Archivos binarios que esbuild mete dentro del código (loader «binary»).
declare module '*.bin' {
  const data: Uint8Array;
  export default data;
}
