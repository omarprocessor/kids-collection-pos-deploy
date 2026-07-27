from __future__ import annotations

from abc import ABC, abstractmethod

from ops_device_service.core.models import Device


class TransportBackend(ABC):
    name: str = 'base'

    @abstractmethod
    def discover(self) -> list[Device]:
        ...

    @abstractmethod
    def probe(self, device: Device) -> str:
        ...

    @abstractmethod
    def print_raw(self, device: Device, data: bytes) -> None:
        ...

    def supports(self, device_id: str) -> bool:
        return False
