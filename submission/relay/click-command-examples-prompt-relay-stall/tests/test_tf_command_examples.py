import click
from click.testing import CliRunner


def make_cli():
    @click.group()
    def cli():
        """Deployment tool."""

    @cli.command(
        examples=[
            "--env staging",
            ("Roll back the last release:", "--rollback --env prod"),
        ],
        epilog="See the runbook for details.",
    )
    @click.option("--env")
    @click.option("--rollback", is_flag=True)
    def deploy(env, rollback):
        """Deploy the service."""

    return cli


def test_examples_section_is_rendered_after_options_and_before_epilog():
    out = CliRunner().invoke(make_cli(), ["deploy", "--help"], prog_name="tool").output
    expected = (
        "Examples:\n"
        "  $ tool deploy --env staging\n"
        "  Roll back the last release:\n"
        "    $ tool deploy --rollback --env prod\n"
    )
    assert expected in out
    assert out.index("Options:") < out.index("Examples:") < out.index("See the runbook")


def test_no_section_without_examples():
    out = CliRunner().invoke(make_cli(), ["--help"], prog_name="tool").output
    assert "Examples:" not in out


def test_long_example_lines_are_not_wrapped():
    @click.command(examples=["--" + "x" * 120])
    def cmd():
        pass

    out = CliRunner().invoke(cmd, ["--help"], prog_name="c").output
    assert "  $ c --" + "x" * 120 + "\n" in out


def test_info_dict_lists_examples():
    cli = make_cli()
    with click.Context(cli) as ctx:
        info = cli.to_info_dict(ctx)
    assert info["commands"]["deploy"]["examples"] == ["--env staging", ["Roll back the last release:", "--rollback --env prod"]]
    assert "examples" not in info


def test_attribute_defaults_to_an_empty_list():
    assert click.Command("c").examples == []
    cmd = click.Command("c", examples=("--a", ("Desc", "--b")))
    assert cmd.examples == ["--a", ("Desc", "--b")]


def test_group_examples_use_the_group_path():
    @click.group(examples=["deploy --env prod"])
    def cli():
        pass

    @cli.command()
    def deploy():
        pass

    out = CliRunner().invoke(cli, ["--help"], prog_name="tool").output
    assert "Examples:\n  $ tool deploy --env prod\n" in out
    assert out.index("Commands:") < out.index("Examples:")


def test_nested_commands_show_the_full_command_path():
    @click.group()
    def cli():
        pass

    @cli.group()
    def db():
        pass

    @db.command(examples=["--to 42"])
    def migrate():
        pass

    out = CliRunner().invoke(cli, ["db", "migrate", "--help"], prog_name="tool").output
    assert "  $ tool db migrate --to 42\n" in out


def test_section_is_last_without_an_epilog():
    @click.command(examples=["--fast"])
    @click.option("--fast", is_flag=True)
    def cmd(fast):
        """Run it."""

    out = CliRunner().invoke(cmd, ["--help"], prog_name="run").output
    assert out.endswith("Examples:\n  $ run --fast\n")


def test_format_examples_can_be_overridden():
    class Quiet(click.Command):
        def format_examples(self, ctx, formatter):
            formatter.write_paragraph()
            formatter.write("(examples hidden)\n")

    @click.command(cls=Quiet, examples=["--x"])
    def cmd():
        pass

    out = CliRunner().invoke(cmd, ["--help"], prog_name="q").output
    assert "(examples hidden)" in out and "Examples:" not in out


def test_tuple_only_examples():
    @click.command(examples=[("First:", "a"), ("Second:", "b")])
    def cmd():
        pass

    out = CliRunner().invoke(cmd, ["--help"], prog_name="t").output
    assert "Examples:\n  First:\n    $ t a\n  Second:\n    $ t b\n" in out
