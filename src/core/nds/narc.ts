// Nintendo DS NARC Archive reader & writer (ported from UPR-ZX NARCArchive.java)

const textDecoder = new TextDecoder('ascii');
const textEncoder = new TextEncoder();

function readU16(data: Uint8Array, off: number): number {
  return data[off] | (data[off + 1] << 8);
}

function readU32(data: Uint8Array, off: number): number {
  return (
    (data[off] |
      (data[off + 1] << 8) |
      (data[off + 2] << 16) |
      (data[off + 3] << 24)) >>>
    0
  );
}

function writeU16(data: Uint8Array, off: number, val: number): void {
  data[off] = val & 0xff;
  data[off + 1] = (val >>> 8) & 0xff;
}

function writeU32(data: Uint8Array, off: number, val: number): void {
  data[off] = val & 0xff;
  data[off + 1] = (val >>> 8) & 0xff;
  data[off + 2] = (val >>> 16) & 0xff;
  data[off + 3] = (val >>> 24) & 0xff;
}

export class NARCArchive {
  public files: Uint8Array[] = [];
  private filenames: (string | null)[] = [];
  private hasFilenames = false;

  constructor(data?: Uint8Array) {
    if (!data) return;

    const frames = this.readNitroFrames(data);
    const fatb = frames.get('FATB');
    const fntb = frames.get('FNTB');
    const fimg = frames.get('FIMG');

    if (!fatb || !fntb || !fimg) {
      throw new Error('Archivo NARC inválido (faltan frames FATB/FNTB/FIMG)');
    }

    const fileCount = readU32(fatb, 0);
    for (let i = 0; i < fileCount; i++) {
      const start = readU32(fatb, 4 + i * 8);
      const end = readU32(fatb, 8 + i * 8);
      this.files.push(fimg.slice(start, end));
    }

    const unk1 = readU32(fntb, 0);
    if (unk1 === 8) {
      this.hasFilenames = true;
      let offset = 8;
      for (let i = 0; i < fileCount; i++) {
        const fnLen = fntb[offset++];
        const name = textDecoder.decode(fntb.subarray(offset, offset + fnLen));
        offset += fnLen;
        this.filenames.push(name);
      }
    } else {
      this.hasFilenames = false;
      for (let i = 0; i < fileCount; i++) {
        this.filenames.push(null);
      }
    }
  }

  private readNitroFrames(data: Uint8Array): Map<string, Uint8Array> {
    const frameCount = readU16(data, 0x0e);
    let offset = 0x10;
    const frames = new Map<string, Uint8Array>();

    for (let i = 0; i < frameCount; i++) {
      const magic = String.fromCharCode(
        data[offset + 3],
        data[offset + 2],
        data[offset + 1],
        data[offset]
      );
      let frameSize = readU32(data, offset + 4);
      if (i === frameCount - 1 && offset + frameSize < data.length) {
        frameSize = data.length - offset;
      }
      frames.set(magic, data.subarray(offset + 8, offset + frameSize));
      offset += frameSize;
    }

    return frames;
  }

  public toBytes(): Uint8Array {
    let fimgPayload = 0;
    for (const f of this.files) {
      fimgPayload += Math.ceil(f.length / 4) * 4;
    }

    const fatbLen = 12 + this.files.length * 8;
    const fatb = new Uint8Array(fatbLen);
    fatb[0] = 0x42; // 'B'
    fatb[1] = 0x54; // 'T'
    fatb[2] = 0x41; // 'A'
    fatb[3] = 0x46; // 'F'
    writeU32(fatb, 4, fatbLen);
    writeU32(fatb, 8, this.files.length);

    const fimgLen = fimgPayload + 8;
    const fimg = new Uint8Array(fimgLen);
    fimg[0] = 0x47; // 'G'
    fimg[1] = 0x4d; // 'M'
    fimg[2] = 0x49; // 'I'
    fimg[3] = 0x46; // 'F'
    writeU32(fimg, 4, fimgLen);

    let offset = 0;
    for (let i = 0; i < this.files.length; i++) {
      const f = this.files[i];
      const aligned = Math.ceil(f.length / 4) * 4;
      fimg.set(f, offset + 8);
      for (let pad = f.length; pad < aligned; pad++) {
        fimg[offset + 8 + pad] = 0xff;
      }
      writeU32(fatb, 12 + i * 8, offset);
      writeU32(fatb, 16 + i * 8, offset + f.length);
      offset += aligned;
    }

    let fntbLen = 16;
    const encodedNames: Uint8Array[] = [];
    if (this.hasFilenames && this.filenames.length === this.files.length) {
      for (const name of this.filenames) {
        const enc = textEncoder.encode(name ?? '');
        encodedNames.push(enc);
        fntbLen += enc.length + 1;
      }
    }
    const fntb = new Uint8Array(fntbLen);
    fntb[0] = 0x42; // 'B'
    fntb[1] = 0x54; // 'T'
    fntb[2] = 0x4e; // 'N'
    fntb[3] = 0x46; // 'F'
    writeU32(fntb, 4, fntbLen);

    if (this.hasFilenames && encodedNames.length === this.files.length) {
      writeU32(fntb, 8, 8);
      writeU32(fntb, 12, 0x10000);
      let fOff = 16;
      for (const enc of encodedNames) {
        fntb[fOff++] = enc.length;
        fntb.set(enc, fOff);
        fOff += enc.length;
      }
    } else {
      writeU32(fntb, 8, 4);
      writeU32(fntb, 12, 0x10000);
    }

    const totalLen = 16 + fatbLen + fntbLen + fimgLen;
    const out = new Uint8Array(totalLen);
    out[0] = 0x4e; // 'N'
    out[1] = 0x41; // 'A'
    out[2] = 0x52; // 'R'
    out[3] = 0x43; // 'C'
    writeU16(out, 4, 0xfffe);
    writeU16(out, 6, 0x0100);
    writeU32(out, 8, totalLen);
    writeU16(out, 12, 0x10);
    writeU16(out, 14, 3);
    out.set(fatb, 16);
    out.set(fntb, 16 + fatbLen);
    out.set(fimg, 16 + fatbLen + fntbLen);

    return out;
  }
}
