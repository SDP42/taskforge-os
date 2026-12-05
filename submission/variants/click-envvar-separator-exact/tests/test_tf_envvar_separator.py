import click
import pytest
from click.testing import CliRunner


def make_cli(**settings):
    @click.command(context_settings=settings)
    @click.option("--tag", "tags", multiple=True, envvar="APP_TAGS", envvar_separator=",")
    @click.option("--size", nargs=2, type=int, envvar="APP_SIZE", envvar_separator="x")
    @click.option("--label", "labels", multiple=True, envvar_separator=";")
    def cli(tags, size, labels):
        click.echo(f"tags={list(tags)} size={size} labels={list(labels)}")

    return cli


def run(env, args=(), **settings):
    result = CliRunner().invoke(make_cli(**settings), list(args), env=env)
    assert result.exit_code == 0, result.output
    return result.output.strip()


def test_multiple_option_splits_on_the_separator():
    assert run({"APP_TAGS": "red,green,blue"}) == "tags=['red', 'green', 'blue'] size=None labels=[]"


def test_whitespace_no_longer_splits():
    assert run({"APP_TAGS": "dark red,light blue"}) == "tags=['dark red', 'light blue'] size=None labels=[]"


def test_nargs_option_splits_on_the_separator():
    assert run({"APP_SIZE": "3x4"}) == "tags=[] size=(3, 4) labels=[]"


def test_separator_replaces_the_types_own_splitter():
    @click.command()
    @click.option("--path", "paths", multiple=True, type=click.Path(), envvar="APP_PATHS", envvar_separator=",")
    def cli(paths):
        click.echo(repr(paths))

    result = CliRunner().invoke(cli, [], env={"APP_PATHS": "a/b,c/d"})
    assert result.output.strip() == "('a/b', 'c/d')"


def test_multiple_with_nargs_batches_after_splitting():
    @click.command()
    @click.option("--point", "points", multiple=True, nargs=2, type=int, envvar="APP_POINTS", envvar_separator=",")
    def cli(points):
        click.echo(repr(points))

    result = CliRunner().invoke(cli, [], env={"APP_POINTS": "1,2,3,4"})
    assert result.output.strip() == "((1, 2), (3, 4))"


def test_auto_envvar_prefix_uses_the_separator():
    assert run({"APP_LABELS": "x;y"}, auto_envvar_prefix="APP") == "tags=[] size=None labels=['x', 'y']"


def test_command_line_values_are_never_split():
    assert run({"APP_TAGS": "a,b"}, ["--tag", "c,d"]) == "tags=['c,d'] size=None labels=[]"


def test_empty_separator_is_rejected():
    with pytest.raises(ValueError) as exc:
        click.Option(["--a"], multiple=True, envvar_separator="")
    assert str(exc.value) == "'envvar_separator' cannot be an empty string."


def test_single_value_options_reject_a_separator():
    expected = "'envvar_separator' is only valid for options that take several values ('multiple' or 'nargs' > 1)."
    for kwargs in ({}, {"is_flag": True}, {"count": True}):
        with pytest.raises(TypeError) as exc:
            click.Option(["--a"], envvar_separator=",", **kwargs)
        assert str(exc.value) == expected
    assert click.Option(["--a"], multiple=True, envvar_separator=",").envvar_separator == ","
    assert click.Option(["--a"], nargs=2, envvar_separator=",").envvar_separator == ","
    assert click.Option(["--a"], multiple=True).envvar_separator is None


def test_info_dict_lists_the_separator_only_when_set():
    assert click.Option(["--a"], multiple=True, envvar_separator=",").to_info_dict()["envvar_separator"] == ","
    assert "envvar_separator" not in click.Option(["--a"], multiple=True).to_info_dict()


def test_items_are_kept_exactly_as_written():
    assert run({"APP_TAGS": " red , ,green ,,"}) == "tags=[' red ', ' ', 'green ', '', ''] size=None labels=[]"


def test_spaces_around_numbers_reach_the_type_unchanged():
    assert run({"APP_SIZE": " 3 x 4 "}) == "tags=[] size=(3, 4) labels=[]"
    result = CliRunner().invoke(make_cli(), [], env={"APP_SIZE": "3xx4"})
    assert result.exit_code == 2
