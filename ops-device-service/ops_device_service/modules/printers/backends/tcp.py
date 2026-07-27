from __future__ import annotations

import socket
import threading
import time

from ops_device_service.core.models import Device
from ops_device_service.modules.printers.backends.base import TransportBackend
from ops_device_service.modules.printers.ids import net_id

_POOL: dict[str, socket.socket] = {}
_LOCK = threading.Lock()


class TcpBackend(TransportBackend):
    name = 'tcp'

    def supports(self, device_id: str) -> bool:
        return device_id.startswith('net:')

    def discover(self) -> list[Device]:
        return []

    def probe(self, device: Device) -> str:
        host, port = _parse(device.address)
        try:
            with socket.create_connection((host, port), timeout=3):
                return 'ready'
        except OSError:
            return 'offline'

    def print_raw(self, device: Device, data: bytes) -> None:
        host, port = _parse(device.address)
        key = f'{host}:{port}'
        last_err: Exception | None = None
        for attempt in range(3):
            try:
                sock = _get_socket(key, host, port)
                sock.sendall(data)
                return
            except OSError as exc:
                last_err = exc
                _drop(key)
                time.sleep(0.3 * (attempt + 1))
        raise OSError(f'Network printer unreachable at {host}:{port}: {last_err}')


def device_from_network_entry(entry: dict) -> Device:
    host = entry['host']
    port = int(entry.get('port', 9100))
    return Device(
        id=entry.get('id') or net_id(host, port),
        name=entry.get('name') or f'{host}:{port}',
        module='printers',
        connection='network',
        address=f'{host}:{port}',
        manual=True,
    )


def _parse(address: str) -> tuple[str, int]:
    host, port_s = address.rsplit(':', 1)
    return host, int(port_s)


def _get_socket(key: str, host: str, port: int) -> socket.socket:
    with _LOCK:
        sock = _POOL.get(key)
        if sock is None:
            sock = socket.create_connection((host, port), timeout=8)
            sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            _POOL[key] = sock
        return sock


def _drop(key: str) -> None:
    with _LOCK:
        sock = _POOL.pop(key, None)
        if sock:
            try:
                sock.close()
            except OSError:
                pass
