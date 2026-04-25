const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const OpenAI = require("openai");

const VOICES = ["alloy", "ash", "coral", "echo", "fable", "onyx", "nova", "sage", "shimmer"];

async function synthesizeSpeech({ apiKey, voice, script }) {
  if (!apiKey) {
    throw new Error("Missing OpenAI API key. Add your key in settings.");
  }
  if (!script || !script.trim()) {
    throw new Error("This slide does not include script text.");
  }

  const client = new OpenAI({ apiKey });
  const response = await client.audio.speech.create({
    model: "gpt-4o-mini-tts",
    voice: voice || "alloy",
    input: script.trim(),
    format: "mp3",
  });

  const audioBuffer = Buffer.from(await response.arrayBuffer());
  const audioPath = path.join(os.tmpdir(), `slidemaker-${Date.now()}.mp3`);
  await fs.writeFile(audioPath, audioBuffer);
  return audioPath;
}

module.exports = {
  VOICES,
  synthesizeSpeech,
};
