import { readFileSync, writeFileSync } from "fs";

let configStr = readFileSync("eslint.config.mjs", "utf8");
configStr = configStr.replace('".next/**",', '".next/**",\n    ".cache/**",');
writeFileSync("eslint.config.mjs", configStr);
