from __future__ import annotations

import sys

from ops_device_service.api.server import run_server
from ops_device_service.core.service_context import create_context
from ops_device_service.modules.registry import ALL_MODULES


def main() -> None:
    if sys.platform == 'win32':
        from ops_device_service.windows_service import is_windows_service_cli, run_service_cli

        if is_windows_service_cli():
            run_service_cli()
            return
        try:
            import win32print  # noqa: F401
        except ImportError:
            print('Note: install pywin32 for Windows USB printing (pip install pywin32)')

    ctx = create_context(ALL_MODULES)
    run_server(ctx)


if __name__ == '__main__':
    main()
