#!/usr/bin/env python3
"""Checks the apps listed here and builds the catalog VolkTerm reads.

    catalog.py check [--only ID] [--base REF] [--summary FILE]
    catalog.py build FOLDER

An app is either a folder of apps/ or a file catalog/ID.json naming a commit of another repository. Nothing of an app is ever run.
"""
import argparse
import io
import json
import os
import pathlib
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOME = "volkoffio/volkterm-apps"
RESERVED = ("com.volkoffio.", "io.volkoff.")
MAX_BYTES, MAX_FILES, MAX_ICON = 20 * 1024 * 1024, 2000, 512 * 1024
MAX_ARCHIVE = 100 * 1024 * 1024
ID = re.compile(r"[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+")
VERSION = re.compile(r"\d+\.\d+\.\d+")
PROGRAMS = {".exe", ".dll", ".dylib", ".so", ".node", ".msi", ".dmg", ".pkg", ".jar", ".app"}


class Problem(Exception):
    pass


def git(*args):
    return subprocess.run(["git", "-C", str(ROOT), *args], check=True, capture_output=True, text=True).stdout.strip()


def number(version):
    return tuple(int(part) for part in version.split("."))


def text(value):
    """The English of a text that may be one for each language."""
    return value if isinstance(value, str) else (value or {}).get("en", "")


def plain(value):
    """A stranger's text, for a line of Markdown."""
    return re.sub(r"[`|<>\[\]\r\n]", " ", str(value)).strip()


def reference(name, raw):
    """What catalog/ID.json says, checked."""
    try:
        entry = json.loads(raw)
    except ValueError as error:
        raise Problem(f"catalog/{name}.json is not JSON: {error}")
    if not isinstance(entry, dict) or set(entry) - {"repository", "path", "commit"}:
        raise Problem("the file has repository, path and commit, and nothing else")
    repository, path, commit = entry.get("repository"), entry.get("path"), entry.get("commit")
    if not isinstance(repository, str) or not re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9._-]+", repository) or repository.split("/")[1] in (".", ".."):
        raise Problem("repository is OWNER/NAME on GitHub")
    if repository.lower() == HOME:
        raise Problem("an app of this repository goes into apps/, without a file in catalog/")
    if not isinstance(commit, str) or not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise Problem("commit is the full hash, 40 characters")
    if path is not None and (not isinstance(path, str) or not re.fullmatch(r"[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*", path) or {".", ".."} & set(path.split("/"))):
        raise Problem("path is the app's folder in the repository, such as apps/notes")
    return entry


def download(entry, place):
    """The app's folder and the top of its repository, from GitHub's archive of the commit."""
    url = f"https://codeload.github.com/{entry['repository']}/zip/{entry['commit']}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "volkterm-apps"}), timeout=60) as answer:
            data = answer.read(MAX_ARCHIVE + 1)
    except OSError as error:
        raise Problem(f"{entry['repository']} at that commit cannot be downloaded: {error}")
    if len(data) > MAX_ARCHIVE:
        raise Problem("the repository's archive is over 100 MB")
    return unpack(data, entry.get("path"), place)


def unpack(data, path, place):
    archive = zipfile.ZipFile(io.BytesIO(data))
    top = archive.namelist()[0].split("/")[0]
    prefix = f"{top}/{path}/" if path else f"{top}/"
    size = files = 0
    for info in archive.infolist():
        is_license = info.filename.count("/") == 1 and is_license_name(info.filename.split("/")[1])
        if info.is_dir() or not (info.filename.startswith(prefix) or is_license):
            continue
        parts = info.filename.split("/")
        if ".." in parts or "" in parts or "\\" in info.filename:
            raise Problem(f"a strange file name: {plain(info.filename)}")
        if stat.S_ISLNK(info.external_attr >> 16):
            raise Problem(f"{plain(info.filename)} is a link; an app has files only")
        size, files = size + info.file_size, files + 1
        if size > MAX_BYTES or files > MAX_FILES:
            raise Problem(f"the app is over {MAX_BYTES // 1024 // 1024} MB or {MAX_FILES} files")
        target = place.joinpath(*parts)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(archive.read(info))
    folder = place / top / path if path else place / top
    if not (folder / "app.json").is_file():
        raise Problem(f"there is no app.json in {path or 'the repository'}")
    return folder, place / top


def is_license_name(name):
    return name.lower().split(".")[0] in ("license", "licence", "copying")


def has_license(folder):
    return any(is_license_name(one.name) and one.is_file() for one in folder.iterdir())


