#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Thin, zero-coupling kit sync: copy pinned ElderIchor files into the Studio vendor folder
// and write hashes. The tool never imports game code, and vendored files are never edited.
//
//   node tools/kit-sync/sync.mjs              fetch the pin from GitHub and write the vendor copy
//   node tools/kit-sync/sync.mjs --check      fail if a vendored file is missing or its hash drifted
//   node tools/kit-sync/sync.mjs --from DIR   copy from a local ElderIchor checkout at the pinned commit
//   node tools/kit-sync/sync.mjs --hash-only  rewrite the lock from files already in the vendor folder

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PIN_PATH = join(ROOT, "tools/kit-sync/elderichor.pin.json");
const LOCK_NAME = "KIT_SYNC.lock.json";

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

function loadPin() {
  return JSON.parse(readFileSync(PIN_PATH, "utf8"));
}

function vendorRoot(pin) {
  return join(ROOT, pin.vendor_root);
}

function listedFiles(pin) {
  const out = [];
  for (const pack of pin.packages) {
    for (const file of pack.files) {
      out.push({
        id: pack.id,
        source: `${pack.source_path}/${file}`.replace(/\\/g, "/"),
        dest: `${pack.id}/${file}`.replace(/\\/g, "/"),
      });
    }
  }
  return out;
}

function readLocal(fromDir, commit, sourcePath) {
  const head = spawnSync("git", ["-C", fromDir, "rev-parse", "HEAD"], { encoding: "utf8" });
  if (head.status !== 0) throw new Error(`not a git checkout: ${fromDir}`);
  const got = head.stdout.trim();
  if (got !== commit && !got.startsWith(commit) && !commit.startsWith(got)) {
    throw new Error(`local checkout is ${got}, pin is ${commit}`);
  }
  return readFileSync(join(fromDir, sourcePath));
}

function readGithub(repo, commit, sourcePath) {
  const gh = spawnSync(
    "gh",
    ["api", "-H", "Accept: application/vnd.github.raw", `repos/${repo}/contents/${sourcePath}?ref=${commit}`],
    { encoding: "buffer", maxBuffer: 20 * 1024 * 1024 },
  );
  if (gh.status !== 0) {
    const err = gh.stderr?.toString("utf8") || "gh api failed";
    throw new Error(`fetch ${sourcePath}@${commit}: ${err}`);
  }
  return gh.stdout;
}

function writeLock(pin, files) {
  const lock = {
    schema: pin.schema,
    source_repo: pin.source_repo,
    source_commit: pin.source_commit,
    vendor_root: pin.vendor_root,
    files,
  };
  writeFileSync(join(vendorRoot(pin), LOCK_NAME), JSON.stringify(lock, null, 2) + "\n");
  return lock;
}

function writeVendor(pin, reader) {
  const root = vendorRoot(pin);
  mkdirSync(root, { recursive: true });
  const files = {};
  for (const item of listedFiles(pin)) {
    const bytes = reader(item.source);
    const dest = join(root, item.dest);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, bytes);
    files[item.dest] = sha256(bytes);
  }
  return writeLock(pin, files);
}

function hashExisting(pin) {
  const root = vendorRoot(pin);
  const files = {};
  for (const item of listedFiles(pin)) {
    const dest = join(root, item.dest);
    if (!existsSync(dest)) throw new Error(`missing vendored file ${item.dest}`);
    files[item.dest] = sha256(readFileSync(dest));
  }
  return writeLock(pin, files);
}


export function checkVendor(pin = loadPin()) {
  const root = vendorRoot(pin);
  const lockPath = join(root, LOCK_NAME);
  const problems = [];
  if (!existsSync(lockPath)) {
    problems.push(`missing ${pin.vendor_root}/${LOCK_NAME}`);
    return problems;
  }
  const lock = JSON.parse(readFileSync(lockPath, "utf8"));
  if (lock.source_commit !== pin.source_commit) {
    problems.push(`lock commit ${lock.source_commit} != pin ${pin.source_commit}`);
  }
  for (const item of listedFiles(pin)) {
    const dest = join(root, item.dest);
    if (!existsSync(dest)) {
      problems.push(`missing ${item.dest}`);
      continue;
    }
    const hash = sha256(readFileSync(dest));
    const expected = lock.files?.[item.dest];
    if (!expected) problems.push(`lock has no hash for ${item.dest}`);
    else if (hash !== expected) problems.push(`hash drift ${item.dest}`);
  }
  return problems;
}

function main(argv) {
  const pin = loadPin();
  if (argv.includes("--check")) {
    const problems = checkVendor(pin);
    if (problems.length) {
      for (const p of problems) console.error(p);
      process.exit(1);
    }
    console.log(`kit-sync ok ${pin.source_commit.slice(0, 8)} ${listedFiles(pin).length} files`);
    return;
  }
  if (argv.includes("--hash-only")) {
    const lock = hashExisting(pin);
    console.log(`hashed ${Object.keys(lock.files).length} vendored files at ${pin.source_commit.slice(0, 8)}`);
    return;
  }
  const fromIdx = argv.indexOf("--from");
  const fromDir = fromIdx >= 0 ? argv[fromIdx + 1] : null;
  const reader = fromDir
    ? (source) => readLocal(fromDir, pin.source_commit, source)
    : (source) => readGithub(pin.source_repo, pin.source_commit, source);
  const lock = writeVendor(pin, reader);
  console.log(`vendored ${Object.keys(lock.files).length} files from ${pin.source_repo}@${pin.source_commit.slice(0, 8)}`);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) main(process.argv.slice(2));
