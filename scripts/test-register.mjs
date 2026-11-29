import { register } from "node:module";
import { pathToFileURL } from "node:url";

const loaderCode = `
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import path from "node:path";

const rootDir = ${JSON.stringify(process.cwd())};

export async function resolve(specifier, context, nextResolve) {
  let target = specifier;
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    const fullTs = path.join(rootDir, rel + ".ts");
    const fullTsx = path.join(rootDir, rel + ".tsx");
    const fullIdx = path.join(rootDir, rel, "index.ts");
    if (existsSync(fullTs)) target = pathToFileURL(fullTs).href;
    else if (existsSync(fullTsx)) target = pathToFileURL(fullTsx).href;
    else if (existsSync(fullIdx)) target = pathToFileURL(fullIdx).href;
    else target = pathToFileURL(path.join(rootDir, rel)).href;
  } else if (specifier.startsWith(".") && context.parentURL) {
    const parentDir = path.dirname(new URL(context.parentURL).pathname.replace(/^\\/([A-Za-z]:)/, "$1"));
    const abs = path.resolve(parentDir, specifier);
    if (!existsSync(abs) && existsSync(abs + ".ts")) {
      target = pathToFileURL(abs + ".ts").href;
    }
  }
  return nextResolve(target, context);
}
`;

register(`data:text/javascript;base64,${Buffer.from(loaderCode).toString("base64")}`, pathToFileURL("./"));
