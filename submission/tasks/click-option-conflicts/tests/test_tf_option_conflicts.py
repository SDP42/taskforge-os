import click
from click.testing import CliRunner


def make_cli(**extra):
    @click.command()
    @click.option("--json", "as_json", is_flag=True, conflicts_with=["as_csv", "fmt"])
    @click.option("--csv", "as_csv", is_flag=True)
    @click.option("--format", "fmt", default="text", envvar="APP_FORMAT")
    def cli(as_json, as_csv, fmt):
        click.echo(f"{as_json} {as_csv} {fmt}")

    return cli


def test_each_option_alone_is_fine():
    runner = CliRunner()
    assert runner.invoke(make_cli(), ["--json"]).output.strip() == "True False text"
    assert runner.invoke(make_cli(), ["--csv"]).output.strip() == "False True text"
    assert runner.invoke(make_cli(), ["--format", "yaml"]).output.strip() == "False False yaml"


def test_conflicting_options_are_rejected():
    result = CliRunner().invoke(make_cli(), ["--csv", "--json"])
    assert result.exit_code == 2
    assert "Error: Option '--json' cannot be used together with '--csv'." in result.output


def test_conflict_with_a_value_option():
    result = CliRunner().invoke(make_cli(), ["--json", "--format", "yaml"])
    assert result.exit_code == 2
    assert "Option '--json' cannot be used together with '--format'." in result.output


def test_defaults_and_environment_values_do_not_conflict():
    result = CliRunner().invoke(make_cli(), ["--json"], env={"APP_FORMAT": "yaml"})
    assert result.exit_code == 0 and result.output.strip() == "True False yaml"


def test_single_name_and_info_dict():
    opt = click.Option(["--a"], is_flag=True, conflicts_with="b")
    assert opt.conflicts_with == ("b",)
    assert opt.to_info_dict()["conflicts_with"] == ["b"]
    assert "conflicts_with" not in click.Option(["--c"]).to_info_dict()
