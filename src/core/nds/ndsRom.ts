// Nintendo DS ROM container reader & builder (in-memory Uint8Array port of UPR-ZX NDSRom.java)
import { blzDecode, blzEncode } from './blz';
import { crc16 } from './crc16';

const asciiDecoder = new TextDecoder('ascii');

const ALIGN = 0x1ff;

function alignUp(val: number): number {
  return (val + ALIGN) & ~ALIGN;
}

export function readU16LE(buf: Uint8Array, off: number): number {
  return buf[off] | (buf[off + 1] << 8);
}

export function readU32LE(buf: Uint8Array, off: number): number {
  return (
    (buf[off] |
      (buf[off + 1] << 8) |
      (buf[off + 2] << 16) |
      (buf[off + 3] << 24)) >>>
    0
  );
}

export function readU24LE(buf: Uint8Array, off: number): number {
  return (buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16)) >>> 0;
}

export function writeU16LE(buf: Uint8Array, off: number, val: number): void {
  buf[off] = val & 0xff;
  buf[off + 1] = (val >>> 8) & 0xff;
}

export function writeU24LE(buf: Uint8Array, off: number, val: number): void {
  buf[off] = val & 0xff;
  buf[off + 1] = (val >>> 8) & 0xff;
  buf[off + 2] = (val >>> 16) & 0xff;
}

export function writeU32LE(buf: Uint8Array, off: number, val: number): void {
  buf[off] = val & 0xff;
  buf[off + 1] = (val >>> 8) & 0xff;
  buf[off + 2] = (val >>> 16) & 0xff;
  buf[off + 3] = (val >>> 24) & 0xff;
}

export function searchBytes(haystack: Uint8Array, needle: Uint8Array): number[] {
  const results: number[] = [];
  if (needle.length === 0 || needle.length > haystack.length) return results;
  const first = needle[0];
  const limit = haystack.length - needle.length;
  for (let i = 0; i <= limit; i++) {
    if (haystack[i] !== first) continue;
    let match = true;
    for (let j = 1; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        match = false;
        break;
      }
    }
    if (match) results.push(i);
  }
  return results;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/\s+/g, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function findHex(haystack: Uint8Array, hex: string): number {
  const found = searchBytes(haystack, hexToBytes(hex));
  return found.length > 0 ? found[0] : -1;
}

interface NDSFileEntry {
  fileId: number;
  fullPath: string;
  offset: number;
  size: number;
  overrideData: Uint8Array | null;
}

interface NDSOverlayEntry {
  overlayId: number;
  fileId: number;
  offset: number;
  originalSize: number;
  ramAddress: number;
  ramSize: number;
  bssSize: number;
  staticStart: number;
  staticEnd: number;
  compressedSize: number;
  compressFlag: number;
  decompressed: boolean;
  overrideData: Uint8Array | null;
}

export class NDSRom {
  private base: Uint8Array;
  public readonly gameTitle: string;
  public readonly romCode: string;
  public readonly version: number;

  private arm9RamOffset: number;
  private fat: Uint8Array;
  private filesByPath = new Map<string, NDSFileEntry>();
  private filesById = new Map<number, NDSFileEntry>();
  private overlays: NDSOverlayEntry[] = [];
  private overlaysByFileId = new Map<number, NDSOverlayEntry>();

  private arm9Open = false;
  private arm9Changed = false;
  private arm9HasFooter = false;
  private arm9Compressed = false;
  private arm9SzOffset = 0;
  private arm9Footer: Uint8Array | null = null;
  private arm9Data: Uint8Array | null = null;

