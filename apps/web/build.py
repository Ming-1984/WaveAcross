"""Bundle the offline workspace. --sync-brand refreshes standalone pages and member app icons."""
import argparse
import base64
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parent
project = root.parents[1]
brand = project / "assets/brand"


def data_uri(path, mime):
    asset = brand / path
    # Git may check out SVG text with platform line endings. Keep embedded images reproducible.
    content = asset.read_text(encoding="utf-8").encode("utf-8") if mime == "image/svg+xml" else asset.read_bytes()
    data = base64.b64encode(content).decode("ascii")
    return f"data:{mime};base64,{data}"


def brand_fragments():
    name = (brand / "svg/wordmark-black.svg").read_text(encoding="utf-8")
    name = name.replace('<svg ', '<svg class="wordmark" ', 1)
    name = name.replace('width="650" height="110"', 'width="124"')
    name = name.replace('fill="#000000"', 'fill="currentColor"')
    name = re.sub(r">\s+<", "><", name.strip())
    icon = data_uri("icons/favicon.svg", "image/svg+xml")
    touch = data_uri("icons/app-180.png", "image/png")
    return {
        "wordmark": name,
        "icons": f'<link rel="icon" type="image/svg+xml" sizes="any" href="{icon}">'
                 f'<link rel="apple-touch-icon" sizes="180x180" href="{touch}">',
    }


def standalone(source, fragments):
    for key, data in fragments.items():
        start, end = f"<!-- wa:{key} -->", f"<!-- /wa:{key} -->"
        if source.count(start) != 1 or source.count(end) != 1:
            raise ValueError(f"Expected one delimited {key} slot")
        prefix, tail = source.split(start)
        _, suffix = tail.split(end)
        source = prefix + start + data + end + suffix
    return source


component_styles = ("palette.css", "vendor/pico.css", "component-theme.css")


def inline_styles(names):
    blocks = []
    for name in names:
        css = (root / name).read_text(encoding="utf-8")
        if name == "vendor/pico.css":
            # Even the conditional distribution resets :root, body and all
            # elements. Localize those resets as well as the form controls.
            css = re.sub(r'^@charset\s+"[^"]+";\s*', "", css)
            css = css.replace(":root", ":scope")
            css = re.sub(r"\.pico(?=[\s:{.#,>+~\[])", ":scope", css)
            css = "@scope (.pico) {\n" + css + "\n}"
        blocks.append(css)
    return "\n".join(blocks)


def inline_scripts(names):
    blocks = []
    for name in names:
        script = (root / name).read_text(encoding="utf-8")
        script = re.sub(r"</script", lambda m: r"<\/" + m[0][2:], script, flags=re.I)
        blocks.append("<script>\n" + script + "\n</script>")
    return "\n".join(blocks)


def workspace(fragments, *, member=False):
    template = standalone((root / "frame.html").read_text(encoding="utf-8"), fragments)
    connections = "" if member else (root/"agent-connection.html").read_text(encoding="utf-8")
    template = template.replace("<!-- AGENT CONNECTION -->", connections)
    shell = "../odoo/addons/waveacross_workspace/static/src/"
    def local(*names):
        return () if member else names

    if member:
        template = template.replace("<!-- INSTANCE -->", (
            "<script>window.WAVEACROSS_MEMBER_MAP=true;window.WAVEACROSS_GOVERNED_MAP=true;</script>"
        ))
    style = inline_styles([
        *component_styles, "style.css", "pages.css", "conversation.css", "experience.css", "atlas-scale.css",
        *local(shell + "workspace-sidebar.css"), "member-map.css" if member else "work-layout.css",
        "detail-layout.css", *local("source-connectors.css"),
        "dayline.css", *local("agent-connection.css"),
    ])
    # Classic scripts keep file:// usable without a module server. Bind controls before startup.
    scripts = [
        "vendor/chat-ui.js", "vendor/geo.js", *local("vendor/ical.js", "vendor/caption-time.js"), "model.js", "vendor/places.js",
        "metadata.js", "research.js", "activity.js", "atlas.js", shell + "workspace-sidebar.js", "views.js",
        *local("source-api.js", "official-sources.js", "source-settings.js", "workspace.js", "calendar.js"),
        "intake.js", *local("source-intake.js", "source-sync.js"), "pages.js", "finding-detail.js", "shared.js", *local("agent-connection.js"), "member-brief.js", "call-cards.js",
        *(["member-pi.js"] if member else []),
        "topic-map.js", "contact-search.js", "assistant-search.js", "chat-render.js", "conversation.js", "atlas-index.js", "discovery.js", "density.js", *local("archive.js"),
        *local(shell + "workspace-drawer.js", "workbench.js", "receipt-agent.js"), "dayline.js", "meeting-catalog.js",
        "navigation.js", "timeline-controls.js", *local("workspace-forms.js"), "app.js", "map-controls.js",
    ]
    code = inline_scripts(scripts)
    if not member:
        rules = (project / "apps/workbench/source_signals.json").read_text(encoding="utf-8")
        code = code.replace("/* SOURCE_RULES */null", rules.strip())
    return template.replace("<!-- STYLE -->", "<style>\n" + style + "\n</style>").replace("<!-- SCRIPTS -->", code)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sync-brand", action="store_true", help="Refresh page branding and member app icons")
    parser.add_argument("--check", action="store_true", help="Verify the bundle and all brand slots without writing")
    parser.add_argument("--member", action="store_true", help="Write the Odoo member map to stdout")
    args = parser.parse_args()
    fragments = brand_fragments()
    if args.member:
        if args.check or args.sync_brand:
            parser.error("--member builds only the member map")
        sys.stdout.buffer.write(workspace(fragments, member=True).encode("utf-8"))
        return
    outputs = {root / "index.html": workspace(fragments)}
    if args.sync_brand or args.check:
        pages = ["tests/browser/legacy/entry.html", "apps/workbench/unlock.html", "tests/browser/legacy/standalone-member.html", "apps/mcp/topic-card.html"]
        for rel in pages:
            file = project / rel
            slots = fragments
            if rel in ("tests/browser/legacy/entry.html","apps/workbench/unlock.html", "tests/browser/legacy/standalone-member.html"):
                slots = {**fragments, "palette":"<style>"+inline_styles(["palette.css"])+"</style>"}
            outputs[file] = standalone(file.read_text(encoding="utf-8"), slots)
        # The Odoo add-on can serve these files directly without a public media route.
        app = project / "apps/odoo/addons/waveacross_workspace/static/app"
        for size in (180, 192, 512):
            icon = f"app-{size}.png"
            outputs[app / icon] = (brand / "icons" / icon).read_bytes()
    stale = []
    for file, content in outputs.items():
        binary = isinstance(content, bytes)
        if file.exists() and (file.read_bytes() if binary else file.read_text(encoding="utf-8")) == content:
            continue
        if args.check:
            stale.append(str(file.relative_to(project)))
        elif binary:
            file.write_bytes(content)
        else:
            file.write_text(content, encoding="utf-8")
    if stale:
        raise SystemExit("Run python apps/web/build.py --sync-brand to refresh " + ", ".join(stale))


if __name__ == "__main__":
    main()
