declare module 'polygon-clipping' {
  export type Pair = [number, number];
  export type Ring = Pair[];
  export type Polygon = Ring[];
  export type MultiPolygon = Polygon[];
  export type Geom = Polygon | MultiPolygon;

  export function union(...geoms: Geom[]): MultiPolygon;
  export function intersection(geom: Geom, ...geoms: Geom[]): MultiPolygon;
  export function difference(subject: Geom, ...clips: Geom[]): MultiPolygon;
  export function xor(...geoms: Geom[]): MultiPolygon;

  const polygonClipping: {
    union: typeof union;
    intersection: typeof intersection;
    difference: typeof difference;
    xor: typeof xor;
  };
  export default polygonClipping;
}
