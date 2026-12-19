(function () {
  const form = document.getElementById("predict-form");
  if (!form) return;
  const fileInput = document.getElementById("file");
  const dropzone = document.getElementById("dropzone");
  const dzEmpty = document.getElementById("dz-empty");
  const dzPreview = document.getElementById("dz-preview");
  const fileLabel = document.getElementById("file-label");
  const fileLabelWrap = document.getElementById("file-label-wrap");
  const clearBtn = document.getElementById("clear-file");
  const preview = document.getElementById("preview");
  const errorEl = document.getElementById("error");
  const submit = document.getElementById("submit");
  const submitLabel = submit.querySelector(".btn-label");
  const placeholder = document.getElementById("placeholder");
  const resultBody = document.getElementById("result-body");
  const maxBytes = window.BTD_MAX_BYTES || 8 * 1024 * 1024;
  const GAUGE_LENGTH = 326.73;
  let previewUrl = null;

  function showError(message) {
    errorEl.textContent = message;
    errorEl.classList.remove("hidden");
  }

  function setFile(file) {
    errorEl.classList.add("hidden");
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (!file) {
      previewUrl = null;
      fileInput.value = "";
      preview.removeAttribute("src");
      dzPreview.classList.add("hidden");
      dzEmpty.classList.remove("hidden");
      fileLabelWrap.classList.add("hidden");
      return;
    }
    previewUrl = URL.createObjectURL(file);
    preview.src = previewUrl;
    fileLabel.textContent = file.name + " · " + (file.size / 1024).toFixed(0) + " KB";
    dzEmpty.classList.add("hidden");
    dzPreview.classList.remove("hidden");
    fileLabelWrap.classList.remove("hidden");
  }

  fileInput.addEventListener("change", () => setFile(fileInput.files[0]));
  clearBtn.addEventListener("click", () => setFile(null));

  ["dragenter", "dragover"].forEach((name) =>
    dropzone.addEventListener(name, (e) => {
      e.preventDefault();
      dropzone.classList.add("drag");
    })
  );
  ["dragleave", "drop"].forEach((name) =>
    dropzone.addEventListener(name, (e) => {
      e.preventDefault();
      dropzone.classList.remove("drag");
    })
  );
  dropzone.addEventListener("drop", (e) => {
    const file = e.dataTransfer && e.dataTransfer.files[0];
    if (!file) return;
    if (!/^image\/(jpeg|png)$/.test(file.type)) return showError("Please drop a JPEG or PNG image.");
    const transfer = new DataTransfer();
    transfer.items.add(file);
    fileInput.files = transfer.files;
    setFile(file);
  });

  const camOpacity = document.getElementById("cam-opacity");
  const camOverlay = document.getElementById("cam-overlay");
  camOpacity.addEventListener("input", () => {
    camOverlay.style.opacity = camOpacity.value / 100;
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorEl.classList.add("hidden");
    const file = fileInput.files[0];
    if (!file) return showError("Please choose an image first.");
    if (file.size > maxBytes) return showError("File is too large.");

    const body = new FormData();
    body.append("file", file);
    body.append("model", document.getElementById("model").value);
    body.append("explain", document.getElementById("explain").checked ? "true" : "false");

    submit.disabled = true;
    submit.classList.add("loading");
    submitLabel.textContent = "Analysing…";
    dropzone.classList.add("scanning");
    const started = performance.now();
    try {
      const response = await fetch("/api/predict", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Request failed");
      // Keep the scan animation visible long enough to be perceived.
      const wait = 900 - (performance.now() - started);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      render(data);
    } catch (err) {
      showError(err.message);
    } finally {
      submit.disabled = false;
      submit.classList.remove("loading");
      submitLabel.textContent = "Analyse scan";
      dropzone.classList.remove("scanning");
    }
  });

  function render(data) {
    const positive = Boolean(data.tumor_detected);
    const cls = positive ? "positive" : "negative";
    const clamp = (v) => Math.min(Math.max(v, 0), 1);
    const score = clamp(data.score);

    const card = document.getElementById("verdict-card");
    card.className = "verdict-card " + cls;
    const verdict = document.getElementById("verdict");
    verdict.textContent = positive ? "Tumor detected by the model" : "No tumor detected by the model";
    verdict.className = "verdict " + cls;
    document.getElementById("verdict-sub").textContent =
      "Model " + data.model.name + " · threshold " + data.threshold.toFixed(3);
    document.getElementById("gauge-value").textContent = (score * 100).toFixed(1) + "%";

    placeholder.classList.add("hidden");
    resultBody.classList.remove("hidden");

    const gaugeFill = document.getElementById("gauge-fill");
    const scoreFill = document.getElementById("score-fill");
    gaugeFill.style.strokeDashoffset = GAUGE_LENGTH;
    scoreFill.style.width = "0%";
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        gaugeFill.style.strokeDashoffset = GAUGE_LENGTH * (1 - score);
        scoreFill.style.width = (score * 100).toFixed(1) + "%";
        scoreFill.style.setProperty("--bar-w", (10000 / Math.max(score * 100, 1)).toFixed(1) + "%");
      })
    );
    document.getElementById("score-threshold").style.left = (clamp(data.threshold) * 100).toFixed(1) + "%";
    document.getElementById("score-text").textContent =
      "Model score " + data.score.toFixed(3) + " (threshold " + data.threshold.toFixed(3) + "). " + data.score_note;
    document.getElementById("meta").textContent = "Model: " + data.model.name + " v" + data.model.version;

    const cam = document.getElementById("cam");
    const note = document.getElementById("cam-note");
    if (data.explainability) {
      document.getElementById("cam-input").src = "data:image/png;base64," + data.explainability.input_png_base64;
      document.getElementById("cam-overlay").src = "data:image/png;base64," + data.explainability.overlay_png_base64;
      note.textContent = data.explainability.note;
      cam.classList.remove("hidden");
      note.classList.remove("hidden");
    } else {
      cam.classList.add("hidden");
      note.classList.add("hidden");
    }
    document.getElementById("result").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
})();
