const btnRecord = document.getElementById('btn-record');
const fileInput = document.getElementById('file-input');
const statusEl = document.getElementById('status');
const progressBar = document.getElementById('progress-bar');
const outputEl = document.getElementById('output');
const audioPreview = document.getElementById('audio-preview');

const worker = new Worker(new URL('./worker.js', import.meta.url), {
  type: 'module',
});

let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;

worker.addEventListener('message', (event) => {
  const data = event.data;

  if (data.status === 'progress') {
    progressBar.style.display = 'block';
    progressBar.value = data.progress || 0;
    statusEl.textContent = `Baixando modelo (${data.file}): ${Math.round(data.progress || 0)}%`;
  } else if (data.status === 'ready') {
    progressBar.style.display = 'none';
  } else if (data.status === 'transcribing') {
    progressBar.style.display = 'none';
    statusEl.textContent = 'Transcrevendo áudio...';
  } else if (data.status === 'complete') {
    statusEl.textContent = 'Concluído!';
    outputEl.value = data.text || '(Nenhum texto reconhecido no áudio)';
    setControlsDisabled(false);
  } else if (data.status === 'error') {
    progressBar.style.display = 'none';
    statusEl.textContent = `Erro no modelo: ${data.message}`;
    setControlsDisabled(false);
  }
});

worker.addEventListener('error', (err) => {
  statusEl.textContent = `Erro fatal no Worker: ${err.message}`;
  setControlsDisabled(false);
});

function setControlsDisabled(disabled) {
  btnRecord.disabled = disabled;
  fileInput.disabled = disabled;
}

async function decodeAudioTo16kHz(audioBlob) {
  const arrayBuffer = await audioBlob.arrayBuffer();
  const audioContext = new AudioContext({ sampleRate: 16000 });
  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
  await audioContext.close();

  if (audioBuffer.numberOfChannels > 1) {
    const left = audioBuffer.getChannelData(0);
    const right = audioBuffer.getChannelData(1);
    const mono = new Float32Array(left.length);
    for (let i = 0; i < left.length; i++) {
      mono[i] = (left[i] + right[i]) / 2;
    }
    return mono;
  }

  return audioBuffer.getChannelData(0);
}

async function processAudio(blob) {
  setControlsDisabled(true);
  statusEl.textContent = 'Preparando áudio...';
  try {
    const float32Audio = await decodeAudioTo16kHz(blob);
    worker.postMessage({ audio: float32Audio }, [float32Audio.buffer]);
  } catch (err) {
    statusEl.textContent = `Erro ao decodificar áudio: ${err.message}`;
    setControlsDisabled(false);
  }
}

fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) {
    audioPreview.style.display = 'block';
    audioPreview.src = URL.createObjectURL(file);
    processAudio(file);
  }
});

btnRecord.addEventListener('click', async () => {
  if (!isRecording) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      audioChunks = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        stream.getTracks().forEach((track) => track.stop());

        audioPreview.style.display = 'block';
        audioPreview.src = URL.createObjectURL(audioBlob);

        processAudio(audioBlob);
      };

      mediaRecorder.start();
      isRecording = true;
      btnRecord.textContent = '⏹️ Parar Gravação';
      btnRecord.classList.add('recording');
      statusEl.textContent = 'Gravando... Fale agora.';
    } catch (err) {
      statusEl.textContent = `Erro ao acessar microfone: ${err.message}`;
    }
  } else {
    mediaRecorder.stop();
    isRecording = false;
    btnRecord.textContent = '🎙️ Gravar Microfone';
    btnRecord.classList.remove('recording');
  }
});