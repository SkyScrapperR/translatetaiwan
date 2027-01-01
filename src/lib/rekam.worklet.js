/** Meneruskan suara mikrofon ke aplikasi dalam potongan 0,1 detik. */
class Rekam extends AudioWorkletProcessor {
  constructor() {
    super()
    this.isi = new Float32Array(Math.round(sampleRate / 10))
    this.n = 0
  }
  process([masuk]) {
    const k = masuk[0]
    if (!k) return true
    for (let i = 0; i < k.length; i++) {
      this.isi[this.n++] = k[i]
      if (this.n === this.isi.length) {
        this.port.postMessage(this.isi, [this.isi.buffer])
        this.isi = new Float32Array(this.n)
        this.n = 0
      }
    }
    return true
  }
}
registerProcessor('rekam', Rekam)
