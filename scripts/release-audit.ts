import { auditRelease } from "./release-audit-core"

const result = await auditRelease(process.cwd())
console.log(JSON.stringify(result, null, 2))
if (result.findingCount) process.exitCode = 1
