from decimal import Decimal
import re

import pytest

import click
from click.testing import CliRunner

B = 1024


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("512", 512),
        ("0", 0),
        ("12B", 12),
        ("10KB", 10 * B),
        ("10kb", 10 * B),
        ("10 K", 10 * B),
        (" 2 g ", 2 * B**3),
        ("3TB", 3 * B**4),
        ("1.5MiB", 1572864),
        ("1TiB", 1024**4),
        ("2.3KB", int(Decimal("2.3") * B)),
        (".5GiB", 512 * 1024**2),
    ],
)
def test_parses_sizes(raw, expected):
    assert click.ByteSize().convert(raw, None, None) == expected


def test_ints_pass_through():
    assert click.ByteSize().convert(4096, None, None) == 4096


def test_bools_are_not_sizes():
    with pytest.raises(click.BadParameter, match=re.escape("True is not a valid size.")):
        click.ByteSize().convert(True, None, None)


@pytest.mark.parametrize("raw", ["ten", "-1KB", "1..5MB", "KB", "", "1 2MB"])
def test_rejects_malformed_sizes(raw):
    with pytest.raises(click.BadParameter, match=re.escape(f"{raw!r} is not a valid size.")):
        click.ByteSize().convert(raw, None, None)


def test_rejects_unknown_units():
    with pytest.raises(click.BadParameter, match=re.escape("'XB' is not a known size unit.")):
        click.ByteSize().convert("5XB", None, None)


def test_bounds_are_inclusive():
    size = click.ByteSize(min=10, max=B)
    assert size.convert("1KB", None, None) == B
    assert size.convert("10", None, None) == 10
    with pytest.raises(click.BadParameter, match=re.escape(f"{2 * B} bytes is larger than the maximum of {B} bytes.")):
        size.convert("2KB", None, None)
    with pytest.raises(click.BadParameter, match=re.escape("9 bytes is smaller than the minimum of 10 bytes.")):
        size.convert("9", None, None)


def test_command_line_integration():
    @click.command()
    @click.option("--limit", type=click.ByteSize(max=1024**3))
    def cli(limit):
        click.echo(repr(limit))

    ok = CliRunner().invoke(cli, ["--limit", "1KiB"])
    assert ok.exit_code == 0 and ok.output.strip() == "1024"
    bad = CliRunner().invoke(cli, ["--limit", "huge"])
    assert bad.exit_code == 2
    assert "Invalid value for '--limit': 'huge' is not a valid size." in bad.output


def test_info_dict_and_export():
    assert click.ByteSize(min=1, max=5).to_info_dict() == {
        "param_type": "ByteSize", "name": "byte size", "min": 1, "max": 5,
    }
    from click import ByteSize
    from click.types import ByteSize as Same
    assert ByteSize is Same
