"""Run only after accepting the research data conditions in docs/DATA.md."""

import hashlib
import shutil
import urllib.request
from pathlib import Path

files = {
    "r.zip": (
        "https://archive.ics.uci.edu/static/public/502/online+retail+ii.zip",
        "572e36277c2390fbfde10664750731e0a86f55e33470d91919085f0408e67bfb",
    ),
    "m.zip": (
        "https://files.grouplens.org/datasets/movielens/ml-1m.zip",
        "a6898adb50b9ca05aa231689da44c217cb524e7ebd39d264c56e2832f2c54e20",
    ),
    "o.zip": (
        "https://research.zozo.com/data_release/open_bandit_dataset.zip",
        "e8ec18196582a5937381a1776382ca940689b90a18d2dcd1fb635be6df614d78",
    ),
}
for file, digest in [
    ("config.json", "953f9c0d463486b10a6871cc2fd59f223b2c70184f49815e7efbcab5d8908b41"),
    (
        "tokenizer.json",
        "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037",
    ),
    (
        "model.safetensors",
        "53aa51172d142c89d9012cce15ae4d6cc0ca6895895114379cacb4fab128d9db",
    ),
]:
    files["encoder/" + file] = (
        "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/main/"
        + file,
        digest,
    )
if __name__ == "__main__":
    for name, (url, digest) in files.items():
        file = Path("data") / name
        file.parent.mkdir(exist_ok=True, parents=True)
        temp = file if file.exists() else file.with_suffix(".part")
        if not file.exists():
            with urllib.request.urlopen(url, timeout=120) as src, temp.open("wb") as f:
                shutil.copyfileobj(src, f)
        with open(temp, "rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != digest:
                raise ValueError("Review changed source before using " + name)
        if temp != file:
            temp.rename(file)
        print(name, file.stat().st_size)