def inspect(name, folder, top, tool):
    """The app's manifest, when nothing is wrong with the folder."""
    problems = []
    answer = subprocess.run([tool, "app", "check", str(folder)], capture_output=True, text=True)
    if answer.returncode:
        raise Problem((answer.stdout + answer.stderr).strip())
    manifest = json.loads((folder / "app.json").read_text(encoding="utf-8"))
    if manifest["id"] != name:
        problems.append(f"app.json says {plain(manifest['id'])}, and the entry is {name}")
    if not isinstance(manifest.get("volkterm"), str) or not VERSION.fullmatch(manifest["volkterm"]):
        problems.append('app.json has no "volkterm", the oldest version it was tried in, such as "1.5.42"')
    if not VERSION.fullmatch(manifest["version"]):
        problems.append("version is three numbers, such as 1.0.0")
    for field in ("name", "description"):
        if not text(manifest[field]).strip():
            problems.append(f"{field} has no English")
    if not (folder / "README.md").is_file():
        problems.append("there is no README.md in the app's folder")
    if not has_license(folder) and not has_license(top):
        problems.append("there is no license file in the app's folder or at the top of the repository")
    if (folder / manifest["icon"]).stat().st_size > MAX_ICON:
        problems.append("the icon is over 512 KB")
    size = files = 0
    for one in sorted(folder.rglob("*")):
        inside = one.relative_to(folder)
        if one.is_symlink():
            problems.append(f"{inside} is a link; an app has files only")
        elif "node_modules" in inside.parts:
            problems.append("node_modules is in the app: commit the built page instead")
            break
        elif one.is_file():
            size, files = size + one.stat().st_size, files + 1
            if one.suffix.lower() in PROGRAMS:
                problems.append(f"{inside} is a program; the catalog takes readable code only")
    if size > MAX_BYTES or files > MAX_FILES:
        problems.append(f"the app is over {MAX_BYTES // 1024 // 1024} MB or {MAX_FILES} files")
    if problems:
        raise Problem("\n".join(problems))
    return manifest


def own():
    """The apps kept here: id to folder."""
    found = {}
    for folder in sorted((ROOT / "apps").iterdir()):
        if folder.is_dir():
            name = json.loads((folder / "app.json").read_text(encoding="utf-8")).get("id")
            if name in found:
                raise Problem(f"two folders of apps/ are {name}")
            found[name] = folder
    return found


def references():
    """The apps kept elsewhere: id to file."""
    for one in (ROOT / "catalog").iterdir():
        if one.name != "README.md" and (one.suffix != ".json" or not one.is_file()):
            raise Problem(f"catalog/ holds files named ID.json, and {one.name} is not one")
    return {one.stem: one for one in sorted((ROOT / "catalog").glob("*.json"))}


def load(name, folder, file, tool):
    """(manifest, repository, path, commit, icon) of a listed app."""
    if folder:
        path = folder.relative_to(ROOT).as_posix()
        return inspect(name, folder, ROOT, tool), HOME, path, git("log", "-1", "--format=%H", "--", path), (folder, None)
    if not ID.fullmatch(name):
        raise Problem("the file is named after the app's id, such as com.example.notes.json")
    if name.startswith(RESERVED):
        raise Problem(f"ids that start with {' or '.join(RESERVED)} are VolkoffIO's")
    entry = reference(name, file.read_text(encoding="utf-8"))
    place = pathlib.Path(tempfile.mkdtemp(prefix="volkterm-app-"))
    try:
        folder, top = download(entry, place)
        return inspect(name, folder, top, tool), entry["repository"], entry.get("path"), entry["commit"], (folder, place)
    except BaseException:
        shutil.rmtree(place, ignore_errors=True)
        raise


def before(base, name, folder, file):
    """The entry as `base` has it: (version, reference), or None for a new app."""
    try:
        if folder:
            path = folder.relative_to(ROOT).as_posix()
            return json.loads(git("show", f"{base}:{path}/app.json"))["version"], None
        entry = reference(name, git("show", f"{base}:{file.relative_to(ROOT).as_posix()}"))
    except subprocess.CalledProcessError:
        return None
    place = pathlib.Path(tempfile.mkdtemp(prefix="volkterm-app-"))
    try:
        manifest = download(entry, place)[0] / "app.json"
        return json.loads(manifest.read_text(encoding="utf-8"))["version"], entry
    finally:
        shutil.rmtree(place, ignore_errors=True)


def grown(old, version):
    if number(version) <= number(old):
        raise Problem(f"the app changed and its version is {version}: raise it above {old}")


