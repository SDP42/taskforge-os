from datetime import timedelta
import re

import pytest

import click
from click.testing import CliRunner


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("90", timedelta(seconds=90)),
        ("45s", timedelta(seconds=45)),
        ("1h30m", timedelta(hours=1, minutes=30)),
        ("1h 30m", timedelta(hours=1, minutes=30)),
        ("1.5h", timedelta(minutes=90)),
        ("2 days 3 hours", timedelta(days=2, hours=3)),
        ("10MIN", timedelta(minutes=10)),
        ("0s", timedelta(0)),
        (".5m", timedelta(seconds=30)),
    ("2w 1d", timedelta(days=15)),
    ],
)
def test_parses_durations(raw, expected):
    assert click.Duration().convert(raw, None, None) == expected


def test_timedelta_passes_through():
    assert click.Duration().convert(timedelta(hours=2), None, None) == timedelta(hours=2)


@pytest.mark.parametrize("raw", ["soon", "-5m", "1h-30m", "", "h", "5 parsecs"])
def test_rejects_invalid_values(raw):
    with pytest.raises(click.BadParameter, match=re.escape(f"{raw!r} is not a valid duration.")):
        click.Duration().convert(raw, None, None)


def test_rejects_repeated_units():
    with pytest.raises(click.BadParameter, match=re.escape("'1h 2hours' uses the unit 'hours' more than once.")):
        click.Duration().convert("1h 2hours", None, None)


def test_bounds_are_inclusive():
    d = click.Duration(min=timedelta(seconds=10), max=timedelta(hours=1))
    assert d.convert("1h", None, None) == timedelta(hours=1)
    assert d.convert("10s", None, None) == timedelta(seconds=10)
    with pytest.raises(click.BadParameter, match=re.escape("1:00:01 is longer than the maximum of 1:00:00.")):
        d.convert("1h1s", None, None)
    with pytest.raises(click.BadParameter, match=re.escape("0:00:05 is shorter than the minimum of 0:00:10.")):
        d.convert("5s", None, None)


def test_command_line_integration():
    @click.command()
    @click.option("--timeout", type=click.Duration(), default="30s")
    def cli(timeout):
        click.echo(int(timeout.total_seconds()))

    assert CliRunner().invoke(cli, []).output.strip() == "30"
    assert CliRunner().invoke(cli, ["--timeout", "2m"]).output.strip() == "120"
    bad = CliRunner().invoke(cli, ["--timeout", "later"])
    assert bad.exit_code == 2
    assert "Invalid value for '--timeout': 'later' is not a valid duration." in bad.output


def test_info_dict_and_export():
    info = click.Duration(max=timedelta(minutes=5)).to_info_dict()
    assert info == {"param_type": "Duration", "name": "duration", "min": None, "max": timedelta(minutes=5)}
    from click import Duration
    assert Duration is click.types.Duration
