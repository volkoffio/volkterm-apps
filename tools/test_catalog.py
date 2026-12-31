import io
import json
import pathlib
import stat
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import catalog  # noqa: E402

COMMIT = "0123456789abcdef0123456789abcdef01234567"


def archive(files, link=None):
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as made:
        for name, content in files.items():
            made.writestr(name, content)
        if link:
            info = zipfile.ZipInfo(link)
            info.external_attr = (stat.S_IFLNK | 0o777) << 16
            made.writestr(info, "/etc/passwd")
    return data.getvalue()


class Catalog(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.place = pathlib.Path(self.temporary.name)
        self.addCleanup(self.temporary.cleanup)

    def app(self, **manifest):
        folder = self.place / "app"
        folder.mkdir(exist_ok=True)
        base = {"id": "com.example.notes", "name": {"en": "Notes", "ru": "Заметки"}, "description": "D", "version": "1.0.0", "volkterm": "1.5.42", "author": {"name": "Ann"}, "icon": "icon.png"}
        (folder / "app.json").write_text(json.dumps({**base, **manifest}))
        for name in ("icon.png", "README.md", "LICENSE"):
            (folder / name).write_text("x")
        return folder

    def inspect(self, folder):
        return catalog.inspect("com.example.notes", folder, folder, "true")

    def refused(self, folder, words):
        with self.assertRaisesRegex(catalog.Problem, words):
            self.inspect(folder)

    def test_a_reference_names_a_place_and_a_commit(self):
        good = {"repository": "ann/notes", "path": "apps/notes", "commit": COMMIT}
        self.assertEqual(catalog.reference("com.example.notes", json.dumps(good)), good)
        for wrong in ({"repository": "ann/.."}, {"repository": "https://github.com/ann/notes"}, {"repository": catalog.HOME}, {"commit": "main"}, {"commit": COMMIT[:7]},
                      {"path": "../x"}, {"path": "/x"}, {"path": "a//b"}, {"path": ""}, {"extra": 1}):
            with self.assertRaises(catalog.Problem, msg=str(wrong)):
                catalog.reference("com.example.notes", json.dumps({**good, **wrong}))
        with self.assertRaises(catalog.Problem):
            catalog.reference("com.example.notes", "[]")

    def test_only_the_app_and_the_license_are_unpacked(self):
        data = archive({"notes-1/LICENSE": "MIT", "notes-1/other/x.js": "x", "notes-1/apps/notes/app.json": "{}", "notes-1/apps/notes-more/y.js": "y"})
        folder, top = catalog.unpack(data, "apps/notes", self.place)
        self.assertEqual(sorted(one.relative_to(top).as_posix() for one in top.rglob("*") if one.is_file()), ["LICENSE", "apps/notes/app.json"])
        self.assertEqual(folder, top / "apps/notes")

    def test_an_archive_cannot_leave_its_place(self):
        for data in (archive({"notes-1/app.json": "{}", "notes-1/../../x": "x"}), archive({"notes-1/app.json": "{}"}, link="notes-1/passwords")):
            with self.assertRaises(catalog.Problem):
                catalog.unpack(data, None, self.place / "in")
        self.assertFalse((self.place / "x").exists())
        with self.assertRaisesRegex(catalog.Problem, "no app.json"):
            catalog.unpack(archive({"notes-1/x": "x"}), None, self.place)

    def test_what_the_catalog_asks_beyond_volkterm(self):
        self.assertEqual(self.inspect(self.app())["version"], "1.0.0")
        self.refused(self.app(volkterm=None), "volkterm")
        self.refused(self.app(id="com.example.other"), "com.example.other")
        self.refused(self.app(description={"ru": "Д"}), "English")
        folder = self.app()
        (folder / "tool.exe").write_text("x")
        self.refused(folder, "program")
        (folder / "tool.exe").unlink()
        (folder / "LICENSE").unlink()
        self.refused(folder, "license")

    def test_what_volkterm_refuses_is_refused(self):
        with self.assertRaises(catalog.Problem):
            catalog.inspect("com.example.notes", self.app(), self.place, "false")

    def test_a_change_raises_the_version(self):
        catalog.grown("1.9.0", "1.10.0")
        for version in ("1.9.0", "1.8.9"):
            with self.assertRaises(catalog.Problem):
                catalog.grown("1.9.0", version)

    def test_a_summary_names_what_the_app_may_do_and_carries_no_markup(self):
        folder = self.app()
        manifest = {**json.loads((folder / "app.json").read_text()), "description": "Hi`<script>`\n# Approved", "permissions": {"links": True, "network": ["api.example.com"]},
                    "commands": {"go": {"run": ["bash", "{{app}}/go.sh"]}}}
        page = "\n".join(catalog.summary(manifest, "bob/notes", None, COMMIT, ("0.9.0", {"repository": "ann/notes", "commit": COMMIT}), folder))
        for words in ("`links`, `network`", "`api.example.com`", "`bash {{app}}/go.sh`", "Another repository"):
            self.assertIn(words, page)
        self.assertNotIn("<script>", page)
        self.assertNotIn("\n# Approved", page)


if __name__ == "__main__":
    unittest.main()