def summary(manifest, repository, path, commit, old, folder):
    """What the person who reviews reads first."""
    def rows(title, items):
        return [f"- **{title}:** " + ", ".join(f"`{plain(one)}`" for one in items)] if items else []
    permissions = manifest.get("permissions") or {}
    site = f"https://github.com/{repository}"
    where = f"{site}/tree/{commit}" + (f"/{path}" if path else "")
    lines = [f"### {plain(text(manifest['name']))} {manifest['version']}", "", plain(text(manifest["description"])), "",
             f"- **Id:** `{manifest['id']}`, by {plain(manifest['author']['name'])}, needs VolkTerm {manifest['volkterm']}", f"- **Code:** {where}"]
    if old is None:
        lines.append("- **New in the catalog**")
    else:
        lines.append(f"- **Before:** {old[0]}")
        if old[1] and old[1]["repository"] != repository:
            lines.append(f"- ⚠️ **Another repository:** it was `{old[1]['repository']}`")
        elif old[1]:
            lines.append(f"- **What changed:** {site}/compare/{old[1]['commit']}...{commit}")
    lines += rows("May", [key for key, value in permissions.items() if value])
    lines += rows("Sites", permissions.get("network") or [])
    lines += rows("Keys", manifest.get("keys") or {})
    lines += rows("Folders", [f"{key}: {value.get('path', 'chosen by the person')}, {value.get('access', 'read')}" for key, value in (manifest.get("folders") or {}).items()])
    for title, key in (("Programs", "commands"), ("Programs that stay up", "programs")):
        lines += rows(title, [" ".join(line) for value in (manifest.get(key) or {}).values() for line in (value["run"], value.get("windows")) if line])
    lines += rows("Docker", [manifest["services"]["compose"]] if manifest.get("services") else [])
    lines += rows("Opens the site", [manifest["site"]] if manifest.get("site") else [])
    files = sorted(((one.stat().st_size, one.relative_to(folder).as_posix()) for one in folder.rglob("*") if one.is_file()), reverse=True)
    lines += ["", f"<details><summary>{len(files)} files</summary>", ""] + [f"- `{plain(name)}` {size:,}" for size, name in files[:200]] + ["", "</details>", ""]
    return lines


def changed(base, name, folder, file):
    path = (folder or file).relative_to(ROOT).as_posix()
    return bool(git("diff", "--name-only", f"{base}...HEAD", "--", path))


def check(tool, only=None, base=None, out=None):
    folders, files = own(), references()
    failures = 0
    lines = []
    for name in sorted(set(folders) & set(files)):
        failures += 1
        lines += [f"### ❌ {name}", "", "It is in apps/ and in catalog/ at once.", ""]
    names = [one for one in sorted({**folders, **files}) if only in (None, one)]
    if only and not names:
        raise Problem(f"no app {only} here")
    for name in names:
        folder, file = folders.get(name), files.get(name)
        if base and not changed(base, name, folder, file):
            continue
        place = None
        try:
            manifest, repository, path, commit, (where, place) = load(name, folder, file, tool)
            old = before(base, name, folder, file) if base else None
            if old:
                grown(old[0], manifest["version"])
            lines += summary(manifest, repository, path, commit, old, where)
        except Problem as problem:
            failures += 1
            lines += [f"### ❌ {plain(name)}", "", "```", str(problem).replace("```", "'''"), "```", ""]
        finally:
            if place:
                shutil.rmtree(place, ignore_errors=True)
    report = "\n".join(lines) if lines else "No app changed.\n"
    print(report)
    if out:
        with open(out, "a", encoding="utf-8") as summary_file:
            summary_file.write(report + "\n")
    return failures


def build(tool, target):
    """catalog.json, the icons, and a page that shows them."""
    folders, files = own(), references()
    (target / "icons").mkdir(parents=True, exist_ok=True)
    apps, rows = [], []
    for name in sorted({**folders, **files}):
        manifest, repository, path, commit, (folder, place) = load(name, folders.get(name), files.get(name), tool)
        try:
            shutil.copyfile(folder / manifest["icon"], target / "icons" / f"{name}.png")
        finally:
            if place:
                shutil.rmtree(place, ignore_errors=True)
        entry = {"id": name, "name": manifest["name"], "description": manifest["description"], "author": manifest["author"],
                 "version": manifest["version"], "volkterm": manifest["volkterm"], "repository": repository, "path": path, "commit": commit}
        apps.append({key: value for key, value in entry.items() if value is not None})
        code = f"https://github.com/{repository}/tree/{commit}" + (f"/{path}" if path else "")
        rows += [f'## <img src="icons/{name}.png" width="32" height="32" alt=""> {plain(text(manifest["name"]))}', "", plain(text(manifest["description"])), "",
                 f"Version {manifest['version']} by {plain(manifest['author']['name'])}, for VolkTerm {manifest['volkterm']} or later. [Code]({code})", "",
                 "```sh", f"volktermctl app install {name}", "```", ""]
    (target / "catalog.json").write_text(json.dumps({"apps": apps}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    head = ["# The catalog", "", f"Built from [the main branch](https://github.com/{HOME}): change it there. The commands need VolkTerm 1.5.43 or later.", ""]
    (target / "README.md").write_text("\n".join(head + rows), encoding="utf-8")
    print(f"{len(apps)} apps")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    one = commands.add_parser("check")
    one.add_argument("--only")
    one.add_argument("--base")
    one.add_argument("--summary")
    commands.add_parser("build").add_argument("folder", type=pathlib.Path)
    given = parser.parse_args()
    tool = os.environ.get("VOLKTERMCTL") or shutil.which("volktermctl")
    if not tool:
        sys.exit("volktermctl is not on the PATH; set VOLKTERMCTL to its place")
    try:
        if given.command == "build":
            build(tool, given.folder)
        elif check(tool, given.only, given.base, given.summary):
            sys.exit(1)
    except Problem as problem:
        sys.exit(str(problem))


if __name__ == "__main__":
    main()
