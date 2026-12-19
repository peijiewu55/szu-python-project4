"""Local bidirectional search over the course gallery."""
import base64
import json
from io import BytesIO
from pathlib import Path
from threading import Lock

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from matplotlib.figure import Figure
from PIL import Image
from clip import CLIP

root = Path(__file__).resolve().parent
data = root / "demo_data"
rows = json.loads((data / "cases.json").read_text("utf8"))["gallery"]
model = CLIP()
# Build both matrices once. Their row order must match the JSON records.
images = np.vstack([model.encode_image(data / r["image"]) for r in rows])
texts = model.encode_text([r["text"] for r in rows])
app = FastAPI()
app.mount("/images", StaticFiles(directory=data / "images"))
static = root / "static"
app.mount("/static", StaticFiles(directory=static))
lock = Lock()


def chart(scores, order):
    """Plot scores in rank order, labeling bars with the original one-based gallery IDs."""
    # Keep the paper background visible under the graph.
    fig = Figure(figsize=(8, 2.25), layout="constrained")
    ax = fig.subplots()
    ink, seal = "#304937", "#a33e27"
    bars = ax.bar([f"{i+1:02}" for i in order], scores[order], width=.58,
                  color=[seal] + [ink] * (len(order) - 1), alpha=.9)
    ax.bar_label(bars, fmt="%.3f", padding=3, family="monospace", color=ink)
    ax.tick_params(colors=ink, length=0, pad=5)
    ax.margins(y=.24)
    ax.spines[:].set_visible(False)
    ax.axhline(0, color=ink, linewidth=.8)
    ax.yaxis.grid(True, linestyle=":", color=ink, alpha=.25)
    ax.set_axisbelow(True)
    buf = BytesIO()
    fig.savefig(buf, format="png", transparent=True, dpi=150)
    return base64.b64encode(buf.getvalue()).decode()


@app.get("/", response_class=HTMLResponse)
def home():
    return page()


@app.post("/", response_class=HTMLResponse)
def search(q: str = Form(""), photo: bytes = File(b"")):
    return page(retrieve(q, photo))


@app.post("/search")
def retrieve(q: str = Form(""), photo: bytes = File(b"")):
    """Encode one query and score all ten rows in the opposite modality."""
    q = q.strip()
    if bool(q) == bool(photo) or len(q) > 500 or len(photo) > 8000000:
        raise HTTPException(400, "请输入 1–500 字或上传一张 8 MB 以内的照片")
    # Synchronous FastAPI handlers may run in different threads. Serialize the
    # shared encoder and Matplotlib work, leaving static file requests independent.
    with lock:
        if photo:
            try:
                with Image.open(BytesIO(photo)) as im:
                    if max(im.size) > 10000 or max(im.size) > 30 * min(im.size):
                        raise ValueError
                    im.verify()
                # verify() consumes the file, so give the encoder a fresh stream.
                # [10, 512] @ [512] yields one cosine score per stored caption.
                scores = texts @ model.encode_image(BytesIO(photo))[0]
            except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
                raise HTTPException(400, "图片损坏或尺寸不支持")
        else:
            scores = images @ model.encode_text(q)[0]
        # Keep scores in source order. Only the permutation changes with each query.
        order = model.rank(scores)
        return {"query": q, "scores": scores.tolist(), "order": order.tolist(),
                "chart": chart(scores, order)}


def page(result=None):
    """Embed the initial gallery and optional server-rendered search state."""
    # Keep source indices stable even when cards move or change order.
    gallery = [{key: row[key] for key in ("image", "caption", "headline")}
               for row in rows]
    state = json.dumps({"gallery": gallery, "result": result}, ensure_ascii=False)
    template = (static / "index.html").read_text(encoding="utf-8")
    # A literal closing script tag in a caption or query must stay inside the JSON.
    return template.replace("<!--STATE-->", state.replace("<", r"\u003c"))
