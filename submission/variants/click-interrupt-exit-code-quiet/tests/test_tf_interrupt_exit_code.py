import io

import click
import pytest
from click.testing import CliRunner

ABORTED = "Aborted!\n"


class CtrlC(io.BytesIO):
    """Standard input where the user presses Ctrl+C instead of typing."""

    def read(self, size=-1):
        if size == 0:
            return b""
        raise KeyboardInterrupt

    def read1(self, size=-1):
        return self.read(size)

    def readline(self, size=-1):
        raise KeyboardInterrupt

    def readinto(self, b):
        raise KeyboardInterrupt

    readinto1 = readinto


def command(body, code=130):
    @click.command(interrupt_exit_code=code)
    def cli():
        body()

    return cli


def run(body, code=130, **kwargs):
    return CliRunner().invoke(command(body, code), [], **kwargs)


def interrupt():
    raise KeyboardInterrupt


def test_abort_records_whether_it_was_an_interrupt():
    assert click.Abort().interrupted is False
    e = click.Abort("stopped", interrupted=True)
    assert e.interrupted is True and str(e) == "stopped" and isinstance(e, RuntimeError)


def test_ctrl_c_in_a_command_uses_the_configured_status():
    assert run(interrupt).exit_code == 130
    assert run(interrupt, code=75).exit_code == 75


def test_without_the_setting_nothing_changes():
    assert click.Command("plain").interrupt_exit_code is None
    result = run(interrupt, code=None)
    assert result.exit_code == 1 and result.stderr == "\n" + ABORTED
    result = run(lambda: click.prompt("Name"), code=None, input=CtrlC())
    assert result.exit_code == 1 and result.stderr == ABORTED


def test_the_program_entry_point_decides():
    @click.group(interrupt_exit_code=130)
    def cli():
        pass

    @cli.command()
    def sub():
        raise KeyboardInterrupt

    @click.group()
    def plain():
        pass

    @plain.command(interrupt_exit_code=130)
    def other():
        raise KeyboardInterrupt

    assert CliRunner().invoke(cli, ["sub"]).exit_code == 130
    assert CliRunner().invoke(plain, ["other"]).exit_code == 1


def test_ctrl_c_at_a_prompt():
    assert run(lambda: click.prompt("Name"), input=CtrlC()).exit_code == 130


def test_ctrl_c_at_a_hidden_prompt():
    assert run(lambda: click.prompt("Password", hide_input=True), input=CtrlC()).exit_code == 130


def test_ctrl_c_at_a_confirmation():
    assert run(lambda: click.confirm("Continue?"), input=CtrlC()).exit_code == 130


def test_ctrl_c_at_an_option_prompt():
    @click.command(interrupt_exit_code=130)
    @click.option("--name", prompt="Name")
    def cli(name):
        pass

    assert CliRunner().invoke(cli, [], input=CtrlC()).exit_code == 130


def test_end_of_input_at_a_prompt_still_exits_1():
    result = run(lambda: click.prompt("Name"), input="")
    assert result.exit_code == 1 and result.stderr.endswith(ABORTED)
    result = run(lambda: click.prompt("Name"), input="", standalone_mode=False)
    assert isinstance(result.exception, click.Abort) and result.exception.interrupted is False


def test_declined_confirmation_still_exits_1():
    result = run(lambda: click.confirm("Continue?", abort=True), input="n\n")
    assert result.exit_code == 1 and result.stderr == ABORTED
    result = run(lambda: click.confirm("Continue?", abort=True), input="n\n", standalone_mode=False)
    assert isinstance(result.exception, click.Abort) and result.exception.interrupted is False


def test_explicit_abort_still_exits_1():
    def body():
        raise click.Abort()

    assert run(body).exit_code == 1 and run(body).stderr == ABORTED
    result = run(lambda: click.get_current_context().abort())
    assert result.exit_code == 1 and result.stderr == ABORTED
    assert run(interrupt).exit_code == 130


def test_code_can_report_an_interrupt_itself():
    def body():
        raise click.Abort(interrupted=True)

    assert run(body).exit_code == 130
    assert run(body, code=None).exit_code == 1


def test_other_exit_codes_are_unchanged():
    def usage():
        raise click.UsageError("bad")

    def failure():
        raise click.ClickException("bad")

    assert run(usage).exit_code == 2
    assert run(failure).exit_code == 1
    assert run(lambda: click.get_current_context().exit(3)).exit_code == 3
    assert run(lambda: None).exit_code == 0
    assert run(interrupt).exit_code == 130


def test_outside_standalone_mode_the_abort_says_why():
    with pytest.raises(click.Abort) as info:
        command(interrupt).main([], standalone_mode=False)
    assert info.value.interrupted is True
    assert isinstance(info.value.__cause__, KeyboardInterrupt)

    def eof():
        raise EOFError

    with pytest.raises(click.Abort) as info:
        command(eof).main([], standalone_mode=False)
    assert info.value.interrupted is False


def test_ctrl_c_exits_quietly():
    result = run(interrupt)
    assert result.exit_code == 130 and result.stderr == "\n"
    assert run(lambda: click.prompt("Name"), input=CtrlC()).stderr == ""
    assert run(lambda: click.confirm("Continue?"), input=CtrlC()).stderr == ""
