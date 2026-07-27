from __future__ import annotations

import glob
import os
import platform
import re
import subprocess

from ops_device_service.core.models import Device
from ops_device_service.modules.printers.backends.base import TransportBackend
from ops_device_service.modules.printers.ids import usb_linux_id

_VIRTUAL_QUEUE_RE = re.compile(r'(pdf|xps|fax|preview|print-to-file)', re.I)


class UsbLinuxBackend(TransportBackend):
    name = 'usb_linux'

    def supports(self, device_id: str) -> bool:
        return device_id.startswith('usb:linux:')

    def discover(self) -> list[Device]:
        if platform.system() == 'Windows':
            return []
        devices: list[Device] = []
        for path in sorted(set(glob.glob('/dev/usb/lp*') + glob.glob('/dev/lp*'))):
            devices.append(Device(
                id=usb_linux_id(path),
                name=os.path.basename(path),
                module='printers',
                connection='usb',
                address=path,
                status='ready' if os.access(path, os.W_OK) else 'offline',
            ))
        if not devices:
            devices.extend(_discover_cups())
        return devices

    def probe(self, device: Device) -> str:
        path = device.address
        if not os.path.exists(path):
            return 'missing'
        return 'ready' if os.access(path, os.W_OK) else 'offline'

    def print_raw(self, device: Device, data: bytes) -> None:
        path = device.address
        if path.startswith('/dev/'):
            if not os.path.exists(path):
                raise FileNotFoundError(f'USB printer not found at {path}')
            if not os.access(path, os.W_OK):
                raise PermissionError(f'No permission to write to {path}')
            with open(path, 'wb') as dev:
                dev.write(data)
                dev.flush()
            return
        result = subprocess.run(
            ['lp', '-d', path, '-o', 'raw'],
            input=data,
            capture_output=True,
            timeout=30,
        )
        if result.returncode != 0:
            err = result.stderr.decode('utf-8', errors='replace').strip()
            raise OSError(err or 'CUPS print failed')


def _discover_cups() -> list[Device]:
    try:
        result = subprocess.run(['lpstat', '-p'], capture_output=True, text=True, timeout=5)
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return []
    if result.returncode != 0:
        return []
    devices: list[Device] = []
    for line in result.stdout.splitlines():
        parts = line.split()
        if len(parts) >= 2 and parts[0] == 'printer':
            queue = parts[1]
            if _VIRTUAL_QUEUE_RE.search(queue):
                continue
            devices.append(Device(
                id=usb_linux_id(queue),
                name=queue,
                module='printers',
                connection='usb',
                address=queue,
            ))
    return devices