  constructor(romBytes: Uint8Array) {
    if (romBytes.length < 0x200) {
      throw new Error('Archivo demasiado pequeño para ser una ROM de Nintendo DS (.nds)');
    }
    this.base = romBytes;
    this.gameTitle = asciiDecoder.decode(romBytes.subarray(0, 12)).replace(/\0+$/, '').trim();
    this.romCode = asciiDecoder.decode(romBytes.subarray(0x0c, 0x10));
    this.version = romBytes[0x1e];
    this.arm9RamOffset = readU32LE(romBytes, 0x28);

    const fntOffset = readU32LE(romBytes, 0x40);
    const fatOffset = readU32LE(romBytes, 0x48);
    const fatSize = readU32LE(romBytes, 0x4c);

    if (fntOffset >= romBytes.length || fatOffset + fatSize > romBytes.length) {
      throw new Error('Cabecera NitroFS inválida: no parece una ROM NDS válida');
    }

    this.fat = romBytes.slice(fatOffset, fatOffset + fatSize);
    this.parseFileSystem(fntOffset);
    this.parseOverlays();
  }

  private parseFileSystem(fntOffset: number): void {
    const dirCount = readU16LE(this.base, fntOffset + 0x06);
    const safeDirCount = Math.min(dirCount, 0x1000);
    const subTableOffsets = new Int32Array(safeDirCount);
    const firstFileIds = new Int32Array(safeDirCount);
    const parentDirIds = new Int32Array(safeDirCount);

    for (let i = 0; i < safeDirCount; i++) {
      const off = fntOffset + i * 8;
      subTableOffsets[i] = readU32LE(this.base, off) + fntOffset;
      firstFileIds[i] = readU16LE(this.base, off + 4);
      parentDirIds[i] = readU16LE(this.base, off + 6);
    }

    const dirNames: (string | null)[] = new Array(safeDirCount).fill(null);
    const fileNames = new Map<number, string>();
    const fileDirs = new Map<number, number>();

    for (let dir = 0; dir < safeDirCount; dir++) {
      let ptr = subTableOffsets[dir];
      let fid = firstFileIds[dir];
      while (ptr < this.base.length) {
        const ctrl = this.base[ptr++];
        if (ctrl === 0) break;
        const nameLen = ctrl & 0x7f;
        const name = asciiDecoder.decode(this.base.subarray(ptr, ptr + nameLen));
        ptr += nameLen;
        if ((ctrl & 0x80) !== 0) {
          const subDirId = readU16LE(this.base, ptr);
          ptr += 2;
          const idx = subDirId - 0xf000;
          if (idx >= 0 && idx < safeDirCount) {
            dirNames[idx] = name;
          }
        } else {
          fileNames.set(fid, name);
          fileDirs.set(fid, dir);
          fid++;
        }
      }
    }

    const dirPaths = new Map<number, string>();
    dirPaths.set(0xf000, '');
    for (let i = 1; i < safeDirCount; i++) {
      let dname = dirNames[i];
      if (!dname) {
        dirPaths.set(i + 0xf000, '');
        continue;
      }
      const parts: string[] = [];
      let cur = i;
      while (dname) {
        parts.unshift(dname);
        const parent = parentDirIds[cur];
        if (parent >= 0xf001 && parent <= 0xffff) {
          cur = parent - 0xf000;
          dname = dirNames[cur];
        } else {
          break;
        }
      }
      dirPaths.set(i + 0xf000, parts.join('/'));
    }

    for (const [fid, fname] of fileNames.entries()) {
      const dir = fileDirs.get(fid) ?? 0;
      const dirPath = dirPaths.get(dir + 0xf000) ?? '';
      const fullPath = dirPath ? `${dirPath}/${fname}` : fname;
      const start = readU32LE(this.fat, fid * 8);
      const end = readU32LE(this.fat, fid * 8 + 4);
      const entry: NDSFileEntry = {
        fileId: fid,
        fullPath,
        offset: start,
        size: end - start,
        overrideData: null,
      };
      this.filesByPath.set(fullPath, entry);
      this.filesById.set(fid, entry);
    }
  }

