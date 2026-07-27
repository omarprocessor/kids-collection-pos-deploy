import os
import sys

# cPanel Python app entry point (Passenger WSGI)
# Upload this file to your application root on cPanel.

# App folder name on cPanel (~/kidspos). Override with POS_APP_ROOT env if needed.
_APP = os.environ.get('POS_APP_ROOT', 'kidspos')
INTERP = os.path.join(os.environ['HOME'], 'virtualenv', _APP, '3.11', 'bin', 'python3')
if sys.executable != INTERP and os.path.exists(INTERP):
    os.execl(INTERP, INTERP, *sys.argv)

sys.path.insert(0, os.path.dirname(__file__))

from server.app import application  # noqa: E402
