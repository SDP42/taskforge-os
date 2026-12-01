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
