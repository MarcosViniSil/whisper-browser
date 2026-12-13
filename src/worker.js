import { pipeline } from '@huggingface/transformers';

class TranscriptionPipeline {
  static task = 'automatic-speech-recognition';
  // whisper-small entende muito melhor o português do que o tiny ou base
  static model = 'onnx-community/whisper-small';
  static instance = null;

  static async getInstance(progress_callback = null) {
    if (this.instance === null) {
      const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;

      this.instance = await pipeline(this.task, this.model, {
        device: hasWebGPU ? 'webgpu' : 'wasm',
        dtype: hasWebGPU
          ? {
              encoder_model: 'fp32',
              decoder_model_merged: 'q4',
            }
          : 'q8',
        progress_callback,
      });
    }
    return this.instance;
  }
}

self.addEventListener('message', async (event) => {
  const { audio } = event.data;

  try {
    const transcriber = await TranscriptionPipeline.getInstance((data) => {
      self.postMessage(data);
    });

    self.postMessage({ status: 'transcribing' });

    const output = await transcriber(audio, {
      language: 'pt',
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5,
    });

    self.postMessage({
      status: 'complete',
      text: output.text.trim(),
    });
  } catch (error) {
    self.postMessage({
      status: 'error',
      message: error.message,
    });
  }
});