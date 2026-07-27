#!/usr/bin/env python3
"""Dev launcher: python3 scripts/ops-device-service.py"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "ops-device-service"
sys.path.insert(0, str(ROOT))

from ops_device_service.__main__ import main

if __name__ == "__main__":
    main()
