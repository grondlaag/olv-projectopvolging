// @vitest-environment node
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, expect, it } from "vitest"
import { auditRelease } from "../../scripts/release-audit-core"

const roots: string[] = []
afterEach(async () => {
  for (const root of roots.splice(0))
    await rm(root, { recursive: true, force: true })
})
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "olv-release-test-"))
  roots.push(root)
  await mkdir(join(root, "dist"))
  await writeFile(join(root, "dist/index.html"), "<!doctype html>")
  return root
}

it.each([
  '{"format":"olv-projectopvolging","records":{}}',
  '{ "format" :\n "olv-projectopvolging", "records": {} }',
  '\uFEFF{"format":"olv-projectopvolging"}',
  '{"format":"olv-\\u0070rojectopvolging"}',
])(
  "detecteert operationele JSON ongeacht witruimte of escapes: %s",
  async (text) => {
    const root = await fixture()
    await writeFile(join(root, "dist/data.JSON"), text)
    const result = await auditRelease(root)
    expect(result.findings.jsonGegevensbestandenInProductiebuild).toEqual([
      "dist/data.JSON",
    ])
    expect(result.findings.operationeleJsonGegevensbestanden).toEqual([
      "dist/data.JSON",
    ])
    expect(result.findingCount).toBeGreaterThan(0)
  },
)

it("staat synthetische fixtures toe maar weigert hun kopie in dist", async () => {
  const root = await fixture()
  await mkdir(join(root, "src/tests/fixtures/json"), { recursive: true })
  const text = '{"format":"olv-projectopvolging"}'
  await writeFile(join(root, "src/tests/fixtures/json/synthetic.json"), text)
  expect((await auditRelease(root)).findingCount).toBe(0)
  await writeFile(join(root, "dist/synthetic.json"), text)
  expect((await auditRelease(root)).findingCount).toBeGreaterThan(0)
})

it("weigert een ontbrekende of onvolledige productiebuild", async () => {
  const root = await fixture()
  await rm(join(root, "dist/index.html"))
  expect(
    (await auditRelease(root)).findings.ontbrekendeProductiebuild,
  ).toHaveLength(1)
  await rm(join(root, "dist"), { recursive: true })
  expect(
    (await auditRelease(root)).findings.ontbrekendeProductiebuild,
  ).toHaveLength(1)
})
