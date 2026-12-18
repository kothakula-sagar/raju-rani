import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { CharacterArt } from "./src/characters";
import type { RoleId } from "@rrm/engine";
const roles: RoleId[] = ["raju","rani","mantri","senapathi","vidushakudu","police","donga"];
for (const role of roles) {
  const svg = renderToStaticMarkup(<CharacterArt role={role} size={320} />);
  await sharp(Buffer.from(svg)).png().toFile(`../../assets/roles/${role}.png`);
}