  private parseOverlays(): void {
    const ovlOffset = readU32LE(this.base, 0x50);
    const ovlSize = readU32LE(this.base, 0x54);
    const ovlCount = Math.floor(ovlSize / 32);

    for (let i = 0; i < ovlCount; i++) {
      const off = ovlOffset + i * 32;
      const fileId = readU32LE(this.base, off + 24);
      const start = readU32LE(this.fat, fileId * 8);
      const end = readU32LE(this.fat, fileId * 8 + 4);
      const entry: NDSOverlayEntry = {
        overlayId: i,
        fileId,
        offset: start,
        originalSize: end - start,
        ramAddress: readU32LE(this.base, off + 4),
        ramSize: readU32LE(this.base, off + 8),
        bssSize: readU32LE(this.base, off + 12),
        staticStart: readU32LE(this.base, off + 16),
        staticEnd: readU32LE(this.base, off + 20),
        compressedSize: readU24LE(this.base, off + 28),
        compressFlag: this.base[off + 31],
        decompressed: false,
        overrideData: null,
      };
      this.overlays.push(entry);
      this.overlaysByFileId.set(fileId, entry);
    }
  }

  public hasFile(path: string): boolean {
    return this.filesByPath.has(path);
  }

  public getFile(path: string): Uint8Array | null {
    const entry = this.filesByPath.get(path);
    if (!entry) return null;
    if (entry.overrideData) return entry.overrideData.slice();
    return this.base.slice(entry.offset, entry.offset + entry.size);
  }

  public writeFile(path: string, data: Uint8Array): void {
    const entry = this.filesByPath.get(path);
    if (!entry) {
      throw new Error(`Archivo NitroFS no encontrado en la ROM: ${path}`);
    }
    entry.overrideData = data.slice();
  }

  public getOverlay(num: number): Uint8Array | null {
    const ovl = this.overlays[num];
    if (!ovl) return null;
    if (ovl.overrideData) return ovl.overrideData.slice();
    let buf: Uint8Array = this.base.slice(ovl.offset, ovl.offset + ovl.originalSize);
    if (
      ovl.compressFlag !== 0 &&
      ovl.originalSize === ovl.compressedSize &&
      ovl.compressedSize !== 0
    ) {
      buf = blzDecode(buf);
      ovl.decompressed = true;
    }
    ovl.overrideData = buf.slice();
    return buf;
  }

  public writeOverlay(num: number, data: Uint8Array): void {
    const ovl = this.overlays[num];
    if (!ovl) {
      throw new Error(`Overlay ARM9 #${num} no encontrado`);
    }
    if (!ovl.overrideData) {
      this.getOverlay(num);
    }
    ovl.overrideData = data.slice();
  }

  public getARM9(): Uint8Array {
    if (this.arm9Open && this.arm9Data) {
      return this.arm9Data.slice();
    }
    this.arm9Open = true;

    const arm9Offset = readU32LE(this.base, 0x20);
    const arm9Size = readU32LE(this.base, 0x2c);
    let arm9: Uint8Array = this.base.slice(arm9Offset, arm9Offset + arm9Size);

    // Check nitrocode footer immediately after arm9
    const nitroCode = readU32LE(this.base, arm9Offset + arm9Size);
    if (nitroCode === 0xdec00621) {
      this.arm9Footer = this.base.slice(arm9Offset + arm9Size, arm9Offset + arm9Size + 12);
      this.arm9HasFooter = true;
    } else {
      this.arm9Footer = null;
      this.arm9HasFooter = false;
    }

    // Strip any extra 12-byte footers inside arm9
    while (
      arm9.length >= 12 &&
      (readU32LE(arm9, arm9.length - 12) === 0xdec00621 ||
        (readU32LE(arm9, arm9.length - 12) === 0 &&
          readU32LE(arm9, arm9.length - 8) === 0 &&
          readU32LE(arm9, arm9.length - 4) === 0))
    ) {
      const prevFooter = this.arm9Footer ?? new Uint8Array(0);
      const nextFooter = new Uint8Array(prevFooter.length + 12);
      nextFooter.set(arm9.subarray(arm9.length - 12), 0);
      nextFooter.set(prevFooter, 12);
      this.arm9Footer = nextFooter;
      this.arm9HasFooter = true;
      arm9 = arm9.slice(0, arm9.length - 12);
    }

    // Check BLZ compression
    this.arm9Compressed = false;
    this.arm9SzOffset = 0;
    const hdrByte = arm9[arm9.length - 5];
    if (hdrByte >= 0x08 && hdrByte <= 0x0b) {
      const compSize = readU24LE(arm9, arm9.length - 8);
      if (compSize > (arm9.length * 9) / 10 && compSize < (arm9.length * 11) / 10) {
        this.arm9Compressed = true;
        const compLenBytes = new Uint8Array(4);
        writeU32LE(compLenBytes, 0, arm9.length + this.arm9RamOffset);
        const found = searchBytes(arm9, compLenBytes);
        if (found.length === 1) {
          this.arm9SzOffset = found[0];
        } else {
          throw new Error('No se pudo localizar el offset de tamaño de ARM9 (ROM posiblemente corrupta)');
        }
      }
    }

    if (this.arm9Compressed) {
      arm9 = blzDecode(arm9);
    }

    this.arm9Data = arm9.slice();
    return arm9;
  }

