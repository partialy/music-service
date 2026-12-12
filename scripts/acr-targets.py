"""Select Docker build targets for GitHub Actions."""
import json
import os
import re
import subprocess

IMAGES = {
    "server": "Dockerfile",
    "go": "music-engine/Dockerfile",
    "kg": "music-kg/Dockerfile",
    "wy": "music-wy/Dockerfile",
    "qq": "music-qq/Dockerfile",
}
PREFIXES = {
    "server": ("server/", "Dockerfile"),
    "go": ("music-engine/", "upstream-sources/go/"),
    "kg": ("music-kg/", "upstream-sources/kg/"),
    "wy": ("music-wy/", "upstream-sources/wy/"),
    "qq": ("music-qq/", "upstream-sources/qq/"),
}
SHARED = (".dockerignore", ".github/workflows/docker-acr.yml",
          ".github/actions/build-and-push-acr/", "scripts/acr-targets.py",
          "upstream-sources/SHA256SUMS", "upstream-sources/.gitattributes",
          "scripts/acr-publish.sh")


def matches(path, prefix):
    return path.startswith(prefix) if prefix.endswith("/") else path == prefix


def select_changed(paths):
    if any(matches(p, q) for p in paths for q in SHARED):
        return list(IMAGES)
    return [name for name, prefixes in PREFIXES.items()
            if any(matches(p, q) for p in paths for q in prefixes)]


def plan(event, ref, before="", target="", version=""):
    if event == "workflow_dispatch":
        target = target or "all"
        if target not in ("all", *IMAGES):
            raise ValueError("Unknown build target")
        names = list(IMAGES) if target == "all" else [target]
        latest = ref == "refs/heads/main"
        if not latest and not version:
            raise ValueError("Non-main manual builds require a release version")
    elif ref.startswith("refs/tags/"):
        tag = ref.removeprefix("refs/tags/")
        target = "all"
        for name in IMAGES:
            if tag.startswith(name + "-v"):
                target, tag = name, tag.removeprefix(name + "-")
                break
        version = tag
        names = list(IMAGES) if target == "all" else [target]
        # Versioned releases must not unexpectedly replace main's rolling latest.
        latest = False
    elif ref == "refs/heads/main":
        latest = True
        if not before or set(before) == {"0"}:
            names = list(IMAGES)
        else:
            try:
                changed = subprocess.check_output(
                    ["git", "diff", "--name-only", "--no-renames", before, "HEAD"],
                    text=True,
                ).splitlines()
                names = select_changed(changed)
            except subprocess.CalledProcessError:
                names = list(IMAGES)
    else:
        raise ValueError("Unsupported ref")
    if version and not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?", version):
        raise ValueError("Version must look like v1.2.3 or v1.2.3-rc.1")
    if len(version) > 100:
        raise ValueError("Version is too long")
    return names, version, latest


def main():
    names, version, latest = plan(
        os.environ["EVENT_NAME"], os.environ["REF"],
        os.environ.get("BEFORE", ""), os.environ.get("TARGET", ""),
        os.environ.get("VERSION", ""),
    )
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
        print("names=" + json.dumps(names, separators=(",", ":")), file=out)
        print("targets=" + " ".join(names), file=out)
        print("has_targets=" + str(bool(names)).lower(), file=out)
        print("version=" + version, file=out)
        print("latest=" + str(latest).lower(), file=out)


if __name__ == "__main__":
    main()
