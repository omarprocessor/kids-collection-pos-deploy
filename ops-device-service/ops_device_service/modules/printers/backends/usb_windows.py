from __future__ import annotations

import platform
import re

from ops_device_service.core.models import Device
from ops_device_service.modules.printers.backends.base import TransportBackend
from ops_device_service.modules.printers.ids import usb_win_id

_USB_PORT_RE = re.compile(r'USB', re.I)
# Windows ships virtual print queues that can never produce a receipt.
_VIRTUAL_PRINTER_RE = re.compile(
    r'(print to pdf|xps document writer|onenote|microsoft to do|adobe pdf|'
    r'\bfax\b|pdfcreator|cutepdf|print to file)',
    re.I,
)


class UsbWindowsBackend(TransportBackend):
    name = 'usb_windows'

    def supports(self, device_id: str) -> bool:
        return device_id.startswith('usb:win:')

    def discover(self) -> list[Device]:
        if platform.system() != 'Windows':
            return []
        try:
            import win32print
        except ImportError:
            return []

        flags = win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS
        devices: list[Device] = []
        seen: set[str] = set()

        for entry in win32print.EnumPrinters(flags):
            name = entry[2]
            if name in seen or _VIRTUAL_PRINTER_RE.search(name):
                continue
            seen.add(name)
            port = _windows_printer_port(name)
            if port and not _USB_PORT_RE.search(port):
                continue
            devices.append(Device(
                id=usb_win_id(name),
                name=name,
                module='printers',
                connection='usb',
                address=name,
            ))

        if not devices:
            for entry in win32print.EnumPrinters(flags):
                name = entry[2]
                if name in seen or _VIRTUAL_PRINTER_RE.search(name):
                    continue
                devices.append(Device(
                    id=usb_win_id(name),
                    name=name,
                    module='printers',
                    connection='usb',
                    address=name,
                ))
        return devices

    def probe(self, device: Device) -> str:
        if platform.system() != 'Windows':
            return 'missing'
        try:
            import win32print
            handle = win32print.OpenPrinter(device.address)
            win32print.ClosePrinter(handle)
            return 'ready'
        except Exception:
            return 'offline'

    def print_raw(self, device: Device, data: bytes) -> None:
        import win32print
        handle = win32print.OpenPrinter(device.address)
        try:
            win32print.StartDocPrinter(handle, 1, ('OPS Device Service', None, 'RAW'))
            win32print.StartPagePrinter(handle)
            win32print.WritePrinter(handle, data)
            win32print.EndPagePrinter(handle)
            win32print.EndDocPrinter(handle)
        finally:
            win32print.ClosePrinter(handle)


def _windows_printer_port(printer_name: str) -> str:
    try:
        import win32print
        handle = win32print.OpenPrinter(printer_name)
        try:
            info = win32print.GetPrinter(handle, 2)
            return str(info.get('pPortName', '') or '')
        finally:
            win32print.ClosePrinter(handle)
    except Exception:
        return ''
