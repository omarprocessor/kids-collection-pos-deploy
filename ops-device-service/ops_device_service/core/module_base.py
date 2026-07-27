from __future__ import annotations

from abc import ABC, abstractmethod
from typing import TYPE_CHECKING, Any, Callable

if TYPE_CHECKING:
    from ops_device_service.core.service_context import ServiceContext

RouteHandler = Callable[[dict[str, Any], dict[str, str]], tuple[int, dict[str, Any]]]


class ApiRouter:
  """Simple path router for module endpoints under /api/v1."""

  def __init__(self) -> None:
      self._routes: dict[tuple[str, str], RouteHandler] = {}

  def add(self, method: str, path: str, handler: RouteHandler) -> None:
      self._routes[(method.upper(), path)] = handler

  def match(self, method: str, path: str) -> tuple[RouteHandler | None, dict[str, str]]:
      method = method.upper()
      if (method, path) in self._routes:
          return self._routes[(method, path)], {}

      for (route_method, pattern), handler in self._routes.items():
          if route_method != method:
              continue
          params = _match_pattern(pattern, path)
          if params is not None:
              return handler, params
      return None, {}


def _match_pattern(pattern: str, path: str) -> dict[str, str] | None:
    pattern_parts = pattern.strip('/').split('/')
    path_parts = path.strip('/').split('/')
    if len(pattern_parts) != len(path_parts):
        return None
    params: dict[str, str] = {}
    for pp, pv in zip(pattern_parts, path_parts):
        if pp.startswith('{') and pp.endswith('}'):
            params[pp[1:-1]] = pv
        elif pp != pv:
            return None
    return params


class HardwareModule(ABC):
    """Plugin contract for OPS hardware modules (printers, drawers, scanners, ...)."""

    name: str

    def __init__(self, ctx: 'ServiceContext') -> None:
        self.ctx = ctx

    @abstractmethod
    def register_routes(self, router: ApiRouter) -> None:
        ...

    def on_startup(self) -> None:
        return None

    def on_shutdown(self) -> None:
        return None

    @abstractmethod
    def contribute_diagnostics(self) -> list:
        ...

    @abstractmethod
    def contribute_devices_summary(self) -> dict[str, Any]:
        ...
