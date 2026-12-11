import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCore } from "../../src/core/engine.js";
import { createKidScreen } from "../../src/kid-screen/screen.js";
import { createParentScreen } from "../../src/parent-screen/screen.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TESTS_DIR = path.resolve(__dirname, "../../tests");

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function getPointer(obj, pointer) {
  if (!pointer || pointer === "") return obj;
  const parts = pointer
    .replace(/^\//, "")
    .split("/")
    .map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
  let cur = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = Array.isArray(cur) ? cur[Number(part)] : cur[part];
  }
  return cur;
}

function resolveStepRefs(value, stepOutputs) {
  if (Array.isArray(value)) {
    return value.map((v) => resolveStepRefs(v, stepOutputs));
  }
  if (value && typeof value === "object") {
    if (typeof value.$step === "string") {
      const [stepId, ptr] = value.$step.split("#");
      assert.ok(stepId in stepOutputs, `Missing referenced step "${stepId}"`);
      return clone(getPointer(stepOutputs[stepId], ptr || ""));
    }
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = resolveStepRefs(v, stepOutputs);
    }
    return out;
  }
  return value;
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function findElement(html, selector) {
  // Supports tag#id or tag[attr='val']
  const idMatch = /^([a-zA-Z0-9]+)#([a-zA-Z0-9_-]+)$/.exec(selector);
  if (idMatch) {
    const [, tag, id] = idMatch;
    const openRe = new RegExp(`<${tag}\\b([^>]*\\bid="${id}"[^>]*)>`, "i");
    const m = openRe.exec(html);
    if (!m) return null;
    const startIdx = m.index + m[0].length;
    const attrs = m[1];
    // Find matching closing tag handling nested tags of same type
    const tagRe = new RegExp(`<(\\/?)${tag}\\b[^>]*>`, "gi");
    tagRe.lastIndex = startIdx;
    let depth = 1;
    let closeIdx = -1;
    let next;
    while ((next = tagRe.exec(html)) !== null) {
      if (next[1] === "/") {
        depth -= 1;
        if (depth === 0) {
          closeIdx = next.index;
          break;
        }
      } else if (!next[0].endsWith("/>")) {
        depth += 1;
      }
    }
    const inner = closeIdx === -1 ? "" : html.slice(startIdx, closeIdx);
    const text = decodeHtmlEntities(inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    return { attrs, inner, text };
  }

  const attrMatch = /^([a-zA-Z0-9]+)\[([a-zA-Z0-9_-]+)='([^']+)'\]$/.exec(selector);
  if (attrMatch) {
    const [, tag, attr, val] = attrMatch;
    const re = new RegExp(`<${tag}\\b([^>]*\\b${attr}="${val}"[^>]*)>`, "i");
    const m = re.exec(html);
    if (!m) return null;
    return { attrs: m[1], inner: "", text: "" };
  }

  throw new Error(`Unsupported selector in scenario runner: ${selector}`);
}

function getAttr(attrs, attrName) {
  const re = new RegExp(`\\b${attrName}="([^"]*)"`, "i");
  const m = re.exec(attrs);
  return m ? decodeHtmlEntities(m[1]) : null;
}

function evalIntExpr(expr, resultObj) {
  if (typeof expr.integer === "string") {
    return Number(expr.integer);
  }
  if (typeof expr.field === "string") {
    const v = getPointer(resultObj, expr.field);
    assert.equal(typeof v, "number", `integer_relation field ${expr.field} must be number`);
    return v;
  }
  if (Array.isArray(expr.sum)) {
    return expr.sum.reduce((acc, item) => acc + evalIntExpr(item, resultObj), 0);
  }
  if (Array.isArray(expr.product)) {
    return expr.product.reduce((acc, item) => acc * evalIntExpr(item, resultObj), 1);
  }
  throw new Error(`Unsupported integer_relation expr: ${JSON.stringify(expr)}`);
}

function createSimulatedPort(world) {
  const stepCalls = {
    "storage.load_world": 0,
    "storage.save_world": 0,
    "storage.read_config": 0,
    "storage.write_config": 0,
  };

  const port = {
    load_world({ key }) {
      stepCalls["storage.load_world"] += 1;
      return { value: key in world.kv ? clone(world.kv[key]) : null };
    },
    save_world({ key, value }) {
      stepCalls["storage.save_world"] += 1;
      world.kv[key] = clone(value);
      return { value: clone(value) };
    },
    read_config({ key }) {
      stepCalls["storage.read_config"] += 1;
      return { value: key in world.kv ? clone(world.kv[key]) : null };
    },
    write_config({ key, value }) {
      stepCalls["storage.write_config"] += 1;
      world.kv[key] = clone(value);
      return { value: clone(value) };
    },
    resetStepCalls() {
      for (const k of Object.keys(stepCalls)) stepCalls[k] = 0;
    },
    getStepCalls() {
      return { ...stepCalls };
    },
  };
  return port;
}

