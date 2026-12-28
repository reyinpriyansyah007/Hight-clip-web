const videoFile = document.getElementById("videoFile");
const videoPreview = document.getElementById("videoPreview");
const statusEl = document.getElementById("status");
const outputEl = document.getElementById("output");
const thumbsEl = document.getElementById("thumbs");

videoFile.addEventListener("change", () => {
  const file = videoFile.files?.[0];
  if (!file) return;
  videoPreview.src = URL.createObjectURL(file);
});

function parseSec(ts) {
  const parts = String(ts || "00:00").split(":").map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

async function captureFrame(sec) {
  if (!videoPreview.src) return null;
  return new Promise((resolve) => {
    const onSeeked = () => {
      videoPreview.removeEventListener("seeked", onSeeked);
      const c = document.createElement("canvas");
      c.width = videoPreview.videoWidth || 1080;
      c.height = videoPreview.videoHeight || 1920;
      c.getContext("2d").drawImage(videoPreview, 0, 0, c.width, c.height);
      resolve(c);
    };
    videoPreview.addEventListener("seeked", onSeeked);
    videoPreview.currentTime = Math.max(0, sec);
  });
}

async function renderCover916(clip, idx) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");

  const frame = await captureFrame(parseSec(clip.start));
  if (frame) {
    const scale = Math.max(canvas.width / frame.width, canvas.height / frame.height);
    const w = frame.width * scale;
    const h = frame.height * scale;
    ctx.drawImage(frame, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, 1920);
    grad.addColorStop(0, "#1f2937");
    grad.addColorStop(1, "#090d16");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);
  }

  const overlay = ctx.createLinearGradient(0, 900, 0, 1920);
  overlay.addColorStop(0, "rgba(0,0,0,0)");
  overlay.addColorStop(1, "rgba(0,0,0,0.92)");
  ctx.fillStyle = overlay;
  ctx.fillRect(0, 0, 1080, 1920);

  ctx.fillStyle = "#ff2e63";
  ctx.fillRect(64, 90, 290, 74);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 40px sans-serif";
  ctx.fillText(`CLIP #${idx + 1} • ${clip.grade || "A"}`, 88, 141);

  ctx.font = "bold 76px sans-serif";
  const text = (clip.hook || "HOOK UTAMA").slice(0, 46);
  ctx.fillText(text, 64, 1520, 952);

  ctx.fillStyle = "#fde047";
  ctx.font = "bold 44px sans-serif";
  ctx.fillText(`SKOR ${clip.score ?? 90}/100  |  ${clip.start || "00:00"} - ${clip.end || "00:45"}`, 64, 1640);

  const card = document.createElement("div");
  card.className = "thumb-card";
  card.appendChild(canvas);

  const link = document.createElement("a");
  link.textContent = `Unduh Cover #${idx + 1} (PNG)`;
  link.href = canvas.toDataURL("image/png");
  link.download = `high-clip-${idx + 1}.png`;
  link.style.display = "block";
  link.style.marginTop = "8px";
  link.style.color = "#58a6ff";
  card.appendChild(link);
  thumbsEl.appendChild(card);
}

document.getElementById("btnDemoThumb").addEventListener("click", async () => {
  thumbsEl.innerHTML = "";
  statusEl.textContent = "Membuat cover contoh 9:16...";
  await renderCover916({ start: "00:15", end: "01:00", hook: "JANGAN LAKUKAN INI!", score: 92, grade: "A" }, 0);
  statusEl.textContent = "Selesai.";
});

document.getElementById("btnAnalyze").addEventListener("click", async () => {
  const apiKey = document.getElementById("apiKey").value.trim();
  const ytUrl = document.getElementById("ytUrl").value.trim();
  const transcript = document.getElementById("transcript").value.trim();

  if (!transcript) {
    outputEl.innerHTML = "<p>Transkrip belum tersedia. Kirimkan file video atau transkrip ber-timestamp agar timestamp tidak dikarang.</p>";
    return;
  }
  if (!apiKey) {
    statusEl.textContent = "Masukkan Gemini API Key terlebih dahulu.";
    return;
  }

  statusEl.textContent = "Menganalisis 15 clip...";
  thumbsEl.innerHTML = "";

  const prompt = `
Anda adalah HIGH CLIP - AUTO VIDEO BREAKDOWN SYSTEM.
Sumber YouTube: ${ytUrl || "Tidak dicantumkan"}
Aturan: Jangan mengarang timestamp/dialog. Jika transkrip kurang lengkap, jelaskan keterbatasannya.
Bobot nilai (total 100): Hook 15, Inti 15, Kalimat menarik 10, Emosional 15, Edukasi/hiburan 10, Engagement 10, Viral/FYP 15, Alur cerita 10.
Kategori: 90-100 A, 80-89 B, 70-79 C, <70 D.
Kembalikan JSON valid saja:
{
  "summary": "ringkasan A-B",
  "report_markdown": "laporan lengkap A-J",
  "clips": [
    {"start":"00:00","end":"00:45","hook":"...","score":90,"grade":"A"}
  ]
}
Transkrip:
${transcript.slice(0, 120000)}
`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" }
      })
    }
  );
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";

  try {
    const parsed = JSON.parse(raw);
    outputEl.innerHTML = `<pre style="white-space:pre-wrap">${parsed.report_markdown || raw}</pre>`;
    for (let i = 0; i < (parsed.clips || []).slice(0, 15).length; i++) {
      await renderCover916(parsed.clips[i], i);
    }
    statusEl.textContent = "Analisis & thumbnail selesai.";
  } catch {
    outputEl.innerHTML = `<pre style="white-space:pre-wrap">${raw}</pre>`;
    statusEl.textContent = "Output diterima (format non-JSON).";
  }
});
