src/click/exceptions.py
<<<<<<< SEARCH
class Abort(RuntimeError):
    """An internal signalling exception that signals Click to abort."""
=======
class Abort(RuntimeError):
    """An internal signalling exception that signals Click to abort."""

    interrupted: bool

    def __init__(self, *args: t.Any, interrupted: bool = False) -> None:
        super().__init__(*args)
        self.interrupted = interrupted
>>>>>>> REPLACE

src/click/termui.py
<<<<<<< SEARCH
        except (KeyboardInterrupt, EOFError):
            # getpass doesn't print a newline if the user aborts input with ^C.
            # Allegedly this behavior is inherited from getpass(3).
            # A doc bug has been filed at https://bugs.python.org/issue24711
            if hide_input:
                echo(None, err=err)
            raise Abort() from None
=======
        except (KeyboardInterrupt, EOFError) as e:
            # getpass doesn't print a newline if the user aborts input with ^C.
            # Allegedly this behavior is inherited from getpass(3).
            # A doc bug has been filed at https://bugs.python.org/issue24711
            if hide_input:
                echo(None, err=err)
            raise Abort(interrupted=isinstance(e, KeyboardInterrupt)) from None
>>>>>>> REPLACE

src/click/termui.py
<<<<<<< SEARCH
        except (KeyboardInterrupt, EOFError):
            raise Abort() from None
=======
        except (KeyboardInterrupt, EOFError) as e:
            raise Abort(interrupted=isinstance(e, KeyboardInterrupt)) from None
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
    hidden: bool
    deprecated: bool | str
=======
    hidden: bool
    deprecated: bool | str
    interrupt_exit_code: int | None
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        deprecated: bool | str = False,
    ) -> None:
        #: the name the command thinks it has.  Upon registering a command
        #: on a :class:`Group` the group will default the command name
        #: with this information.  You should instead use the
        #: :class:`Context`\'s :attr:`~Context.info_name` attribute.
        self.name = name
=======
        deprecated: bool | str = False,
        interrupt_exit_code: int | None = None,
    ) -> None:
        #: the name the command thinks it has.  Upon registering a command
        #: on a :class:`Group` the group will default the command name
        #: with this information.  You should instead use the
        #: :class:`Context`\'s :attr:`~Context.info_name` attribute.
        self.name = name
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        self.hidden = hidden
        self.deprecated = deprecated
=======
        self.hidden = hidden
        self.deprecated = deprecated
        self.interrupt_exit_code = interrupt_exit_code
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
            except Abort:
                if not standalone_mode:
                    raise

                report = _echo_aborted
=======
            except Abort as e:
                if not standalone_mode:
                    raise

                report = _echo_aborted

                if (
                    self.interrupt_exit_code is not None
                    and getattr(e, "interrupted", False)
                ):
                    exit_code = self.interrupt_exit_code
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
            except (EOFError, KeyboardInterrupt) as e:
                # The blank line closes the terminal's ``^C`` echo.
                echo(file=sys.stderr)

                if not standalone_mode:
                    raise Abort() from e

                report = _echo_aborted
=======
            except (EOFError, KeyboardInterrupt) as e:
                # The blank line closes the terminal's ``^C`` echo.
                echo(file=sys.stderr)

                if not standalone_mode:
                    raise Abort(interrupted=isinstance(e, KeyboardInterrupt)) from e

                report = _echo_aborted

                if (
                    self.interrupt_exit_code is not None
                    and isinstance(e, KeyboardInterrupt)
                ):
                    exit_code = self.interrupt_exit_code
>>>>>>> REPLACE