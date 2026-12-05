import pytest

import click
from click.testing import CliRunner


def _fail(choice, value):
    with pytest.raises(click.BadParameter) as exc:
        choice.convert(value, None, None)
    return exc.value.message


def test_suggests_the_closest_choice():
    choice = click.Choice(["apple", "banana", "cherry"], suggest=True)
    assert _fail(choice, "bananna") == "'bananna' is not one of 'apple', 'banana', 'cherry'. Did you mean 'banana'?"


def test_no_suggestion_when_nothing_is_close():
    choice = click.Choice(["apple", "banana", "cherry"], suggest=True)
    assert _fail(choice, "zzz") == "'zzz' is not one of 'apple', 'banana', 'cherry'."


def test_suggestions_can_be_turned_off():
    choice = click.Choice(["apple", "banana"], suggest=False)
    assert choice.suggest is False
    assert _fail(choice, "bananna") == "'bananna' is not one of 'apple', 'banana'."
    assert click.Choice(["apple"]).suggest is False


def test_case_insensitive_choices_suggest_the_original_spelling():
    choice = click.Choice(["Staging", "Production"], case_sensitive=False, suggest=True)
    assert _fail(choice, "STAGNG").endswith("Did you mean 'staging'?")
    assert choice.convert("STAGING", None, None) == "Staging"


def test_cutoff_is_0_75():
    choice = click.Choice(["deploy"], suggest=True)
    assert _fail(choice, "depl").endswith("Did you mean 'deploy'?")
    assert "Did you mean" not in _fail(choice, "depot")


def test_command_line_integration():
    @click.command()
    @click.option("--env", type=click.Choice(["dev", "staging", "prod"], suggest=True))
    def cli(env):
        click.echo(env)

    result = CliRunner().invoke(cli, ["--env", "stagin"])
    assert result.exit_code == 2
    assert "Invalid value for '--env': 'stagin' is not one of 'dev', 'staging', 'prod'. Did you mean 'staging'?" in result.output
    assert CliRunner().invoke(cli, ["--env", "prod"]).output.strip() == "prod"


def test_picks_the_best_of_several_close_choices():
    choice = click.Choice(["start", "stop", "status", "restart"], suggest=True)
    assert _fail(choice, "statsu").endswith("Did you mean 'status'?")
    assert _fail(choice, "restat").endswith("Did you mean 'restart'?")


def test_case_sensitive_choice_suggests_the_correct_case():
    choice = click.Choice(["Staging", "Production"], suggest=True)
    assert _fail(choice, "staging").endswith("Did you mean 'Staging'?")


def test_single_choice_keeps_the_singular_message():
    choice = click.Choice(["deploy"], suggest=True)
    assert _fail(choice, "deploi") == "'deploi' is not 'deploy'. Did you mean 'deploy'?"


def test_argument_integration():
    @click.command()
    @click.argument("color", type=click.Choice(["red", "green", "blue"], suggest=True))
    def cli(color):
        click.echo(color)

    result = CliRunner().invoke(cli, ["gren"])
    assert result.exit_code == 2
    assert "Error: Invalid value for '{red|green|blue}': 'gren' is not one of 'red', 'green', 'blue'. Did you mean 'green'?" in result.output


def test_prompt_integration_reasks_with_the_suggestion():
    @click.command()
    @click.option("--env", prompt=True, type=click.Choice(["dev", "staging", "prod"], suggest=True))
    def cli(env):
        click.echo(f"env={env}")

    result = CliRunner().invoke(cli, input="stagin\nstaging\n")
    assert result.exit_code == 0
    assert "Error: 'stagin' is not one of 'dev', 'staging', 'prod'. Did you mean 'staging'?" in result.output
    assert "env=staging" in result.output
