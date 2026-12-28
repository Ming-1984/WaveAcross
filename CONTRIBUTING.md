# Contributing to WaveAcross

Start from `main` and open a pull request. Describe the entry point, the user's role, what happened and what you expected. For map changes include a desktop and a narrow-screen example. Use synthetic meetings, accounts and messages. Report suspected data exposure [privately](SECURITY.md).

## Local checks

Use Python 3.12 in a virtual environment. Run these commands from the repository root.

```sh
python -m pip install -r apps/workbench/requirements.txt
python -m unittest discover -s apps/workbench -p "test_*.py"
python apps/web/build.py --check
```

Edit the source in `apps/web/` and run `python apps/web/build.py --sync-brand` before committing the generated HTML. Follow the [component build instructions](apps/web/components/README.md) when updating UI dependencies. Include lockfiles and license notices in the same change.

## Review

- For a new source, document consent, the data retained and how disconnection and withdrawal affect existing records.
- For a change to organization access, run the [isolated portal tests](tests/README.md). Include what a second organization can see and what happens after revocation.
- For an Odoo schema or view change, update the addon manifest version and test an upgrade on a disposable copy. Keep image updates separate from database migrations.
- List the tests you ran and any gaps. Wait for the Windows and Linux checks before merging.

[Architecture and directory map](docs/architecture.md) · [Test commands](tests/README.md) · [Third-party licenses](THIRD_PARTY.md)
