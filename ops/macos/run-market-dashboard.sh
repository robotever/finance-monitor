#!/bin/bash
# Do not source .env: credentials are literal data, never shell code.
set +x
set -euo pipefail
umask 077
OPS_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
REPO_DIR="$(cd -- "$OPS_DIR/../.." && pwd -P)"
PROJECT_ROOT="${MARKET_DASHBOARD_PROJECT_ROOT:-$(dirname -- "$REPO_DIR")}"
PYTHON="${MARKET_DASHBOARD_PYTHON:-python3}"
exec "$PYTHON" - "$REPO_DIR" "$PROJECT_ROOT" "$@" <<'PY'
import importlib.util
import os
from pathlib import Path
import re
import subprocess
import sys

repo, root = (Path(value).resolve() for value in sys.argv[1:3])

def dotenv_value(raw):
    """Single-line literals: whitespace before # starts an unquoted comment.

    Outer quotes preserve all inner characters, including # and backslashes.
    Quotes inside unquoted values are literal. No escapes or expansions run.
    """
    value = raw.strip()
    if value.startswith(("'", '"')):
        end = value.find(value[0], 1)
        if end < 0:
            raise ValueError('unterminated dotenv quote')
        tail = value[end + 1:]
        if tail.strip() and not (tail[:1].isspace() and tail.lstrip().startswith('#')):
            raise ValueError('invalid quoted dotenv suffix')
        return value[1:end]
    comment = re.search(r'[ \t]+#', raw)
    return (raw[:comment.start()] if comment else raw).strip()

try:
    env = root / '.env'
    if env.exists():
        for raw in env.read_text(encoding='utf-8').splitlines():
            line = raw.strip()
            if not line or line.startswith('#'):
                continue
            if line.startswith('export '):
                line = line[7:].lstrip()
            key, separator, value = line.partition('=')
            key = key.strip()
            if not separator or not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', key):
                raise ValueError('invalid dotenv assignment')
            if key not in os.environ:
                os.environ[key] = dotenv_value(value)
    os.environ['MARKET_DASHBOARD_STATE_ROOT'] = str(root / 'state')
    arguments = sys.argv[3:]
    if '--strategy-environment' in arguments:
        arguments.remove('--strategy-environment')
        os.chdir(repo)
        os.execvpe(sys.executable, [sys.executable, '-u', '-m',
            'tools.market_dashboard.strategy_environment_service', *arguments], os.environ)
    if '--market-observation' in arguments:
        arguments.remove('--market-observation')
        os.chdir(repo)
        os.execvpe(sys.executable, [sys.executable, '-u', '-m',
            'tools.market_dashboard.market_observation_service', *arguments], os.environ)
    if '--etf-observation' in arguments:
        arguments.remove('--etf-observation')
        os.chdir(repo)
        os.execvpe(sys.executable, [sys.executable, '-u', '-m',
            'tools.market_dashboard.etf_observation_job', *arguments], os.environ)
    if '--radar-inputs' in arguments:
        arguments.remove('--radar-inputs')
        os.chdir(repo)
        os.execvpe(sys.executable, [sys.executable, '-u', '-m',
            'tools.market_dashboard.radar_input_service', *arguments], os.environ)
    if '--hithink-live' in arguments:
        arguments.remove('--hithink-live')
        os.chdir(repo)
        os.execvpe(sys.executable, [sys.executable, '-u', '-m',
            'tools.market_dashboard.sector_live_service', *arguments], os.environ)
    if '--hithink-shadow' in arguments:
        # Private v4 producer owns an isolated ledger and never publishes.
        arguments.remove('--hithink-shadow')
        os.chdir(repo)
        os.execvpe(sys.executable, [sys.executable, '-u', '-m',
            'tools.market_dashboard.hithink_job', *arguments], os.environ)
    if '--hithink-backfill-indexes' in arguments:
        # Private manual ingestion; exits before any v2/v3 job or schedule state.
        arguments.remove('--hithink-backfill-indexes')
        os.chdir(repo)
        os.execvpe(sys.executable, [sys.executable, '-u', '-m',
            'tools.market_dashboard.hithink_backfill', *arguments], os.environ)
    if '--hithink-probe' in arguments:
        # Manual read-only mode exits before log rotation, awake protection or
        # scheduled job dispatch. The probe owns only its private safe report.
        arguments.remove('--hithink-probe')
        os.chdir(repo)
        os.execvpe(sys.executable, [sys.executable, '-u', '-m',
            'tools.market_dashboard.hithink_probe', *arguments], os.environ)
    rotation_only = any(flag in arguments for flag in (
        '--rotation-shadow', '--skip-rotation-publish', '--rotation-report'))
    logs = root / ('logs/market-dashboard-shadow' if rotation_only else 'logs/market-dashboard')
    if (root / 'logs').is_symlink() or logs.is_symlink():
        raise ValueError('log directory symlinks are not supported')
    logs.mkdir(parents=True, exist_ok=True, mode=0o700)
    logs.chmod(0o700)
    # Reuse the parent project's copy-truncate policy (2 MB, three backups).
    policy = root / 'scripts/rotate_service_logs.py'
    spec = importlib.util.spec_from_file_location('dashboard_log_rotation', policy)
    rotation = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(rotation)
    for path in logs.glob('*.log'):
        if path.is_symlink():
            raise ValueError('log symlinks are not supported')
        rotation.rotate(path)
    for path in logs.iterdir():
        if path.is_file() and not path.is_symlink():
            path.chmod(0o600)
    log = logs / 'job.log'
    fd = os.open(log, os.O_WRONLY | os.O_CREAT | os.O_APPEND | os.O_NOFOLLOW, 0o600)
    os.fchmod(fd, 0o600)
    os.dup2(fd, 1)
    os.dup2(fd, 2)
    os.close(fd)
    os.chdir(repo)
    python = os.environ.get('MARKET_DASHBOARD_PYTHON') or os.environ.get('PYTHON_BIN') or sys.executable
    awake = repo / 'ops/macos/market_dashboard_awake.py'
    try:
        # The helper immediately exits outside the Shanghai session. During the
        # session it starts one lock-guarded, AC-only sleep assertion and returns.
        awake_environment = {'PATH': '/usr/bin:/bin', 'LANG': os.environ.get('LANG', 'C')}
        subprocess.run([python, str(awake), 'ensure', str(root / 'state')],
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=2, check=False,
                       env=awake_environment)
    except (OSError, subprocess.SubprocessError):
        # Runtime protection is best-effort and must never block a data cycle.
        pass
    command = [python, '-u', '-m', 'tools.market_dashboard.job']
    if not arguments and os.environ.get('MARKET_DASHBOARD_ROTATION_SHADOW') == '1':
        # One process runs rotation first and lets v2 reuse the same lazy batch.
        # MARKET_DASHBOARD_ROTATION_SHADOW=0 restores the unchanged v2-only path.
        arguments = ['--with-rotation']
        if os.environ.get('MARKET_DASHBOARD_ROTATION_PUBLISH') == '1':
            arguments.append('--rotation-publish')
    os.execvpe(python, command + arguments, os.environ)
except Exception:
    # Never print a dotenv line, credential, provider exception or exec arguments.
    print('market dashboard wrapper failed: check local paths and configuration', file=sys.stderr)
    raise SystemExit(1)
PY
