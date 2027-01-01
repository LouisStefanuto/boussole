# boussole

## Install

Create a virtual environment and install dependencies.

```console
uv venv --python 3.13
source .venv/bin/activate
uv sync
```

## Run

We provide a CLI to run key commands:

```console
uv run boussole --help
```

## Dev

To contribute, install the dev dependencies :

```console
uv sync --extra dev

# Dev tools
uv run pre-commit run --all-files
uv run pytest
```

## Documentation

To preview your documentation in real-time while editing, run:

```console
uv sync --extra docs
uv run mkdocs serve
```
