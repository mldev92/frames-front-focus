"""Проверяет полный цикл архивации и защиты выпуска на временном сайте."""
import hashlib
import json
import os
import subprocess
import sys
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def run(*args, ok=True):
    result = subprocess.run(args, capture_output=True, text=True)
    if (result.returncode == 0) != ok:
        raise AssertionError((args, result.stdout, result.stderr))
    return result.stdout


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class Retention(unittest.TestCase):
    def test_archive_checksums(self):
        with tempfile.TemporaryDirectory() as workspace:
            work = Path(workspace)
            sha = "a" * 40
            release, manifest = self.release(work / sha, sha)
            archive = work / "release.tgz"
            with tarfile.open(archive, "w:gz") as tar:
                tar.add(release, arcname=".")
            verify = [sys.executable, ROOT / "scripts/verify-retention-archive.py", archive, sha]
            run(*verify, manifest)
            run(*verify, "0" * 64, ok=False)

    @unittest.skipUnless(os.name == "posix", "Runner downloads with POSIX tools")
    def test_download_waits_for_the_new_artifact(self):
        with tempfile.TemporaryDirectory() as workspace:
            work = Path(workspace)
            stored = work / "stored.zip"
            with zipfile.ZipFile(stored, "w") as archive:
                archive.writestr("release.json", "Stored copy")
            tools = work / "tools"
            tools.mkdir()
            # Вместо GitHub: первые MISSES запросов отвечают «артефакт не найден».
            fake_curl = tools / "curl"
            fake_curl.write_text(
                f"#!{sys.executable}\n"
                "import os, shutil, sys\n"
                "calls = open(os.environ['CALLS'], 'a+')\n"
                "calls.write(sys.argv[-1] + '\\n')\n"
                "calls.seek(0)\n"
                "if len(calls.readlines()) <= int(os.environ['MISSES']):\n"
                "    sys.exit(22)\n"
                "shutil.copy(os.environ['STORED'], sys.argv[sys.argv.index('--output') + 1])\n"
            )
            fake_sleep = tools / "sleep"
            fake_sleep.write_text("#!/bin/sh\n")
            fake_curl.chmod(0o755)
            fake_sleep.chmod(0o755)

            def download(name, misses, expected):
                env = dict(
                    os.environ, PATH=f"{tools}{os.pathsep}{os.environ['PATH']}",
                    GH_TOKEN="token", GITHUB_API_URL="https://api.invalid",
                    GITHUB_REPOSITORY="owner/repo", STORED=str(stored),
                    CALLS=str(work / f"{name}.calls"), MISSES=str(misses),
                )
                result = subprocess.run(
                    ["bash", ROOT / "scripts/download-retention-artifact.sh", "123", expected, work / name],
                    capture_output=True, text=True, env=env,
                )
                return result, (work / f"{name}.calls").read_text().splitlines()

            result, calls = download("late", 2, digest(stored))
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual((work / "late/release.json").read_text(), "Stored copy")
            self.assertEqual(calls, ["https://api.invalid/repos/owner/repo/actions/artifacts/123/zip"] * 3)
            # Без проверенной копии выпуски не удаляются: шаг обязан упасть.
            for name, misses, expected in (("absent", 99, digest(stored)), ("changed", 0, "0" * 64)):
                result, calls = download(name, misses, expected)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(len(calls), 6)
                self.assertFalse((work / name).exists())

    def release(self, path, sha):
        path.mkdir()
        (path / ".release-sha").write_text(sha)
        (path / "index.html").write_text("Shared public content")
        checks = {p.name: digest(p) for p in path.iterdir()}
        manifest = path / "release-manifest.json"
        manifest.write_text(json.dumps({"frontendSha": sha, "files": checks}))
        return path, digest(manifest)

    @unittest.skipUnless(os.name == "posix", "Production uses POSIX release pointers")
    def test_prune_and_interrupted_cleanup(self):
        with tempfile.TemporaryDirectory() as workspace:
            root = Path(workspace) / "public_html"
            base = root / "o100_frontend_releases"
            state = root.parent / ".o100-deploy"
            base.mkdir(parents=True)
            (state / "transactions").mkdir(parents=True)
            (state / "lock").touch()
            live, previous, older, interrupted = [ch * 40 for ch in "abcd"]
            manifests = {}
            for sha in (live, previous, older, interrupted):
                _, manifests[sha] = self.release(base / sha, sha)
                tx = state / "transactions" / f"20261122-{sha}"
                tx.mkdir()
                (tx / "status").write_text("deployed")
            tx = state / "transactions" / f"20261122-{live}"
            (state / "active-transaction").write_text(str(tx))
            (tx / "previous").write_text(str(base / previous))
            (root / "o100_frontend_current").symlink_to(base / live)
            cli = ["php", ROOT / "deploy/retain-release.php", root]
            self.assertEqual(set(json.loads(run(*cli, "list"))["older"]), {older, interrupted})
            for sha in (live, previous):
                run(*cli, "prune", live, sha, manifests[sha], ok=False)
            run(*cli, "prune", older, older, manifests[older], ok=False)
            unexpected = base / older / "extra"
            unexpected.touch()
            run(*cli, "prune", live, older, manifests[older], ok=False)
            unexpected.unlink()
            run(*cli, "prune", live, older, manifests[older])
            self.assertFalse((base / older).exists())

            receipt = state / f"retention-{interrupted}.json"
            receipt.write_bytes((base / interrupted / "release-manifest.json").read_bytes())
            detached = base / f".pruning-{interrupted}-{manifests[interrupted]}"
            (base / interrupted).rename(detached)
            (detached / ".release-sha").unlink()
            self.assertIn(interrupted, json.loads(run(*cli, "list"))["pending"])
            changed = detached / "index.html"
            original = changed.read_bytes()
            changed.write_text("Changed")
            run(*cli, "finish", live, interrupted, manifests[interrupted], ok=False)
            changed.write_bytes(original)
            run(*cli, "finish", live, interrupted, manifests[interrupted])
            self.assertFalse(detached.exists())
            self.assertEqual({p.name for p in base.iterdir()}, {live, previous})


if __name__ == "__main__":
    unittest.main()
