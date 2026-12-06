"use strict";

const fs = require("node:fs");
const path = require("node:path");

const projectDirectory = path.resolve(__dirname, "..");
const publicDirectory = path.join(projectDirectory, "public");
const outputDirectory = path.join(projectDirectory, "dist");

fs.rmSync(outputDirectory, { recursive: true, force: true });
fs.cpSync(publicDirectory, outputDirectory, { recursive: true });
fs.writeFileSync(
  path.join(outputDirectory, "js", "config.js"),
  'window.PEPTO_CONFIG = Object.freeze({ storage: "browser" });\n'
);
fs.writeFileSync(path.join(outputDirectory, ".nojekyll"), "");

console.log(`GitHub Pages site built at ${outputDirectory}`);
