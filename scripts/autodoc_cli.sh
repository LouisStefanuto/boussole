#!/usr/bin/env sh
#
# Auto generate the documentation for the CLI commands.
# The output is a markdown file.

uv run typer src/boussole/cli.py utils docs --output docs/references/cli_api_reference.md
