import { execFileSync } from "node:child_process";
import { copyFileSync } from "node:fs";
execFileSync(
  "cargo",
  [
    "build",
    "--manifest-path",
    "engine/Cargo.toml",
    "--locked",
    "--release",
    "--target",
    "wasm32-unknown-unknown",
  ],
  { stdio: "inherit" },
);
copyFileSync(
  "engine/target/wasm32-unknown-unknown/release/axioryn_numerics.wasm",
  "src/engine/numerics.wasm",
);
console.log(
  "Updated src/engine/numerics.wasm; run npm test to verify numerical parity.",
);
