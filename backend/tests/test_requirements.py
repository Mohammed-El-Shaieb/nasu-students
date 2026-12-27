from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]


def _packages(path: Path) -> list[str]:
    lines = (line.strip() for line in path.read_text().splitlines())
    return [line for line in lines if line and not line.startswith("#")]


def test_vercel_uses_the_same_packages():
    assert _packages(BACKEND.parent / "requirements.txt") == _packages(BACKEND / "requirements.txt")
