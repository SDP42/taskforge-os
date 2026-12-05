src/click/exceptions.py
<<<<<<< SEARCH
class Abort(RuntimeError):
    """An internal signalling exception that signals Click to abort."""
=======
class Abort(RuntimeError):
    """An internal signalling exception that signals Click to abort.

    :param interrupted: If True, the abort was caused by a KeyboardInterrupt
        (Ctrl+C). This is used to determine the exit code when
        ``interrupt_exit_code`` is set on the command.
    """

    def __init__(self, *, interrupted: bool = False) -> None:
        super().__init__()
        self.interrupted = interrupted
>>>>>>> REPLACE

