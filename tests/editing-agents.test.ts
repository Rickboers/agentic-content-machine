import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EDITING_AGENTS_MD } from "../lib/editing-agents.ts";

test("the starter AGENTS.md in the app matches templates/editing-folder/AGENTS.md", () => {
  assert.equal(EDITING_AGENTS_MD, readFileSync(new URL("../templates/editing-folder/AGENTS.md", import.meta.url), "utf8"));
});
