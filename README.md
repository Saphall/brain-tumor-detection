# NeuroScan: Brain Tumor Detection from MRI

Deep-learning classifier that labels brain MRI slices as **tumor detected** or **no tumor detected**. It compares a custom CNN with VGG16 transfer learning, explains predictions with Grad-CAM, and serves them through a Flask web app and JSON API.

> **Research and educational use only.** This is not a medical device, has not been clinically validated and is not a substitute for a qualified medical professional. See the [model card](docs/MODEL_CARD.md) and [limitations](#limitations).

## Project structure

```text
brain-tumor-detection/
├── app/                           Flask web app
│   ├── templates/                 base, index, models, error pages
│   ├── static/                    style.css, app.js, theme.js
│   └── routes.py                  pages and JSON API
├── src/brain_tumor_detection/     core library
│   ├── data/                      ingestion, validation, preprocessing, datasets
│   ├── models/                    custom CNN, VGG16
│   ├── pipelines/                 training, tuning, MLflow tracking, inference
│   ├── evaluation/                metrics, plots, reports
│   └── explainability/            Grad-CAM
├── scripts/                       download_data, preprocess, train, tune, evaluate, predict
├── notebooks/                     EDA, preprocessing, CNN, VGG16, comparison
├── configs/config.yaml            all settings
├── tests/                         pytest suite (synthetic data only)
├── docs/                          model card and README images
├── artifacts/  data/              generated models, plots, datasets (git-ignored)
└── run.py  Dockerfile  pyproject.toml  uv.lock
```

## Demo

![Upload page](docs/images/home.png)

![Prediction with Grad-CAM overlay](docs/images/result.png)

![Model information page](docs/images/models.png)

## Features

- Custom CNN and two-stage VGG16 (feature extraction, then fine-tuning), compared with sensitivity, specificity, ROC/PR curves and bootstrap confidence intervals.
- Grad-CAM heatmaps with an adjustable overlay.
- Leakage-aware pipeline: duplicate-aware stratified splits, validation-only thresholds, seeded and config-driven runs, MLflow tracking.
- Flask app with drag-and-drop upload, dark/light theme, JSON API and Docker image. Uploads are processed in memory and never stored.

Based on the Kaggle notebook [Brain Tumor Detection v1.0 | CNN, VGG-16](https://www.kaggle.com/code/ruslankl/brain-tumor-detection-v1-0-cnn-vgg-16); the methodology issues it fixes are listed in [TASKS.md](TASKS.md).

## Quick start

Requires [uv](https://docs.astral.sh/uv/getting-started/installation/) and Python 3.10-3.12.

```bash
uv sync                                  # install locked dependencies
uv run python scripts/download_data.py   # Kaggle dataset (anonymous access works)
uv run python scripts/preprocess.py      # validate, preprocess, split
uv run python scripts/train.py --model all
uv run python run.py --debug             # http://127.0.0.1:5000
```

TensorFlow has no native-Windows GPU support, so training runs on CPU there (use WSL2 for a GPU). If TensorFlow fails with OpenBLAS memory errors, set `OPENBLAS_NUM_THREADS=1`.

## Dataset

[Brain MRI Images for Brain Tumor Detection](https://www.kaggle.com/datasets/navoneel/brain-mri-images-for-brain-tumor-detection) (Kaggle): 253 slices, 155 tumor and 98 normal. It has no stated licence or provenance, and the images are **not** included in this repository. Validation found 25 byte-identical duplicates, 33 near-duplicate groups (kept together when splitting), and metadata alone predicts the label with AUC 0.84 (a shortcut risk). See [notebook 01](notebooks/01_exploratory_data_analysis.ipynb).

## Results

Held-out test set (37 images), 95 % bootstrap intervals in brackets. Thresholds were chosen on validation data only.

| Model | Accuracy | Sensitivity | Specificity | ROC-AUC |
| --- | --- | --- | --- | --- |
| Custom CNN | 0.784 [0.649, 0.919] | 0.913 [0.783, 1.000] | 0.571 [0.357, 0.857] | 0.758 [0.562, 0.929] |
| VGG16 | 0.811 [0.676, 0.919] | 0.870 [0.739, 1.000] | 0.714 [0.500, 0.929] | 0.891 [0.776, 0.975] |

The data are tiny and single-source, so treat the ranking as suggestive and the absolute numbers as optimistic. Full report: `artifacts/reports/model_comparison.md` (from `scripts/evaluate.py`).

## Usage

```bash
uv run python scripts/train.py --smoke --model cnn      # quick end-to-end check
uv run python scripts/train.py --model vgg16 --set training.epochs=20 --no-mlflow
uv run python scripts/tune.py --model vgg16 --trials 6  # optional random search (validation only)
uv run python scripts/evaluate.py                       # metrics, plots, reports
uv run python scripts/predict.py --image mri.jpg --model vgg16 --explain
```

Models are saved to `artifacts/models/<name>/`. Any config value can be overridden with `--set section.key=value` or `BTD__SECTION__KEY`. Browse experiments with `mlflow ui --backend-store-uri sqlite:///mlruns/mlflow.db`.

## Web app and API

```bash
uv run python run.py --debug   # development
uv run python run.py           # production-style server (waitress)
```

Environment variables: `BTD_MODELS_DIR`, `BTD_MAX_UPLOAD_MB` (default 8), `BTD_DEFAULT_MODEL`, `BTD_LOG_LEVEL`, `BTD_HOST`, `BTD_PORT`.

| Endpoint | Description |
| --- | --- |
| `GET /` | Upload page |
| `GET /models` | Model information |
| `GET /health` | Health check |
| `GET /api/models` | Model metadata and validation metrics |
| `POST /api/predict` | `multipart/form-data`: `file` (JPEG/PNG), `model`, `explain` (`true`/`false`), `threshold` (0-1) |

```bash
curl -F file=@scan.jpg -F model=vgg16 -F explain=true http://127.0.0.1:5000/api/predict
```

Errors are JSON: `400` bad input, `404` unknown model, `413` too large, `422` invalid image, `503` no model available.

**Docker**

```bash
docker build -t brain-tumor-detection .
docker run --rm -p 5000:5000 -v "$(pwd)/artifacts/models:/srv/app/artifacts/models:ro" brain-tumor-detection
```

## Testing

```bash
uv run pytest
uv run ruff check .
uv run black --check .
```

CI (`.github/workflows/ci.yml`) runs Ruff, Black and Pytest and builds the Docker image. It never trains models.

## Limitations

- 253 images from one poorly documented source; no patient or scanner information, so test scores can be optimistic.
- 37 test images: confidence intervals are wide and model differences are not conclusive.
- Scores are uncalibrated; Grad-CAM shows influential regions, not tumor boundaries.
- Binary, slice-level, 2-D classification only; no external validation.

## References

- R. Klymentiev, *Brain Tumor Detection v1.0 | CNN, VGG-16*, Kaggle notebook (2019).
- N. Chakrabarty, *Brain MRI Images for Brain Tumor Detection*, Kaggle dataset.
- K. Simonyan, A. Zisserman, *Very Deep Convolutional Networks for Large-Scale Image Recognition*, ICLR 2015.
- R. R. Selvaraju et al., *Grad-CAM*, ICCV 2017.
