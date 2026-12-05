import io

import click
import pytest
from click.testing import CliRunner

RED = click.style("alert", fg="red")
PLAIN = "alert\nnote\n"


class Terminal(io.StringIO):
    def isatty(self):
        return True


@pytest.fixture(autouse=True)
def clean_environment(monkeypatch):
    monkeypatch.delenv("NO_COLOR", raising=False)
    monkeypatch.delenv("FORCE_COLOR", raising=False)


def make_cli(**settings):
    @click.command(context_settings=settings)
    def cli():
        click.echo(RED)
        click.secho("note", fg="blue")

    return cli


def run(env=None, **settings):
    result = CliRunner().invoke(make_cli(**settings), [], color=True, env=env or {})
    assert result.exit_code == 0, result.output
    return result.output


def echo_to(stream, **kwargs):
    click.echo(RED, file=stream, **kwargs)
    return stream.getvalue()


def test_no_color_strips_styles():
    assert run({"NO_COLOR": "1"}) == PLAIN


def test_any_non_empty_value_disables_color():
    for value in ("1", "true", "0", "no", "anything"):
        assert run({"NO_COLOR": value}) == PLAIN


def test_unset_or_empty_no_color_keeps_color():
    assert run() == f"{RED}\n" + click.style("note", fg="blue") + "\n"
    assert run({"NO_COLOR": ""}) == run()
    assert run({"NO_COLOR": "1"}) == PLAIN


def test_explicit_color_argument_wins():
    @click.command()
    def cli():
        click.echo(RED, color=True)
        click.echo(RED)

    result = CliRunner().invoke(cli, [], color=True, env={"NO_COLOR": "1"})
    assert result.output == f"{RED}\nalert\n"


def test_context_color_setting_wins():
    assert run({"NO_COLOR": "1"}, color=True) == run()
    assert run({"NO_COLOR": "1"}, color=False) == PLAIN
    assert run({"NO_COLOR": "1"}, color=None) == PLAIN


def test_outside_a_command_on_a_terminal(monkeypatch):
    assert echo_to(Terminal()) == f"{RED}\n"
    monkeypatch.setenv("NO_COLOR", "1")
    assert echo_to(Terminal()) == "alert\n"
    assert echo_to(Terminal(), color=True) == f"{RED}\n"


def test_style_itself_is_unchanged(monkeypatch):
    monkeypatch.setenv("NO_COLOR", "1")
    assert click.style("x", fg="red") == "\x1b[31mx\x1b[0m"
    assert echo_to(Terminal()) == "alert\n"


def test_error_output_and_prompts_are_stripped_too():
    @click.command()
    def cli():
        click.echo(RED, err=True)
        name = click.prompt(click.style("Name", fg="green"))
        click.echo(name)

    result = CliRunner().invoke(cli, [], input="ada\n", color=True, env={"NO_COLOR": "1"})
    assert result.exit_code == 0, result.output
    assert result.stderr == "alert\n"
    assert result.stdout == "Name: ada\nada\n"


def test_environment_is_read_each_time(monkeypatch):
    @click.command()
    def cli():
        click.echo(RED)
        monkeypatch.setenv("NO_COLOR", "1")
        click.echo(RED)

    result = CliRunner().invoke(cli, [], color=True)
    assert result.output == f"{RED}\nalert\n"


def test_force_color_keeps_styles_on_non_terminals(monkeypatch):
    assert echo_to(io.StringIO()) == "alert\n"
    monkeypatch.setenv("FORCE_COLOR", "1")
    assert echo_to(io.StringIO()) == f"{RED}\n"


def test_empty_force_color_is_ignored(monkeypatch):
    monkeypatch.setenv("FORCE_COLOR", "")
    assert echo_to(io.StringIO()) == "alert\n"
    monkeypatch.setenv("FORCE_COLOR", "0")
    assert echo_to(io.StringIO()) == f"{RED}\n"


def test_no_color_wins_over_force_color():
    assert run({"NO_COLOR": "1", "FORCE_COLOR": "1"}) == PLAIN


def test_explicit_settings_win_over_force_color(monkeypatch):
    monkeypatch.setenv("FORCE_COLOR", "1")
    assert echo_to(io.StringIO(), color=False) == "alert\n"
    assert run({"FORCE_COLOR": "1"}, color=False) == PLAIN
    assert echo_to(io.StringIO()) == f"{RED}\n"
