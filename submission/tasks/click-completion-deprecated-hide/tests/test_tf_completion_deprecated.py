import click
from click.shell_completion import ShellComplete


def complete(cli, args, incomplete):
    return ShellComplete(cli, {}, cli.name, "_CLI_COMPLETE").get_completions(args, incomplete)


def values(cli, args, incomplete):
    return [item.value for item in complete(cli, args, incomplete)]


def make_group(chain=False):
    @click.group(chain=chain)
    def cli():
        pass

    @cli.command(help="Start the service.")
    def start():
        pass

    @cli.command(help="Show the status.")
    def status():
        pass

    @cli.command(help="Stop the service.")
    def stop():
        pass

    @cli.command(help="Old name for start.", deprecated="Use 'start'.")
    def begin():
        pass

    @cli.command(help="Old launcher.", deprecated=True)
    def launch():
        pass

    @cli.command(deprecated=True, hidden=True)
    def secret():
        pass

    return cli


def make_command():
    @click.command()
    @click.option("--name", help="Your name.")
    @click.option("--label", help="Old name for --name.", deprecated=True)
    @click.option("--level", type=int)
    @click.option("--colour/--no-colour", deprecated="Use NO_COLOR.")
    @click.option("--token", hidden=True, deprecated=True)
    def cmd(name, label, level, colour, token):
        pass

    return cmd


def by_value(cli, args, incomplete):
    return {item.value: item for item in complete(cli, args, incomplete)}


def test_items_say_whether_they_are_deprecated():
    items = by_value(make_group(), [], "") | by_value(make_group(), [], "b") | by_value(make_group(), [], "l")
    assert items["begin"].deprecated is True and items["launch"].deprecated is True
    assert items["start"].deprecated is False and items["stop"].deprecated is False
    opts = by_value(make_command(), [], "--n") | by_value(make_command(), [], "--la")
    assert opts["--name"].deprecated is False and opts["--label"].deprecated is True


def test_help_text_keeps_the_deprecated_label():
    begin = by_value(make_group(), [], "b")["begin"]
    assert begin.deprecated is True
    assert begin.help == "Old name for start. (DEPRECATED: Use 'start'.)"
    assert by_value(make_group(), [], "st")["start"].help == "Start the service."


def test_hidden_items_are_never_offered():
    assert [item.deprecated for item in complete(make_group(), [], "s")] == [False, False, False]
    assert "secret" not in values(make_group(), [], "")
    assert values(make_group(), [], "se") == []
    assert values(make_command(), [], "--t") == []


def test_an_old_name_still_completes_when_nothing_else_matches():
    assert [item.deprecated for item in complete(make_group(), [], "b")] == [True]
    assert values(make_group(), [], "b") == ["begin"]
    assert values(make_group(), [], "la") == ["launch"]
    assert values(make_command(), [], "--la") == ["--label"]
    assert values(make_command(), [], "--no") == ["--no-colour"]


def test_used_options_and_argument_values_are_unchanged():
    assert "--level" not in values(make_command(), ["--level", "1"], "--l")
    assert by_value(make_command(), ["--level", "1"], "--n")["--name"].deprecated is False

    @click.command()
    @click.argument("mode", type=click.Choice(["old", "new"]))
    def cmd(mode):
        pass

    assert values(cmd, [], "") == ["old", "new"]


def test_deprecated_commands_still_run():
    assert by_value(make_group(), [], "la")["launch"].deprecated is True
    result = click.testing.CliRunner().invoke(make_group(), ["begin"])
    assert result.exit_code == 0


def test_deprecated_commands_are_left_out():
    assert values(make_group(), [], "") == ["start", "status", "stop"]
    assert values(make_group(), [], "s") == ["start", "status", "stop"]


def test_deprecated_options_are_left_out():
    assert values(make_command(), [], "--") == ["--name", "--level", "--help"]
    assert values(make_command(), [], "--l") == ["--level"]
    assert values(make_command(), [], "--c") == ["--colour"]


def test_chained_siblings_follow_the_same_rule():
    got = values(make_group(chain=True), ["start"], "")
    assert "stop" in got and "status" in got
    assert "begin" not in got and "launch" not in got