function runCheck(check, { resultObj, errorCode, world, calls }, contextLabel) {
  const target = check[0];

  if (target === "html_exists") {
    const el = findElement(resultObj.html, check[1]);
    assert.ok(el, `${contextLabel}: expected ${check[1]} to exist in HTML`);
    return;
  }

  if (target === "html_text") {
    const [, selector, op, expected] = check;
    const el = findElement(resultObj.html, selector);
    assert.ok(el, `${contextLabel}: expected ${selector} to exist for html_text`);
    if (op === "=") {
      assert.equal(el.text, expected, `${contextLabel}: ${selector} text mismatch`);
    } else if (op === "contains") {
      assert.ok(
        el.text.includes(expected),
        `${contextLabel}: expected "${el.text}" to contain "${expected}"`
      );
    } else {
      throw new Error(`Unsupported html_text op: ${op}`);
    }
    return;
  }

  if (target === "html_attr") {
    const [, selector, attrName, op, expected] = check;
    const el = findElement(resultObj.html, selector);
    assert.ok(el, `${contextLabel}: expected ${selector} to exist for html_attr`);
    const actual = getAttr(el.attrs, attrName);
    assert.equal(op, "=");
    assert.equal(actual, expected, `${contextLabel}: ${selector}[${attrName}] mismatch`);
    return;
  }

  if (target === "error") {
    const [, op, expected] = check;
    assert.equal(op, "=");
    assert.equal(errorCode, expected, `${contextLabel}: error code mismatch`);
    return;
  }

  if (target === "calls") {
    const [, opName, op, expected] = check;
    assert.equal(op, "=");
    assert.equal(calls[opName], expected, `${contextLabel}: call count for ${opName}`);
    return;
  }

  if (target === "result" || target === "world") {
    const [, ptr, op, expected] = check;
    const base = target === "result" ? resultObj : world;
    if (op === "integer_relation") {
      const left = evalIntExpr(expected.left, base);
      const right = evalIntExpr(expected.right, base);
      if (expected.compare === "eq") {
        assert.equal(left, right, `${contextLabel}: integer_relation eq failed (${left} != ${right})`);
      } else if (expected.compare === "le") {
        assert.ok(left <= right, `${contextLabel}: integer_relation le failed`);
      } else if (expected.compare === "ge") {
        assert.ok(left >= right, `${contextLabel}: integer_relation ge failed`);
      }
      return;
    }

    const actual = getPointer(base, ptr);
    if (op === "=") {
      assert.deepEqual(actual, expected, `${contextLabel}: ${target}${ptr} mismatch`);
    } else if (op === "count") {
      assert.ok(Array.isArray(actual), `${contextLabel}: ${target}${ptr} is not an array`);
      assert.equal(actual.length, expected, `${contextLabel}: ${target}${ptr} length mismatch`);
    } else if (op === "exists") {
      assert.ok(
        actual !== undefined && actual !== null && actual !== "",
        `${contextLabel}: expected ${target}${ptr} to exist (got ${JSON.stringify(actual)})`
      );
    } else if (op === "not_contains") {
      assert.equal(typeof actual, "string");
      assert.ok(
        !actual.includes(expected),
        `${contextLabel}: expected ${target}${ptr} NOT to contain "${expected}"`
      );
    } else {
      throw new Error(`Unsupported check op: ${op}`);
    }
    return;
  }

  throw new Error(`Unsupported check target: ${target}`);
}

const scenarioFiles = fs
  .readdirSync(TESTS_DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();

assert.equal(scenarioFiles.length, 12, "Expected all 12 golden scenario JSON files");

for (const filename of scenarioFiles) {
  test(`Golden Scenario Equivalence: ${filename}`, () => {
    const scenario = JSON.parse(fs.readFileSync(path.join(TESTS_DIR, filename), "utf8"));
    const world = clone(scenario.initial_world);
    const port = createSimulatedPort(world);
    const core = createCore(port);
    const kidScreen = createKidScreen(core);
    const parentScreen = createParentScreen(core, port);

    const entries = {
      "prompts/core.prompt.md": core,
      "prompts/kid-screen.prompt.md": kidScreen,
      "prompts/parent-screen.prompt.md": parentScreen,
    };

    const stepOutputs = {};

    for (const step of scenario.steps) {
      port.resetStepCalls();
      const entryPath = step.entry_path || scenario.entry_path;
      const moduleObj = entries[entryPath];
      assert.ok(moduleObj, `Unknown entry_path: ${entryPath}`);
      assert.equal(typeof moduleObj[step.op], "function", `Unknown op ${step.op} on ${entryPath}`);

      const resolvedInput = resolveStepRefs(step.input, stepOutputs);
      let resultObj = null;
      let errorCode = null;
      try {
        resultObj = moduleObj[step.op](resolvedInput);
        stepOutputs[step.id] = resultObj;
      } catch (err) {
        errorCode = err && err.code ? err.code : String(err);
      }

      const calls = port.getStepCalls();
      const allChecks = Object.values(step.checks || {}).flat();
      const expectsError = allChecks.some((c) => c[0] === "error");
      if (!expectsError) {
        assert.equal(
          errorCode,
          null,
          `${filename} :: ${step.id}: unexpected error "${errorCode}"`
        );
      }
      for (const [criterionNum, checks] of Object.entries(step.checks || {})) {
        for (const check of checks) {
          runCheck(
            check,
            { resultObj, errorCode, world, calls },
            `${filename} :: ${step.id} (AC${criterionNum})`
          );
        }
      }
    }
  });
}
