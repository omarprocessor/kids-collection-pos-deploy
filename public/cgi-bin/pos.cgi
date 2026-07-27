#!/usr/bin/env python3
"""Flask CGI entry for LiteSpeed hosts where Passenger/LSAPI fails."""
import os
import sys

APP_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(APP_ROOT)
sys.path.insert(0, APP_ROOT)

from wsgiref.handlers import CGIHandler  # noqa: E402
from server.app import application  # noqa: E402

CGIHandler().run(application)
