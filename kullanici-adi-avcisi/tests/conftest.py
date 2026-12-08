import socket
import sys
import threading
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))


def _free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


@pytest.fixture(scope="session")
def mock_ig():
    """Sahte Instagram sunucusunu ayrı bir iş parçacığında çalıştırır."""
    import uvicorn

    import mock_instagram

    port = _free_port()
    app = mock_instagram.create_app("taken")
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error"))
    t = threading.Thread(target=server.run, daemon=True)
    t.start()
    for _ in range(100):
        if server.started:
            break
        time.sleep(0.05)
    yield f"http://127.0.0.1:{port}", mock_instagram
    server.should_exit = True
    t.join(timeout=5)


@pytest.fixture
def ig(mock_ig):
    base, mod = mock_ig
    mod.reset()
    return base, mod
