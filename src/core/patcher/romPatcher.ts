// Client-side IPS & BPS ROM Patcher (works 100% offline in browser on Mobile & Desktop)
import { crc32 } from '../nds/crc16';

export interface PatchResult {
  patchedRom: Uint8Array;
  format: 'IPS' | 'BPS';
  sourceCrcHex: string;
  targetCrcHex: string;
  warnings: string[];
}

function toHex8(n: number): string {
  return (n >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

function applyIps(rom: Uint8Array, patch: Uint8Array): PatchResult {
  const warnings: string[] = [];
  if (
    patch.length < 8 ||
    patch[0] !== 0x50 ||
    patch[1] !== 0x41 ||
    patch[2] !== 0x54 ||
    patch[3] !== 0x43 ||
    patch[4] !== 0x48
  ) {
    throw new Error('Archivo IPS inválido (falta cabecera PATCH)');
  }

  let maxSize = rom.length;
  let ptr = 5;
  const records: { offset: number; rle: boolean; count: number; value?: number; data?: Uint8Array }[] = [];

  while (ptr + 3 <= patch.length) {
    if (patch[ptr] === 0x45 && patch[ptr + 1] === 0x4f && patch[ptr + 2] === 0x46) {
      ptr += 3;
      break;
    }
    const offset = (patch[ptr] << 16) | (patch[ptr + 1] << 8) | patch[ptr + 2];
    ptr += 3;
    const size = (patch[ptr] << 8) | patch[ptr + 1];
    ptr += 2;
    if (size === 0) {
      const rleCount = (patch[ptr] << 8) | patch[ptr + 1];
      const val = patch[ptr + 2];
      ptr += 3;
      records.push({ offset, rle: true, count: rleCount, value: val });
      if (offset + rleCount > maxSize) maxSize = offset + rleCount;
    } else {
      const slice = patch.subarray(ptr, ptr + size);
      ptr += size;
      records.push({ offset, rle: false, count: size, data: slice });
      if (offset + size > maxSize) maxSize = offset + size;
    }
  }

  let truncateSize: number | null = null;
  if (ptr + 3 === patch.length) {
    truncateSize = (patch[ptr] << 16) | (patch[ptr + 1] << 8) | patch[ptr + 2];
  }

  const out = new Uint8Array(truncateSize ?? maxSize);
  out.set(rom.subarray(0, Math.min(rom.length, out.length)));

  for (const r of records) {
    if (r.rle && r.value !== undefined) {
      out.fill(r.value, r.offset, Math.min(out.length, r.offset + r.count));
    } else if (r.data) {
      out.set(r.data, r.offset);
    }
  }

  return {
    patchedRom: out,
    format: 'IPS',
    sourceCrcHex: toHex8(crc32(rom)),
    targetCrcHex: toHex8(crc32(out)),
    warnings,
  };
}

function applyBps(rom: Uint8Array, patch: Uint8Array): PatchResult {
  const warnings: string[] = [];
  if (
    patch.length < 16 ||
    patch[0] !== 0x42 ||
    patch[1] !== 0x50 ||
    patch[2] !== 0x53 ||
    patch[3] !== 0x31
  ) {
    throw new Error('Archivo BPS inválido (falta cabecera BPS1)');
  }

  let ptr = 4;
  const readVarInt = (): number => {
    let data = 0;
    let shift = 1;
    while (ptr < patch.length - 12) {
      const x = patch[ptr++];
      data += (x & 0x7f) * shift;
      if ((x & 0x80) !== 0) break;
      shift <<= 7;
      data += shift;
    }
    return data;
  };

  const sourceSize = readVarInt();
  const targetSize = readVarInt();
  const metadataSize = readVarInt();
  ptr += metadataSize;

  const footerStart = patch.length - 12;
  const dv = new DataView(patch.buffer, patch.byteOffset + footerStart, 12);
  const expectedSourceCrc = dv.getUint32(0, true);
  const expectedTargetCrc = dv.getUint32(4, true);

  const actualSourceCrc = crc32(rom);
  if (rom.length !== sourceSize) {
    warnings.push(
      `Tamaño de ROM base (${rom.length} B) distinto al esperado por el parche (${sourceSize} B).`
    );
  }
  if (actualSourceCrc !== expectedSourceCrc) {
    warnings.push(
      `CRC32 de la ROM base (${toHex8(actualSourceCrc)}) no coincide con el esperado (${toHex8(expectedSourceCrc)}). Verifica que sea la región correcta.`
    );
  }

  const out = new Uint8Array(targetSize);
  let outputOffset = 0;
  let sourceRelOffset = 0;
  let targetRelOffset = 0;

  while (ptr < footerStart) {
    const data = readVarInt();
    const command = data & 3;
    const length = (data >>> 2) + 1;

    if (command === 0) {
      // SourceRead
      for (let i = 0; i < length; i++) {
        out[outputOffset] = outputOffset < rom.length ? rom[outputOffset] : 0;
        outputOffset++;
      }
    } else if (command === 1) {
      // TargetRead
      for (let i = 0; i < length; i++) {
        out[outputOffset++] = patch[ptr++];
      }
    } else if (command === 2) {
      // SourceCopy
      const rel = readVarInt();
      sourceRelOffset += (rel & 1 ? -1 : 1) * (rel >>> 1);
      for (let i = 0; i < length; i++) {
        out[outputOffset++] = rom[sourceRelOffset++];
      }
    } else {
      // TargetCopy
      const rel = readVarInt();
      targetRelOffset += (rel & 1 ? -1 : 1) * (rel >>> 1);
      for (let i = 0; i < length; i++) {
        out[outputOffset++] = out[targetRelOffset++];
      }
    }
  }

  const actualTargetCrc = crc32(out);
  if (actualTargetCrc !== expectedTargetCrc) {
    warnings.push(
      `CRC32 final (${toHex8(actualTargetCrc)}) difiere del esperado (${toHex8(expectedTargetCrc)}).`
    );
  }

  return {
    patchedRom: out,
    format: 'BPS',
    sourceCrcHex: toHex8(actualSourceCrc),
    targetCrcHex: toHex8(actualTargetCrc),
    warnings,
  };
}

export function applyRomPatch(rom: Uint8Array, patch: Uint8Array): PatchResult {
  if (patch.length >= 4 && patch[0] === 0x42 && patch[1] === 0x50 && patch[2] === 0x53 && patch[3] === 0x31) {
    return applyBps(rom, patch);
  }
  if (patch.length >= 5 && patch[0] === 0x50 && patch[1] === 0x41 && patch[2] === 0x54 && patch[3] === 0x43 && patch[4] === 0x48) {
    return applyIps(rom, patch);
  }
  if (patch.length >= 3 && patch[0] === 0xd6 && patch[1] === 0xc3 && patch[2] === 0xc4) {
    throw new Error(
      'Este archivo es un parche xdelta3 (.xdelta). Para parches .xdelta (como Boundless Black 2) usa UniPatcher en Android o Delta Patcher en PC — los detalles están en la Guía del Pack.'
    );
  }
  throw new Error('Formato de parche no reconocido. Formatos soportados aquí: .bps y .ips');
}
