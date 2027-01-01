export const rate = 16000;

/** Runs in the audio thread: tenths of a second, in one channel. */
const tap = `registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.part = new Float32Array(${rate / 10}); this.at = 0; }
  process([input]) {
    const sound = input[0];
    if (!sound) { return true; }
    for (let i = 0; i < sound.length; i += 1) {
      this.part[this.at++] = sound[i];
      if (this.at === this.part.length) { this.port.postMessage(this.part, [this.part.buffer]); this.part = new Float32Array(${rate / 10}); this.at = 0; }
    }
    return true;
  }
});`;

export type Listening = { stop(): Promise<void> };

/** The microphone until `stop`. `onLost` says that it went away by itself. */
export async function listen(onSound: (sound: Float32Array) => void, onLost: () => void): Promise<Listening> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const quiet = () => { for (const track of stream.getTracks()) { track.stop(); } };
  // the browser brings the microphone's own rate to this one
  const context = new AudioContext({ sampleRate: rate });
  try {
    const url = URL.createObjectURL(new Blob([tap], { type: 'text/javascript' }));
    await context.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(context, 'tap', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
    node.port.onmessage = ({ data }) => onSound(data);
    context.createMediaStreamSource(stream).connect(node);
    await context.resume();
    stream.getAudioTracks()[0]?.addEventListener('ended', onLost);
    return {
      async stop() {
        quiet();
        // what the audio thread has sent is still on its way
        await new Promise((done) => setTimeout(done, 60));
        node.port.onmessage = null;
        await context.close();
      },
    };
  } catch (error) {
    quiet();
    await context.close();
    throw error;
  }
}

/** A recording in any format this browser plays, in one channel. */
export async function decoded(file: Blob): Promise<Float32Array> {
  const buffer = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await file.arrayBuffer());
  const mixed = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const sound = buffer.getChannelData(channel);
    for (let i = 0; i < mixed.length; i += 1) { mixed[i]! += sound[i]! / buffer.numberOfChannels; }
  }
  return mixed;
}

export const loudness = (sound: Float32Array) => Math.min(1, Math.sqrt(sound.reduce((sum, value) => sum + value * value, 0) / sound.length) * 8);
