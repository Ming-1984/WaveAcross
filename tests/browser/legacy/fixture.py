"""Exercise retired clients against disposable test rooms on an ephemeral port."""
from pathlib import Path
import sys

ASSETS = Path(__file__).resolve().parent
sys.path.insert(0, str(ASSETS.parents[2] / "apps" / "workbench"))
import server

sys.path.insert(0, str(ASSETS.parents[2]))
from tests.browser.legacy.handler import prepare


def main():
    server.serve(prepare)


if __name__ == "__main__":
    main()
