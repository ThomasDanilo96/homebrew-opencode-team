import os
from pathlib import Path
import shutil
import subprocess


if __name__ == "__main__":
    if not shutil.which("go"):
        raise SystemExit("BLOCKED: Go is not installed")
    env = dict(os.environ, GOENV="off", GOFLAGS="", GOWORK="off", GO111MODULE="on",
               GOPROXY="off", GOSUMDB="off", GOTOOLCHAIN="local")
    raise SystemExit(subprocess.call(
        ["go", "test", "-count=1", "-v", "."], cwd=Path(__file__).resolve().parent, env=env
    ))