  public writeARM9(arm9: Uint8Array): void {
    if (!this.arm9Open) {
      this.getARM9();
    }
    this.arm9Changed = true;
    this.arm9Data = arm9.slice();
  }

  public save(): Uint8Array {
    const headerSize = readU32LE(this.base, 0x84);
    const oldArm9Offset = readU32LE(this.base, 0x20);
    let arm9Size = readU32LE(this.base, 0x2c);

    // Prepare ARM9 block
    let arm9Block: Uint8Array;
    if (this.arm9Open && this.arm9Changed && this.arm9Data) {
      let encoded = this.arm9Data;
      if (this.arm9Compressed) {
        encoded = blzEncode(encoded, true);
        if (this.arm9SzOffset > 0) {
          writeU32LE(encoded, this.arm9SzOffset, encoded.length + this.arm9RamOffset);
        }
      }
      arm9Size = encoded.length;
      if (this.arm9HasFooter && this.arm9Footer) {
        arm9Block = new Uint8Array(encoded.length + this.arm9Footer.length);
        arm9Block.set(encoded, 0);
        arm9Block.set(this.arm9Footer, encoded.length);
      } else {
        arm9Block = encoded;
      }
    } else {
      arm9Block = this.base.subarray(oldArm9Offset, oldArm9Offset + arm9Size + 12);
    }

    const arm9Offset = alignUp(headerSize);
    const arm9OvlOffset = arm9Offset + arm9Block.length;
    const arm9OvlSize = this.overlays.length * 32;

    const arm7Offset = alignUp(arm9OvlOffset + arm9OvlSize);
    const oldArm7Offset = readU32LE(this.base, 0x30);
    const arm7Size = readU32LE(this.base, 0x3c);

    const arm7OvlOffset = arm7Offset + arm7Size;
    const oldArm7OvlOffset = readU32LE(this.base, 0x58);
    const arm7OvlSize = readU32LE(this.base, 0x5c);

    const bannerOffset = alignUp(arm7OvlOffset + arm7OvlSize);
    const oldBannerOffset = readU32LE(this.base, 0x68);
    const bannerSize = 0x840;

    const fntOffset = alignUp(bannerOffset + bannerSize);
    const oldFntOffset = readU32LE(this.base, 0x40);
    const fntSize = readU32LE(this.base, 0x44);

    const fatOffset = alignUp(fntOffset + fntSize);
    const fatSize = this.fat.length;
    const fileCount = Math.floor(fatSize / 8);

    // Pre-resolve every file/overlay chunk and compute exact final size in one pass
    const chunks: { offset: number; data: Uint8Array }[] = new Array(fileCount);
    const newFat = new Uint8Array(fatSize);
    const newY9 = new Uint8Array(arm9OvlSize);

    let cursor = fatOffset + fatSize;
    for (let fid = 0; fid < fileCount; fid++) {
      const fileOffset = alignUp(cursor);
      let chunk: Uint8Array | null = null;

      const fEntry = this.filesById.get(fid);
      if (fEntry && fEntry.overrideData) {
        chunk = fEntry.overrideData;
      }

      const ovl = this.overlaysByFileId.get(fid);
      if (ovl) {
        if (ovl.overrideData) {
          let ovlBytes: Uint8Array = ovl.overrideData;
          if (ovl.decompressed) {
            ovlBytes = blzEncode(ovlBytes, false);
            ovl.compressedSize = ovlBytes.length;
          }
          chunk = ovlBytes;
        }
        const yOff = ovl.overlayId * 32;
        writeU32LE(newY9, yOff, ovl.overlayId);
        writeU32LE(newY9, yOff + 4, ovl.ramAddress);
        writeU32LE(newY9, yOff + 8, ovl.ramSize);
        writeU32LE(newY9, yOff + 12, ovl.bssSize);
        writeU32LE(newY9, yOff + 16, ovl.staticStart);
        writeU32LE(newY9, yOff + 20, ovl.staticEnd);
        writeU32LE(newY9, yOff + 24, fid);
        writeU24LE(newY9, yOff + 28, ovl.compressedSize);
        newY9[yOff + 31] = ovl.compressFlag & 0xff;
      }

      if (!chunk) {
        const origStart = readU32LE(this.fat, fid * 8);
        const origEnd = readU32LE(this.fat, fid * 8 + 4);
        chunk = this.base.subarray(origStart, origEnd);
      }

      chunks[fid] = { offset: fileOffset, data: chunk };
      writeU32LE(newFat, fid * 8, fileOffset);
      writeU32LE(newFat, fid * 8 + 4, fileOffset + chunk.length);
      cursor = fileOffset + chunk.length;
    }

    const appEndOffset = (cursor + 3) & ~3;
    const out = new Uint8Array(appEndOffset);

    // Write header + system regions
    out.set(this.base.subarray(0, headerSize), 0);
    out.set(arm9Block, arm9Offset);
    out.set(newY9, arm9OvlOffset);
    out.set(this.base.subarray(oldArm7Offset, oldArm7Offset + arm7Size), arm7Offset);
    out.set(this.base.subarray(oldArm7OvlOffset, oldArm7OvlOffset + arm7OvlSize), arm7OvlOffset);
    out.set(this.base.subarray(oldBannerOffset, oldBannerOffset + bannerSize), bannerOffset);
    out.set(this.base.subarray(oldFntOffset, oldFntOffset + fntSize), fntOffset);
    out.set(newFat, fatOffset);

    for (let fid = 0; fid < fileCount; fid++) {
      out.set(chunks[fid].data, chunks[fid].offset);
    }

    // Device capacity power-of-2 calculation (same as ndstool / UPR-ZX)
    let capSize = appEndOffset;
    capSize |= capSize >>> 16;
    capSize |= capSize >>> 8;
    capSize |= capSize >>> 4;
    capSize |= capSize >>> 2;
    capSize |= capSize >>> 1;
    capSize++;
    if (capSize <= 128 * 1024) capSize = 128 * 1024;
    let devcap = -18;
    let x = capSize;
    while (x !== 0) {
      x >>>= 1;
      devcap++;
    }
    const deviceCap = devcap < 0 ? 0 : devcap;

    // Update header pointers
    writeU32LE(out, 0x20, arm9Offset);
    writeU32LE(out, 0x2c, arm9Size);
    writeU32LE(out, 0x30, arm7Offset);
    writeU32LE(out, 0x3c, arm7Size);
    writeU32LE(out, 0x40, fntOffset);
    writeU32LE(out, 0x48, fatOffset);
    writeU32LE(out, 0x50, arm9OvlOffset);
    writeU32LE(out, 0x58, arm7OvlOffset);
    writeU32LE(out, 0x68, bannerOffset);
    writeU32LE(out, 0x80, appEndOffset);
    out[0x14] = deviceCap & 0xff;

    // Recalculate NDS header CRC16
    const headerCrc = crc16(out, 0, 0x15e);
    writeU16LE(out, 0x15e, headerCrc);

    return out;
  }
}
