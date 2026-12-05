import pytest

import click
from click.testing import CliRunner


def make_cli(text="Age", **kw):
    @click.command()
    def cli():
        value = click.prompt(text, **kw)
        click.echo(f"value={value}")

    return cli


def test_gives_up_after_max_attempts():
    result = CliRunner().invoke(make_cli(type=int, max_attempts=2), input="a\nb\nc\n")
    assert result.exit_code == 1
    assert result.output.count("Error: 'a' is not a valid integer.") == 1
    assert "Error: 'b' is not a valid integer." in result.output
    assert "Error: Giving up after 2 failed attempts." in result.output
    assert "Error: 'c'" not in result.output
    assert "Aborted!" in result.output


def test_a_single_attempt():
    result = CliRunner().invoke(make_cli(type=int, max_attempts=1), input="a\n5\n")
    assert result.exit_code == 1
    assert "Error: Giving up after 1 failed attempts." in result.output
    assert "value=" not in result.output


def test_valid_value_before_the_limit():
    result = CliRunner().invoke(make_cli(type=int, max_attempts=3), input="x\ny\n42\n")
    assert result.exit_code == 0 and "value=42" in result.output
    assert "Giving up after" not in result.output


def test_none_means_unlimited():
    result = CliRunner().invoke(make_cli(type=int, max_attempts=None), input="a\nb\nc\nd\n7\n")
    assert result.exit_code == 0 and "value=7" in result.output


def test_empty_input_with_default_is_not_an_attempt():
    result = CliRunner().invoke(make_cli(type=int, max_attempts=1, default=5), input="\n")
    assert result.exit_code == 0 and "value=5" in result.output


def test_empty_input_without_default_is_not_an_attempt():
    result = CliRunner().invoke(make_cli(type=int, max_attempts=2), input="x\n\n\ny\n")
    assert result.exit_code == 1
    assert "Error: Giving up after 2 failed attempts." in result.output


def test_custom_value_proc_failures_count():
    def even(value):
        if int(value) % 2:
            raise click.UsageError(f"{value} is odd.")
        return int(value)

    result = CliRunner().invoke(make_cli(value_proc=even, max_attempts=2), input="1\n3\n4\n")
    assert result.exit_code == 1
    assert "Error: 3 is odd." in result.output and "Error: Giving up after 2 failed attempts." in result.output


def test_messages_go_to_the_error_stream():
    result = CliRunner().invoke(make_cli(type=int, max_attempts=1, err=True), input="a\n")
    assert "Error: Giving up after 1 failed attempts." in result.stderr
    assert "Giving up after" not in result.stdout


def test_rejects_non_positive_limit():
    for bad in (0, -1):
        with pytest.raises(ValueError, match="max_attempts must be at least 1."):
            click.prompt("Age", type=int, max_attempts=bad)


def test_confirmation_mismatches_count_as_attempts():
    result = CliRunner().invoke(make_cli("Code", confirmation_prompt=True, max_attempts=2), input="a\nb\nc\nd\ne\ne\n")
    assert result.exit_code == 1
    assert result.output.count("Error: The two entered values do not match.") == 2
    assert "Error: Giving up after 2 failed attempts." in result.output


def test_conversion_failures_and_mismatches_share_the_count():
    result = CliRunner().invoke(make_cli(type=int, confirmation_prompt=True, max_attempts=2), input="x\n1\n2\n")
    assert result.exit_code == 1
    assert "Error: 'x' is not a valid integer." in result.output
    assert "Error: Giving up after 2 failed attempts." in result.output
