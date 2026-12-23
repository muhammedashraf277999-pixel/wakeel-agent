import { bytes } from './platform'

/** One scene, already encoded: the size of each picture, which ones stand alone, and how to read them. */
export type Reel = { size: number[]; key: number[]; desc: Uint8Array; data: Uint8Array }
export type Track = { opus: boolean; size: number[]; desc: Uint8Array; data: Uint8Array }
const u8 = (...n: number[]) => Uint8Array.from(n), u16 = (n: number) => u8(n >> 8 & 255, n & 255), u32 = (n: number) => u8(n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255)
const join = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { o.set(x, at); at += x.length } return o }
const box = (name: string, ...p: Uint8Array[]) => { const b = join(...p); return join(u32(b.length + 8), bytes(name), b) }
const full = (name: string, flags: number, ...p: Uint8Array[]) => box(name, u32(flags), ...p)
const nums = (l: number[]) => { const o = new Uint8Array(l.length * 4), v = new DataView(o.buffer); l.forEach((n, i) => v.setUint32(i * 4, n)); return o }
const zeros = (n: number) => new Uint8Array(n), MATRIX = nums([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000])

/** Joins scenes and their sound into one MP4 that starts playing before it is fully read. */
export function mp4(W: number, H: number, fps: number, reels: Reel[], sound: Track | null): Uint8Array {
  const descs: Uint8Array[] = [], kind = (d: Uint8Array) => { const i = descs.findIndex(x => x.length === d.length && x.every((b, j) => b === d[j])); return i < 0 ? descs.push(d) : i + 1 }
  const pics = reels.flatMap(r => { const k = kind(r.desc); let at = 0; return r.size.map((n, i) => { const o = { data: r.data.subarray(at, at + n), key: r.key[i] === 1, k }; at += n; return o }) })
  const per = sound?.opus ? 960 : 1024, RATE = 48000, bits: Uint8Array[] = []; if (sound) { let at = 0; for (const n of sound.size) { bits.push(sound.data.subarray(at, at + n)); at += n } }
  // About a second of pictures, then its sound, so a player never has to jump far.
  type Chunk = { n: number; k: number; at: number }; const va: Chunk[] = [], sa: Chunk[] = [], body: Uint8Array[] = []; let at = 0, a = 0
  const put = (l: Uint8Array[], to: Chunk[], k: number) => { if (!l.length) return; to.push({ n: l.length, k, at }); for (const x of l) { body.push(x); at += x.length } }
  for (let i = 0; i < pics.length;) { let j = i; while (j < pics.length && j - i < fps && pics[j].k === pics[i].k) j++; put(pics.slice(i, j).map(p => p.data), va, pics[i].k); i = j; const end = i < pics.length ? Math.min(bits.length, Math.ceil(i / fps * RATE / per)) : bits.length; put(bits.slice(a, end), sa, 1); a = end }
  const TS = fps * 1000, dur = pics.length / fps, table = (chunks: Chunk[], start: number) => {
    const same: number[] = []; chunks.forEach((c, i) => { if (!i || c.n !== chunks[i - 1].n || c.k !== chunks[i - 1].k) same.push(i + 1, c.n, c.k) })
    return [full('stsc', 0, u32(same.length / 3), nums(same)), full('stco', 0, u32(chunks.length), nums(chunks.map(c => c.at + start)))]
  }
  const trak = (id: number, w: number, h: number, scale: number, len: number, type: string, name: string, head: Uint8Array, stbl: Uint8Array[]) => box('trak',
    full('tkhd', 3, u32(0), u32(0), u32(id), u32(0), u32(Math.round(dur * 1000)), zeros(8), u16(0), u16(id === 2 ? 1 : 0), u16(id === 2 ? 0x100 : 0), u16(0), MATRIX, u32(w * 65536), u32(h * 65536)),
    box('mdia', full('mdhd', 0, u32(0), u32(0), u32(scale), u32(len), u16(0x55c4), u16(0)), full('hdlr', 0, u32(0), bytes(type), zeros(12), bytes(`${name}\0`)),
      box('minf', head, box('dinf', full('dref', 0, u32(1), full('url ', 1))), box('stbl', ...stbl))))
  const avc = descs.map(d => box('avc1', zeros(6), u16(1), zeros(16), u16(W), u16(H), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(24), u16(0xffff), box('avcC', d)))
  const tag = (n: number, ...p: Uint8Array[]) => { const b = join(...p); return join(u8(n, 0x80, 0x80, 0x80, b.length), b) }
  const audio = () => {
    const base = [zeros(6), u16(1), zeros(8), u16(2), u16(16), u32(0), u32(RATE * 65536)]
    if (!sound!.opus) return box('mp4a', ...base, full('esds', 0, tag(3, u16(0), u8(0), tag(4, u8(0x40, 0x15), zeros(3), u32(128000), u32(128000), tag(5, sound!.desc.length ? sound!.desc : u8(0x11, 0x90))), tag(6, u8(2)))))
    const skip = sound!.desc.length >= 12 ? sound!.desc[10] | sound!.desc[11] << 8 : 312
    return box('Opus', ...base, box('dOps', u8(0, 2), u16(skip), u32(RATE), u16(0), u8(0)))
  }
  const moov = (start: number) => box('moov', full('mvhd', 0, u32(0), u32(0), u32(1000), u32(Math.round(dur * 1000)), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(3)),
    trak(1, W, H, TS, pics.length * 1000, 'vide', 'Video', full('vmhd', 1, zeros(8)), [full('stsd', 0, u32(avc.length), ...avc), full('stts', 0, u32(1), nums([pics.length, 1000])), full('stss', 0, u32(pics.filter(p => p.key).length), nums(pics.flatMap((p, i) => (p.key ? [i + 1] : [])))), full('stsz', 0, u32(0), u32(pics.length), nums(pics.map(p => p.data.length))), ...table(va, start)]),
    ...(sound ? [trak(2, 0, 0, RATE, bits.length * per, 'soun', 'Sound', full('smhd', 0, u32(0)), [full('stsd', 0, u32(1), audio()), full('stts', 0, u32(1), nums([bits.length, per])), full('stsz', 0, u32(0), u32(bits.length), nums(sound.size)), ...table(sa, start)])] : []))
  const type = box('ftyp', bytes('isom'), u32(0x200), bytes('isomiso2avc1mp41')), start = type.length + moov(0).length + 8
  return join(type, moov(start), u32(at + 8), bytes('mdat'), ...body)
}
