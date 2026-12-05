import click
import pytest
from click.testing import CliRunner


def make_cli():
    @click.group()
    def cli():
        pass

    @cli.command(aliases=["d", "dep"])
    @click.option("--env", default="staging")
    def deploy(env):
        """Deploy the application."""
        click.echo(f"deploying to {env}")

    @cli.command()
    def status():
        """Show the status."""
        click.echo("all good")

    return cli


def test_every_alias_runs_the_command():
    for name in ("deploy", "d", "dep"):
        result = CliRunner().invoke(make_cli(), [name, "--env", "prod"])
        assert result.exit_code == 0, result.output
        assert result.output == "deploying to prod\n"


def test_commands_without_aliases_work_as_before():
    cli = make_cli()
    assert cli.commands["status"].aliases == ()
    assert CliRunner().invoke(cli, ["status"]).output == "all good\n"
    assert sorted(cli.commands) == ["deploy", "status"]


def test_unknown_names_are_still_errors():
    result = CliRunner().invoke(make_cli(), ["depl"])
    assert result.exit_code == 2
    assert "No such command 'depl'" in result.output


def test_invoked_subcommand_is_the_real_name():
    seen = []

    @click.group()
    @click.pass_context
    def cli(ctx):
        seen.append(ctx.invoked_subcommand)

    @cli.command(aliases=["b"])
    @click.pass_context
    def build(ctx):
        seen.append(ctx.info_name)

    result = CliRunner().invoke(cli, ["b"])
    assert result.exit_code == 0, result.output
    assert seen == ["build", "build"]


def test_help_through_an_alias_shows_the_real_command_path():
    result = CliRunner().invoke(make_cli(), ["d", "--help"])
    assert result.exit_code == 0
    assert result.output.startswith("Usage: cli deploy [OPTIONS]")


def test_group_help_lists_aliases_after_the_name():
    result = CliRunner().invoke(make_cli(), ["--help"])
    assert "  deploy (d, dep)  Deploy the application.\n" in result.output
    assert "  status           Show the status.\n" in result.output
    rows = [line.split()[0] for line in result.output.split("Commands:")[1].splitlines() if line.strip()]
    assert rows == ["deploy", "status"]


def test_aliases_work_in_chained_groups():
    @click.group(chain=True)
    def cli():
        pass

    @cli.command(aliases=["b"])
    def build():
        click.echo("build")

    @cli.command("test", aliases=["t"])
    def run_tests():
        click.echo("test")

    result = CliRunner().invoke(cli, ["b", "t", "build"])
    assert result.exit_code == 0, result.output
    assert result.output == "build\ntest\nbuild\n"


def test_alias_clashing_with_a_command_name_is_rejected():
    cli = make_cli()
    with pytest.raises(ValueError) as exc:
        cli.add_command(click.Command("destroy", aliases=["status"]))
    assert str(exc.value) == "Alias 'status' of command 'destroy' is already used by command 'status'."
    assert "destroy" not in cli.commands


def test_alias_clashing_with_another_alias_is_rejected():
    cli = make_cli()
    with pytest.raises(ValueError) as exc:

        @cli.command(aliases=["dep"])
        def depot():
            pass

    assert str(exc.value) == "Alias 'dep' of command 'depot' is already used by command 'deploy'."
    assert "depot" not in cli.commands


def test_name_clashing_with_an_alias_is_rejected():
    cli = make_cli()
    with pytest.raises(ValueError) as exc:
        cli.add_command(click.Command("d"))
    assert str(exc.value) == "Command name 'd' is already an alias of command 'deploy'."


def test_re_registering_a_name_replaces_the_command_and_its_aliases():
    cli = make_cli()
    cli.add_command(click.Command("deploy", aliases=["d"], callback=lambda: click.echo("v2")))
    assert CliRunner().invoke(cli, ["d"]).output == "v2\n"
    result = CliRunner().invoke(cli, ["dep"])
    assert result.exit_code == 2
    assert "No such command 'dep'" in result.output


def test_a_single_string_is_one_alias():
    assert click.Command("deploy", aliases="dep").aliases == ("dep",)
    assert click.Command("deploy", aliases=["d", "dep"]).aliases == ("d", "dep")


def test_info_dict_lists_aliases_only_when_set():
    cli = make_cli()
    with click.Context(cli) as ctx:
        info = cli.to_info_dict(ctx)
    assert info["commands"]["deploy"]["aliases"] == ["d", "dep"]
    assert "aliases" not in info["commands"]["status"]
    assert sorted(info["commands"]) == ["deploy", "status"]


def test_aliases_ignore_case():
    result = CliRunner().invoke(make_cli(), ["DEP", "--env", "prod"])
    assert result.exit_code == 0, result.output
    assert result.output == "deploying to prod\n"
    assert CliRunner().invoke(make_cli(), ["D"]).output == "deploying to staging\n"


def test_command_names_stay_case_sensitive():
    result = CliRunner().invoke(make_cli(), ["DEPLOY"])
    assert result.exit_code == 2
    assert "No such command 'DEPLOY'" in result.output


def test_clashes_are_detected_ignoring_case():
    cli = make_cli()
    with pytest.raises(ValueError) as exc:
        cli.add_command(click.Command("destroy", aliases=["D"]))
    assert str(exc.value) == "Alias 'D' of command 'destroy' is already used by command 'deploy'."
    with pytest.raises(ValueError) as exc:
        cli.add_command(click.Command("dEp"))
    assert str(exc.value) == "Command name 'dEp' is already an alias of command 'deploy'."
