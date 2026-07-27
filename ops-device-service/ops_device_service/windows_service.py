"""Windows Service wrapper - auto-starts like systemd on Linux.

pywin32 requires the ServiceFramework subclass to live at module level so it
can pickle/unpickle as ops_device_service.windows_service.OpsDeviceService.
"""

from __future__ import annotations

import os
import sys
import threading
from pathlib import Path

OpsDeviceService = None  # set below on Windows when pywin32 is available


def _bootstrap_service_environment() -> None:
    """Ensure PYTHONPATH + OPS config exist when SCM starts the service."""
    if not os.environ.get('OPS_DEVICE_SERVICE_CONFIG'):
        program_data = os.environ.get('ProgramData', r'C:\ProgramData')
        os.environ['OPS_DEVICE_SERVICE_CONFIG'] = str(
            Path(program_data) / 'OPSDeviceService'
        )

    install_root = os.environ.get('PYTHONPATH')
    if not install_root:
        marker = Path(os.environ['OPS_DEVICE_SERVICE_CONFIG']) / 'install-root.txt'
        if marker.is_file():
            install_root = marker.read_text(encoding='utf-8').strip()
            if install_root:
                os.environ['PYTHONPATH'] = install_root

    if install_root and install_root not in sys.path:
        sys.path.insert(0, install_root)


if sys.platform == 'win32':
    try:
        import servicemanager
        import win32event
        import win32service
        import win32serviceutil

        class OpsDeviceService(win32serviceutil.ServiceFramework):
            _svc_name_ = 'OpsDeviceService'
            _svc_display_name_ = 'OPS Device Service'
            _svc_description_ = (
                'Local HTTPS device service for POS printers and peripherals (port 9103)'
            )

            def __init__(self, args):
                win32serviceutil.ServiceFramework.__init__(self, args)
                self._stop_event = win32event.CreateEvent(None, 0, 0, None)
                self._server_thread: threading.Thread | None = None

            def SvcStop(self):
                self.ReportServiceStatus(win32service.SERVICE_STOP_PENDING)
                win32event.SetEvent(self._stop_event)

            def SvcDoRun(self):
                servicemanager.LogMsg(
                    servicemanager.EVENTLOG_INFORMATION_TYPE,
                    servicemanager.PYS_SERVICE_STARTED,
                    (self._svc_name_, ''),
                )
                try:
                    _bootstrap_service_environment()
                    self._run_server()
                except Exception as exc:
                    servicemanager.LogErrorMsg(f'OPS Device Service crashed: {exc}')
                    raise
                servicemanager.LogMsg(
                    servicemanager.EVENTLOG_INFORMATION_TYPE,
                    servicemanager.PYS_SERVICE_STOPPED,
                    (self._svc_name_, ''),
                )

            def _run_server(self):
                from ops_device_service.api.server import run_server, stop_server
                from ops_device_service.core.service_context import create_context
                from ops_device_service.modules.registry import ALL_MODULES

                ctx = create_context(ALL_MODULES)
                self._server_thread = threading.Thread(
                    target=run_server,
                    args=(ctx,),
                    daemon=True,
                    name='ops-device-http',
                )
                self._server_thread.start()
                win32event.WaitForSingleObject(self._stop_event, win32event.INFINITE)
                stop_server()
                if self._server_thread.is_alive():
                    self._server_thread.join(timeout=15)

    except ImportError:
        OpsDeviceService = None


def handle_service_command() -> None:
    """Dispatch install/remove/start/stop or run as service host."""
    if OpsDeviceService is None:
        raise RuntimeError(
            'Windows service support unavailable - install pywin32 '
            '(pip install pywin32) and re-run the installer.'
        )

    import servicemanager
    import win32serviceutil

    if len(sys.argv) == 1:
        servicemanager.Initialize()
        servicemanager.PrepareToHostSingle(OpsDeviceService)
        servicemanager.StartServiceCtrlDispatcher()
        return

    win32serviceutil.HandleCommandLine(OpsDeviceService)


SERVICE_COMMANDS = frozenset(
    {'install', 'remove', 'start', 'stop', 'restart', 'debug', 'update'}
)


def is_windows_service_cli(argv: list[str] | None = None) -> bool:
    args = argv if argv is not None else sys.argv
    return len(args) > 1 and args[1] in SERVICE_COMMANDS


def run_service_cli() -> None:
    handle_service_command()
