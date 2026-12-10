// npm 11 returns a tag map. npm 12 returns a list, even for one package.
export function parseNpmDistTags(report, packageName) {
  const tags = Array.isArray(report) && report.length === 1 ? report[0] : report;
  if (tags === null || typeof tags !== 'object' || Array.isArray(tags)
    || Object.entries(tags).some(([tag, version]) => !tag || typeof version !== 'string' || !version)) {
    throw new Error(`Invalid npm dist-tags for ${packageName}: expected one tag map.`);
  }
  return tags;
}
