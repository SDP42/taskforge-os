import pytest

import click
from click.testing import CliRunner


def make_cli(**kw):
    @click.command()
    def cli():
        value = click.prompt("Age", type=int, **kw)
        click.echo(f"age={value}")

    return cli


def test_gives_up_after_max_attempts():
    result = CliRunner().invoke(make_cli(max_attempts=2), input="a\nb\nc\n")
    assert result.exit_code == 1
    assert result.output.count("Error: 'a' is not a valid integer.") == 1
    assert "Error: 'b' is not a valid integer." in result.output
    assert "Error: Too many invalid attempts (2)." in result.output
    assert "Error: 'c'" not in result.output
    assert "Aborted!" in result.output


def test_valid_value_before_the_limit():
    result = CliRunner().invoke(make_cli(max_attempts=3), input="x\n42\n")
    assert result.exit_code == 0 and "age=42" in result.output


def test_none_means_unlimited():
    result = CliRunner().invoke(make_cli(max_attempts=None), input="a\nb\nc\nd\n7\n")
    assert result.exit_code == 0 and "age=7" in result.output


def test_empty_input_with_default_is_not_an_attempt():
    result = CliRunner().invoke(make_cli(max_attempts=1, default=5), input="\n")
    assert result.exit_code == 0 and "age=5" in result.output


def test_rejects_non_positive_limit():
    with pytest.raises(ValueError, match="max_attempts must be at least 1."):
        click.prompt("Age", type=int, max_attempts=0)
