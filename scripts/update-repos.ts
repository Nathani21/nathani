// Rebuilds src/data/repos.ts from GitHub: every repo of mine with the "resume" topic, plus its
// latest release. Writes the file only when something changed. Run by the nightly workflow:
//   GH_TOKEN=... node scripts/update-repos.ts
// Node 26 runs this TypeScript file directly; the logic lives in src/repoSync.ts (tested).
import { writeFileSync } from 'node:fs';
import { REPO_DATA } from '../src/data/repos.ts';
import { parseRepoData } from '../src/resume.ts';
import { buildRepoData, fetchAllPages, renderRepoFile, selectResumeRepos, toRepo } from '../src/repoSync.ts';
import type { ApiRelease, ApiRepo } from '../src/repoSync.ts';

const OWNER = 'Nathani21';
const OUT = new URL('../src/data/repos.ts', import.meta.url);
const token = process.env.GH_TOKEN;

async function gh(path: string): Promise<Response> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  return res;
}

async function main(): Promise<void> {
  // Every page, or nothing: a failed page throws before anything is written
  const all = await fetchAllPages<ApiRepo>(async (page) => {
    const res = await gh(`/users/${OWNER}/repos?type=owner&per_page=100&page=${page}`);
    if (!res.ok) throw new Error(`Listing repos (page ${page}) failed: HTTP ${res.status}`);
    return (await res.json()) as ApiRepo[];
  });

  const repos = [];
  for (const api of selectResumeRepos(all)) {
    const relRes = await gh(`/repos/${OWNER}/${api.name}/releases/latest`);
    let release: ApiRelease | null = null;
    if (relRes.ok) release = (await relRes.json()) as ApiRelease;
    else if (relRes.status !== 404) throw new Error(`Release lookup for ${api.name} failed: HTTP ${relRes.status}`);
    repos.push(toRepo(api, release));
  }

  const previous = parseRepoData(REPO_DATA);
  const today = new Date().toISOString().slice(0, 10);
  const result = buildRepoData(repos, previous.ok ? previous.value : null, today);
  if (!result.ok) throw new Error(result.error);

  // Never write data the site would reject
  const check = parseRepoData(result.data);
  if (!check.ok) throw new Error(`Generated data is invalid: ${check.error}`);

  if (!result.changed) {
    console.log(`No changes (${repos.length} repos).`);
    return;
  }
  writeFileSync(OUT, renderRepoFile(result.data));
  console.log(`Updated src/data/repos.ts: ${repos.map((r) => r.name).join(', ')}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
