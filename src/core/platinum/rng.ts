// Deterministic seeded PRNG (FNV-1a hash + Mulberry32) for reproducible seeds across mobile & desktop

export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 0x9e3779b9;
}

export function generateRandomSeed(): string {
  const words = [
    'GIRATINA', 'CINTIA', 'SINNOH', 'PLATINO', 'LUCARIO', 'GARCHOMP',
    'DARKRAI', 'SHAYMIN', 'DIALGA', 'PALKIA', 'ROTOM', 'LUXRAY',
    'INFERNAPE', 'EMPOLEON', 'TORTERRA', 'TOGEKISS', 'WEAVILE', 'ELECTIVIRE',
  ];
  const w = words[Math.floor(Math.random() * words.length)];
  const n = Math.floor(100000 + Math.random() * 900000);
  return `${w}-${n}`;
}

export class SeededRng {
  private state: number;

  constructor(seed: string | number) {
    this.state = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  }

  public next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public nextInt(maxExclusive: number): number {
    if (maxExclusive <= 1) return 0;
    return Math.floor(this.next() * maxExclusive);
  }

  public range(minInclusive: number, maxInclusive: number): number {
    if (maxInclusive <= minInclusive) return minInclusive;
    return minInclusive + this.nextInt(maxInclusive - minInclusive + 1);
  }

  public chance(probability: number): boolean {
    return this.next() < probability;
  }

  public pick<T>(arr: readonly T[]): T {
    return arr[this.nextInt(arr.length)];
  }

  public shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.nextInt(i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }
}
