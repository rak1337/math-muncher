"""One request per fresh, resource-limited process. Only the server launches this."""

import json
import os
from pathlib import Path
import sys


def set_limits():
    if os.name != "posix":
        return
    import resource
    def cap(kind, soft, hard):
        # Never try to raise an inherited hard limit.
        current_soft, current_hard = resource.getrlimit(kind)
        if current_hard != resource.RLIM_INFINITY:
            hard = min(hard, current_hard)
        if current_soft != resource.RLIM_INFINITY:
            soft = min(soft, current_soft)
        resource.setrlimit(kind, (min(soft, hard), hard))

    cap(resource.RLIMIT_CPU, 5, 6)
    cap(resource.RLIMIT_FSIZE, 131072, 131072)
    cap(resource.RLIMIT_NOFILE, 64, 64)
    # Some macOS runtimes reject both AS and DATA limits. Memory enforcement is
    # best effort there; CPU and parent-process wall-clock limits still apply.
    memory_kind = resource.RLIMIT_DATA if sys.platform == "darwin" else resource.RLIMIT_AS
    try:
        cap(memory_kind, 768 * 1024 * 1024, 768 * 1024 * 1024)
    except (ValueError, OSError):
        if sys.platform != "darwin":
            raise


if __name__ == "__main__":
    set_limits()
    # -I deliberately removes the script directory and all user-controlled import
    # paths. Add only this installed backend's directory to load our own kernel.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from kernel import InputError, compute
    try:
        request = json.loads(sys.stdin.read(8193))
        result = compute(request)
    except (InputError, json.JSONDecodeError) as exc:
        result = {"ok": False, "status": "error", "error": {"code": "invalid_input", "message": str(exc)[:500]}}
    except (MemoryError, RecursionError):
        result = {"ok": False, "status": "error", "error": {"code": "resource_limit", "message": "The calculation exceeded its resource budget. Try a smaller expression."}}
    except Exception:
        result = {"ok": False, "status": "error", "error": {"code": "computation_error", "message": "SymPy could not complete this operation for the supplied expression. Try another operation or a simpler expression."}}
    print(json.dumps(result, ensure_ascii=True, allow_nan=False))
