const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");
const ffprobePath = require("ffprobe-static").path;

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);

function probeDurationSeconds(audioPath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(audioPath, (error, metadata) => {
      if (error) {
        reject(error);
        return;
      }
      const duration = Number(metadata?.format?.duration || 0);
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error("Unable to determine audio duration."));
        return;
      }
      resolve(duration);
    });
  });
}

function encodeSlideMovie({
  imagePath,
  audioPath,
  outputPath,
  width = 1080,
  height = 1920,
  preDelayMs = 1000,
  postDelayMs = 1000,
}) {
  return new Promise(async (resolve, reject) => {
    try {
      const audioSeconds = await probeDurationSeconds(audioPath);
      const totalSeconds = audioSeconds + preDelayMs / 1000 + postDelayMs / 1000;
      const preDelay = Math.max(0, Number(preDelayMs || 0));
      const postDelaySeconds = Math.max(0, Number(postDelayMs || 0)) / 1000;
      const audioFilter = `adelay=${preDelay}|${preDelay},apad=pad_dur=${postDelaySeconds.toFixed(3)},atrim=0:${totalSeconds.toFixed(3)}`;

      ffmpeg()
        .addInput(imagePath)
        .inputOptions(["-loop 1"])
        .addInput(audioPath)
        .complexFilter([`[1:a]${audioFilter}[aud]`])
        .outputOptions([
          "-map 0:v:0",
          "-map [aud]",
          "-c:v libx264",
          "-preset medium",
          "-pix_fmt yuv420p",
          `-vf scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`,
          "-c:a aac",
          "-b:a 192k",
          `-t ${totalSeconds.toFixed(3)}`,
          "-movflags +faststart",
          "-shortest",
        ])
        .on("end", () => resolve({ ok: true, durationSeconds: totalSeconds }))
        .on("error", (error) => reject(error))
        .save(outputPath);
    } catch (error) {
      reject(error);
    }
  });
}

module.exports = {
  encodeSlideMovie,
};
