"""Make a checked, self-contained Toybox checkpoint from a clean Git checkout.

Run from toybox/ after the numbered build and before starting the next one.
Example (replace the paths with your output directory and sample files):
  python dev/build/checkpoint.py 40 ../Build40 --share ../post.level.toybox

Only tracked project files are archived. Downloads, local profiles, dependency
trees and local test helpers are kept out. Python 3.11+, Git and Node required.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED, ZipInfo


def check(condition, detail):
    if not condition:
        raise RuntimeError(detail)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def git(*args):
    return subprocess.check_output(["git", *args])


def snapshot():
    check(not git("status", "--porcelain", "--untracked-files=no"),
          "Commit or isolate tracked changes before making a release.")
    commit = git("rev-parse", "--verify", "HEAD").decode().strip()
    check(not git("rev-parse", "--show-prefix").strip(), "Run in the root of the source checkout.")
    files = {}
    normal = set()
    for entry in git("ls-files", "-s", "-z").split(b"\0"):
        if not entry:
            continue
        meta, name = entry.decode().split("\t", 1)
        mode = meta.split()[0]
        path = Path(name)
        check(mode in ("100644", "100755") and not path.is_symlink()
              and path.resolve().is_relative_to(Path.cwd()), "Unexpected object " + name)
        check("node_modules" not in path.parts and name.casefold() not in normal,
              "Dependency or duplicate path " + name)
        normal.add(name.casefold())
        files["toybox/" + name] = (path, digest(path), int(mode, 8))
    for req in ("AGENTS.md", "docs/CODEX-HANDOFF.md", "docs/Toybox-Roadmap.md",
                "docs/Toybox-Update.md", "package-lock.json", "index.html", "src/App.js"):
        check("toybox/" + req in files, "Missing " + req)
    return commit, files


def archive(dest, files):
    with ZipFile(dest, "x", allowZip64=True) as package:
        for name, (path, expected, mode) in files.items():
            entry = ZipInfo(name)
            entry.external_attr = mode << 16
            method = ZIP_STORED if path.suffix.lower() in (".webp", ".png", ".jpg", ".zip", ".mp3", ".ogg") else ZIP_DEFLATED
            data = path.read_bytes()
            check(sha(data) == expected, "File changed during packaging " + name)
            package.writestr(entry, data, compress_type=method)
    with ZipFile(dest) as package:
        check(package.namelist() == list(files), "Archive inventory mismatch")
        for name, (_, expected, _) in files.items():
            check(sha(package.read(name)) == expected, "Archive data mismatch " + name)
    print(f"{dest.name}   {len(files)} files   {dest.stat().st_size:,} bytes (verified)")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("build", type=int)
    parser.add_argument("output", type=Path)
    parser.add_argument("--dist")
    parser.add_argument("--html", type=Path, default=Path("../Toybox-Builder.html"))
    parser.add_argument("--share", type=Path, action="append", default=[])
    parser.add_argument("--intro", type=Path, help="Short UTF-8 play notes to append to the readme")
    args = parser.parse_args()
    out = args.output.resolve()
    check(not out.exists() and not out.is_relative_to(Path.cwd()), "Choose a new folder outside the source.")
    commit, src = snapshot()
    prefix = "Toybox-Build" + str(args.build)
    dist = Path(args.dist or f"dist{args.build}")
    check((dist / "assets/app.js").is_file(), "Missing game bundle")
    out.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as stage:
        root = Path(stage)
        standalone = root / "Toybox-Builder.html"
        subprocess.run(["node", "dev/build/offline.mjs", str(dist), str(standalone)], check=True)
        check(digest(standalone) == digest(args.html), "The tested HTML and the offline bundle differ.")
        extra = []
        for share in args.share:
            check(share.name.endswith(".toybox") and share.stat().st_size, "Expected an exported .toybox project")
            check(share.name.casefold() not in {n.casefold() for n in extra}, "Repeated export " + share.name)
            extra.append(share.name)
            shutil.copyfile(share, root / share.name)
        notes = f"""Toybox Builder · Build {args.build}

Open Toybox-Builder.html in a recent desktop browser with WebGL 2 enabled.
Keep a copy of your exported games and levels before moving between files,
browsers or profiles. Browsers may keep different saves for each local path.
"""
        if extra:
            notes += "\nUse Import to open a sample in the game.\n\n" + "".join("  " + name + "\n" for name in extra)
        if args.intro:
            notes += "\n" + args.intro.read_text(encoding="utf-8").strip() + "\n"
        notes += f"""
The full and source downloads include the matching toybox project, editing tools and history.
See toybox/docs/Toybox-Update.md for the changes and
toybox/docs/qa/release/build{args.build}/ for evidence and limitations.
Source revision {commit}
"""
        (root / "Readme.txt").write_text(notes, encoding="utf-8")
        play = {p.name: (p, digest(p), 0o100644) for p in sorted(root.iterdir())}
        manifest = {"build": args.build, "commit": commit, "source_files": len(src),
                    "node": subprocess.check_output(["node", "--version"], text=True).strip(),
                    "files": {name: checksum for name, (_, checksum, _) in play.items()},
                    "chunks": {p.name: digest(p) for p in sorted((dist / "assets").glob("*.js"))}}
        # A smaller play package is useful on systems with attachment limits.
        # Leave the complete and source archives intact.
        archive(root / (prefix + "-play.zip"), play)
        archive(root / (prefix + "-source.zip"), src)
        archive(root / (prefix + ".zip"), {**play, **src})
        for entry in root.glob("*.zip"):
            manifest["files"][entry.name] = digest(entry)
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        check(not git("status", "--porcelain", "--untracked-files=no") and
              git("rev-parse", "--verify", "HEAD").decode().strip() == commit,
              "Checkout changed during packaging.")
        root.rename(out)
    print(out)


if __name__ == "__main__":
    main()
