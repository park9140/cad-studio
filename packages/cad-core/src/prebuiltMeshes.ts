import type { PartBBox, SerializedPartMesh } from './types';

const MAGIC_BFM1 = 0x42464d31; // "BFM1"

export interface PrebuiltPartEntry<TPartId extends string = string> {
  id: TPartId;
  volumeMm3: number;
  bbox: PartBBox;
  positionLen: number;
  normalLen: number;
  indexLen: number;
  edgePositionLen: number;
}

export interface PrebuiltMeshHeader<TPartId extends string = string> {
  version: 1;
  fingerprint: string;
  builtAtIso: string;
  parts: PrebuiltPartEntry<TPartId>[];
}

export function encodePrebuiltMeshes<TPartId extends string>(
  fingerprint: string,
  parts: Partial<Record<TPartId, SerializedPartMesh<TPartId>>>
): Uint8Array {
  const entries = Object.values(parts).filter((p): p is SerializedPartMesh<TPartId> => Boolean(p));
  const header: PrebuiltMeshHeader<TPartId> = {
    version: 1,
    fingerprint,
    builtAtIso: new Date().toISOString(),
    parts: entries.map((p) => ({
      id: p.id,
      volumeMm3: p.volumeMm3,
      bbox: p.bbox,
      positionLen: p.position.length,
      normalLen: p.normal.length,
      indexLen: p.index.length,
      edgePositionLen: p.edgePosition.length,
    })),
  };

  const encoder = new TextEncoder();
  const headerBytes = encoder.encode(JSON.stringify(header));
  const unalignedDataStart = 8 + headerBytes.length;
  const padBytes = (4 - (unalignedDataStart % 4)) % 4;
  const dataStart = unalignedDataStart + padBytes;

  let payloadByteLen = 0;
  for (const p of entries) {
    payloadByteLen +=
      p.position.byteLength +
      p.normal.byteLength +
      p.index.byteLength +
      p.edgePosition.byteLength;
  }

  const out = new Uint8Array(dataStart + payloadByteLen);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC_BFM1, true);
  view.setUint32(4, headerBytes.length, true);
  out.set(headerBytes, 8);

  let offset = dataStart;
  for (const p of entries) {
    const posBytes = new Uint8Array(p.position.buffer, p.position.byteOffset, p.position.byteLength);
    out.set(posBytes, offset);
    offset += posBytes.byteLength;

    const normBytes = new Uint8Array(p.normal.buffer, p.normal.byteOffset, p.normal.byteLength);
    out.set(normBytes, offset);
    offset += normBytes.byteLength;

    const idxBytes = new Uint8Array(p.index.buffer, p.index.byteOffset, p.index.byteLength);
    out.set(idxBytes, offset);
    offset += idxBytes.byteLength;

    const edgeBytes = new Uint8Array(
      p.edgePosition.buffer,
      p.edgePosition.byteOffset,
      p.edgePosition.byteLength
    );
    out.set(edgeBytes, offset);
    offset += edgeBytes.byteLength;
  }

  return out;
}

export function decodePrebuiltMeshes<TPartId extends string = string>(buffer: ArrayBuffer): {
  header: PrebuiltMeshHeader<TPartId>;
  parts: Partial<Record<TPartId, SerializedPartMesh<TPartId>>>;
} {
  if (buffer.byteLength < 12) {
    throw new Error('Prebuilt mesh buffer too short');
  }
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if (magic !== MAGIC_BFM1) {
    throw new Error(`Invalid prebuilt mesh magic: 0x${magic.toString(16)}`);
  }
  const headerLen = view.getUint32(4, true);
  const headerBytes = new Uint8Array(buffer, 8, headerLen);
  const header = JSON.parse(new TextDecoder().decode(headerBytes)) as PrebuiltMeshHeader<TPartId>;
  if (header.version !== 1) {
    throw new Error(`Unsupported prebuilt mesh version: ${String(header.version)}`);
  }

  const unalignedDataStart = 8 + headerLen;
  const padBytes = (4 - (unalignedDataStart % 4)) % 4;
  let offset = unalignedDataStart + padBytes;

  const parts: Partial<Record<TPartId, SerializedPartMesh<TPartId>>> = {};
  for (const entry of header.parts) {
    const position = new Float32Array(buffer, offset, entry.positionLen);
    offset += entry.positionLen * 4;

    const normal = new Float32Array(buffer, offset, entry.normalLen);
    offset += entry.normalLen * 4;

    const index = new Uint32Array(buffer, offset, entry.indexLen);
    offset += entry.indexLen * 4;

    const edgePosition = new Float32Array(buffer, offset, entry.edgePositionLen);
    offset += entry.edgePositionLen * 4;

    parts[entry.id] = {
      id: entry.id,
      volumeMm3: entry.volumeMm3,
      bbox: entry.bbox,
      position,
      normal,
      index,
      edgePosition,
    };
  }

  return { header, parts };
}

export async function loadPrebuiltDefaultMeshes<TPartId extends string = string>(
  url: string,
  expectedFingerprint: string
): Promise<Partial<Record<TPartId, SerializedPartMesh<TPartId>>> | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;

    const rawBytes = new Uint8Array(await resp.arrayBuffer());
    let buffer: ArrayBuffer;

    if (rawBytes.length >= 2 && rawBytes[0] === 0x1f && rawBytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') {
        return null;
      }
      const ds = new DecompressionStream('gzip');
      const decompressedStream = new Blob([rawBytes]).stream().pipeThrough(ds);
      buffer = await new Response(decompressedStream).arrayBuffer();
    } else {
      buffer = rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength);
    }

    const { header, parts } = decodePrebuiltMeshes<TPartId>(buffer);
    if (header.fingerprint !== expectedFingerprint) {
      return null;
    }
    return parts;
  } catch (err) {
    console.warn('Prebuilt mesh load skipped, falling back to live OCCT:', err);
    return null;
  }
}
