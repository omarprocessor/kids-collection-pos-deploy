from __future__ import annotations

import glob
import platform
import re
import subprocess

from ops_device_service.core.models import Device
from ops_device_service.modules.printers.backends.base import TransportBackend
from ops_device_service.modules.printers.ids import bt_com_id, bt_spp_id

_MAC_RE = re.compile(r'^([0-9A-F]{2}:){5}[0-9A-F]{2}$', re.I)
_CLASS_RE = re.compile(r'Class:\s*(0x[0-9a-f]+)', re.I)
_ICON_RE = re.compile(r'Icon:\s*(\S+)', re.I)
# Printing goes over RFCOMM/SPP, so a device without the Serial Port profile
# can never receive a receipt (audio headsets, phones, watches...).
_SPP_UUID = '00001101'
_IMAGING_MAJOR_CLASS = 0x06


class BluetoothBackend(TransportBackend):
    name = 'bluetooth'

    def supports(self, device_id: str) -> bool:
        return device_id.startswith('bt:')

    def discover(self) -> list[Device]:
        devices: list[Device] = []
        devices.extend(_linux_rfcomm())
        devices.extend(_windows_com_ports())
        return devices

    def probe(self, device: Device) -> str:
        if device.id.startswith('bt:com:'):
            if platform.system() == 'Windows':
                return 'ready'
            path = f'/dev/{device.address}'
            return 'ready' if glob.glob(path) or device.address.startswith('rfcomm') else 'offline'
        if device.id.startswith('bt:spp:'):
            try:
                import socket
                sock = socket.socket(socket.AF_BLUETOOTH, socket.SOCK_STREAM, socket.BTPROTO_RFCOMM)
                sock.settimeout(3)
                sock.connect((device.address, 1))
                sock.close()
                return 'ready'
            except Exception:
                return 'offline'
        return 'unknown'

    def print_raw(self, device: Device, data: bytes) -> None:
        if device.id.startswith('bt:com:'):
            _print_serial(device.address, data)
            return
        if device.id.startswith('bt:spp:'):
            _print_spp(device.address, data)
            return
        raise ValueError(f'Unsupported bluetooth device: {device.id}')


def _linux_rfcomm() -> list[Device]:
    if platform.system() == 'Windows':
        return []
    devices: list[Device] = []
    for path in sorted(glob.glob('/dev/rfcomm*')):
        name = path.replace('/dev/', '')
        devices.append(Device(
            id=bt_com_id(name),
            name=path,
            module='printers',
            connection='bluetooth',
            address=name,
        ))
    try:
        result = subprocess.run(
            ['bluetoothctl', 'devices', 'Paired'],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if result.returncode == 0:
            for line in result.stdout.splitlines():
                parts = line.strip().split(maxsplit=2)
                if len(parts) >= 2 and parts[0] == 'Device':
                    mac = parts[1].upper()
                    label = parts[2] if len(parts) > 2 else mac
                    if _MAC_RE.match(mac) and _is_printer(mac):
                        devices.append(Device(
                            id=bt_spp_id(mac),
                            name=label,
                            module='printers',
                            connection='bluetooth',
                            address=mac,
                        ))
    except (FileNotFoundError, subprocess.TimeoutExpired):
        pass
    return devices


def _is_printer(mac: str) -> bool:
    """Keep only paired devices that can actually accept a receipt over RFCOMM."""
    try:
        result = subprocess.run(
            ['bluetoothctl', 'info', mac],
            capture_output=True,
            text=True,
            timeout=5,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return True  # cannot classify — keep it rather than hide a real printer
    if result.returncode != 0:
        return True

    info = result.stdout
    if _SPP_UUID in info.lower():
        return True

    icon = _ICON_RE.search(info)
    if icon and icon.group(1).lower() == 'printer':
        return True

    cod = _CLASS_RE.search(info)
    if cod:
        try:
            return ((int(cod.group(1), 16) >> 8) & 0x1F) == _IMAGING_MAJOR_CLASS
        except ValueError:
            return False
    return False


def _windows_com_ports() -> list[Device]:
    if platform.system() != 'Windows':
        return []
    try:
        import serial.tools.list_ports
        devices: list[Device] = []
        for port in serial.tools.list_ports.comports():
            desc = (port.description or '').lower()
            if 'bluetooth' in desc or 'bt' in desc:
                devices.append(Device(
                    id=bt_com_id(port.device),
                    name=f'{port.device} ({port.description})',
                    module='printers',
                    connection='bluetooth',
                    address=port.device,
                ))
        return devices
    except ImportError:
        return []


def _print_serial(port: str, data: bytes) -> None:
    import serial
    ser = serial.Serial(port, baudrate=9600, timeout=5, write_timeout=10)
    try:
        ser.write(data)
        ser.flush()
    finally:
        ser.close()


def _print_spp(mac: str, data: bytes) -> None:
    import socket
    sock = socket.socket(socket.AF_BLUETOOTH, socket.SOCK_STREAM, socket.BTPROTO_RFCOMM)
    try:
        sock.settimeout(10)
        sock.connect((mac.upper(), 1))
        sock.sendall(data)
    finally:
        sock.close()
