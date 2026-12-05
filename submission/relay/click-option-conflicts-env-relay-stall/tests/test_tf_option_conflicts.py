import click
from click.testing import CliRunner


def make_cli(**settings):
    @click.command(context_settings=settings)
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
    assert runner.invoke(make_cli(), ["--csv", "--format", "yaml"]).output.strip() == "False True yaml"


def test_conflicting_options_are_rejected():
    result = CliRunner().invoke(make_cli(), ["--csv", "--json"])
    assert result.exit_code == 2
    assert "Error: Option '--json' cannot be used together with '--csv'." in result.output


def test_order_on_the_command_line_does_not_matter():
    for args in (["--json", "--csv"], ["--csv", "--json"]):
        result = CliRunner().invoke(make_cli(), args)
        assert result.exit_code == 2
        assert "Option '--json' cannot be used together with '--csv'." in result.output


def test_conflict_with_a_value_option():
    result = CliRunner().invoke(make_cli(), ["--json", "--format", "yaml"])
    assert result.exit_code == 2
    assert "Option '--json' cannot be used together with '--format'." in result.output


def test_first_listed_conflict_is_reported():
    result = CliRunner().invoke(make_cli(), ["--json", "--format", "yaml", "--csv"])
    assert result.exit_code == 2
    assert "Option '--json' cannot be used together with '--csv'." in result.output
    assert "'--format'" not in result.output


def test_defaults_never_conflict():
    result = CliRunner().invoke(make_cli(), ["--json"])
    assert result.exit_code == 0 and result.output.strip() == "True False text"


def test_environment_values_count_as_given():
    result = CliRunner().invoke(make_cli(), ["--json"], env={"APP_FORMAT": "yaml"})
    assert result.exit_code == 2
    assert "Option '--json' cannot be used together with '--format'." in result.output


def test_auto_envvar_values_count_as_given():
    result = CliRunner().invoke(make_cli(auto_envvar_prefix="APP"), ["--csv"], env={"APP_AS_JSON": "1"})
    assert result.exit_code == 2
    assert "Option '--json' cannot be used together with '--csv'." in result.output


def test_empty_environment_value_is_not_given():
    result = CliRunner().invoke(make_cli(), ["--json"], env={"APP_FORMAT": ""})
    assert result.exit_code == 0 and result.output.strip() == "True False text"

def test_conflict_with_an_argument_uses_its_name():
    @click.command()
    @click.option("--stdin", "use_stdin", is_flag=True, conflicts_with="path")
    @click.argument("path", required=False)
    def cli(use_stdin, path):
        click.echo(f"{use_stdin} {path}")

    result = CliRunner().invoke(cli, ["--stdin", "notes.txt"])
    assert result.exit_code == 2
    assert "Option '--stdin' cannot be used together with 'path'." in result.output
    assert CliRunner().invoke(cli, ["notes.txt"]).output.strip() == "False notes.txt"


def test_unknown_names_are_ignored():
    @click.command()
    @click.option("--a", is_flag=True, conflicts_with="missing")
    def cli(a):
        click.echo(a)

    assert CliRunner().invoke(cli, ["--a"]).output.strip() == "True"


def test_attribute_is_a_tuple():
    assert click.Option(["--a"], is_flag=True, conflicts_with="b").conflicts_with == ("b",)
    assert click.Option(["--a"], is_flag=True, conflicts_with=["b", "c"]).conflicts_with == ("b", "c")
    assert click.Option(["--a"]).conflicts_with == ()


def test_info_dict_lists_conflicts_only_when_set():
    opt = click.Option(["--a"], is_flag=True, conflicts_with="b")
    assert opt.to_info_dict()["conflicts_with"] == ["b"]
    assert "conflicts_with" not in click.Option(["--c"]).to_info_dict()
