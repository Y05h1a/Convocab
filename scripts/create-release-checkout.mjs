import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const name = "Y05h1a";
const email = "196123124+Y05h1a@users.noreply.github.com";
const expected = `${name} <${email}>`;
const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();

function verify(checkout) {
  for (const kind of ["AUTHOR", "COMMITTER"]) {
    const identity = git(checkout, "var", `GIT_${kind}_IDENT`);
    if (!identity.startsWith(`${expected} `))
      throw new Error(`Release ${kind.toLowerCase()} must be ${expected}. Check repository config and GIT_${kind}_NAME/EMAIL overrides.`);
  }
  console.log(`Verified release author and committer: ${expected}`);
}

try {
  const [target, ref = "HEAD"] = process.argv.slice(2);
  if (target === "--verify") {
    verify(path.resolve(process.argv[3] || source));
  } else {
    if (!target) throw new Error("Usage: node scripts/create-release-checkout.mjs tmp/release-name [ref]\n       node scripts/create-release-checkout.mjs --verify [checkout]");
    const destination = path.resolve(source, target);
    const relative = path.relative(path.join(source, "tmp"), destination);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative))
      throw new Error("Release checkouts must be created inside this repository's tmp directory.");
    if (existsSync(destination)) throw new Error("Destination already exists; choose a new release directory.");
    const commit = git(source, "rev-parse", "--verify", `${ref}^{commit}`);
    const remote = git(source, "remote", "get-url", "origin");
    git(source, "clone", "--no-hardlinks", "--no-checkout", "--", source, destination);
    git(destination, "config", "--local", "user.name", name);
    git(destination, "config", "--local", "user.email", email);
    git(destination, "config", "--local", "user.useConfigOnly", "true");
    git(destination, "remote", "set-url", "origin", remote);
    git(destination, "checkout", "--detach", commit);
    verify(destination);
    console.log(`Release checkout ready: ${destination}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

